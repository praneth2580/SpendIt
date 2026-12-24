package com.spendt.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.DocumentsContract;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.IOException;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

/** Saves files where the person can find them, and backups to a folder they picked once. */
@CapacitorPlugin(name = "Backup")
public class BackupPlugin extends Plugin {

    private static final String PREFS = "spendt_backup";
    private static final String KEY_FOLDER = "folder";
    private static final int FOLDER_ACCESS =
        Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    /** Only files with this name are ever deleted. "(1)" is added by Android when a name is taken. */
    private static final Pattern AUTO_BACKUP =
        Pattern.compile("^spendit-auto-backup-\\d{4}-\\d{2}-\\d{2}-\\d{6}(?: \\(\\d+\\))?\\.json$");

    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private ContentResolver files() {
        return getContext().getContentResolver();
    }

    /** Asks where to save one file. Resolves saved=false when cancelled. */
    @PluginMethod
    public void saveFile(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType(call.getString("mimeType", "application/json"))
            .putExtra(Intent.EXTRA_TITLE, call.getString("name", "spendit-backup.json"));
        startActivityForResult(call, intent, "onFileChosen");
    }

    @ActivityCallback
    private void onFileChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri file = chosen(result);
        if (file == null) {
            call.resolve(new JSObject().put("saved", false));
            return;
        }
        worker.execute(() -> {
            try {
                write(file, call.getString("content", ""));
                call.resolve(new JSObject().put("saved", true));
            } catch (Exception e) {
                deleteQuietly(file);
                call.reject("Could not save the file", e);
            }
        });
    }

    /** Asks for the backup folder. Resolves without a name when cancelled. */
    @PluginMethod
    public void pickFolder(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT_TREE)
            .addFlags(FOLDER_ACCESS | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION)
            .putExtra(
                DocumentsContract.EXTRA_INITIAL_URI,
                DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:Documents")
            );
        startActivityForResult(call, intent, "onFolderChosen");
    }

    @ActivityCallback
    private void onFolderChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri folder = chosen(result);
        if (folder == null) {
            call.resolve();
            return;
        }
        try {
            files().takePersistableUriPermission(folder, FOLDER_ACCESS);
        } catch (SecurityException e) {
            call.reject("This folder can't be used", e);
            return;
        }
        String previous = prefs().getString(KEY_FOLDER, null);
        if (previous != null && !previous.equals(folder.toString())) release(previous);
        prefs().edit().putString(KEY_FOLDER, folder.toString()).commit();
        String name = nameOf(folderDocument(folder));
        call.resolve(new JSObject().put("name", name == null ? "Your folder" : name));
    }

    @PluginMethod
    public void forgetFolder(PluginCall call) {
        String folder = prefs().getString(KEY_FOLDER, null);
        if (folder != null) release(folder);
        prefs().edit().remove(KEY_FOLDER).commit();
        call.resolve();
    }

    /** Writes a new file to the picked folder, then removes automatic backups beyond {@code keep}. */
    @PluginMethod
    public void writeBackup(PluginCall call) {
        String saved = prefs().getString(KEY_FOLDER, null);
        String name = call.getString("name", "");
        if (saved == null || !AUTO_BACKUP.matcher(name).matches()) {
            call.reject("No backup folder");
            return;
        }
        int keep = Math.max(1, call.getInt("keep", 8));
        worker.execute(() -> {
            Uri folder = Uri.parse(saved);
            Uri file = null;
            try {
                file = DocumentsContract.createDocument(files(), folderDocument(folder), "application/json", name);
                if (file == null) throw new IOException("The folder didn't accept a new file");
                write(file, call.getString("content", ""));
            } catch (Exception e) {
                if (file != null) deleteQuietly(file);
                call.reject("Could not write to the backup folder", e);
                return;
            }
            try {
                removeOld(folder, keep);
            } catch (Exception ignored) {
                // The new backup is safe. Extra old ones do no harm.
            }
            call.resolve();
        });
    }

    private static Uri chosen(ActivityResult result) {
        Intent data = result.getData();
        return result.getResultCode() == Activity.RESULT_OK && data != null ? data.getData() : null;
    }

    private static Uri folderDocument(Uri folder) {
        return DocumentsContract.buildDocumentUriUsingTree(folder, DocumentsContract.getTreeDocumentId(folder));
    }

    private void release(String folder) {
        try {
            files().releasePersistableUriPermission(Uri.parse(folder), FOLDER_ACCESS);
        } catch (SecurityException ignored) {
            // Access was already gone.
        }
    }

    private void write(Uri file, String content) throws IOException {
        byte[] bytes = content.getBytes(StandardCharsets.UTF_8);
        try (OutputStream out = files().openOutputStream(file, "wt")) {
            if (out == null) throw new IOException("Could not open the file");
            out.write(bytes);
        }
    }

    private void deleteQuietly(Uri file) {
        try {
            DocumentsContract.deleteDocument(files(), file);
        } catch (Exception ignored) {
            // Nothing else can be done about a half-written file.
        }
    }

    private String nameOf(Uri document) {
        String[] columns = { DocumentsContract.Document.COLUMN_DISPLAY_NAME };
        try (Cursor cursor = files().query(document, columns, null, null, null)) {
            return cursor != null && cursor.moveToFirst() ? cursor.getString(0) : null;
        } catch (Exception e) {
            return null;
        }
    }

    private void removeOld(Uri folder, int keep) {
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(
            folder, DocumentsContract.getTreeDocumentId(folder)
        );
        String[] columns = {
            DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_DOCUMENT_ID,
        };
        List<String[]> backups = new ArrayList<>();
        try (Cursor cursor = files().query(children, columns, null, null, null)) {
            while (cursor != null && cursor.moveToNext()) {
                String name = cursor.getString(0);
                if (name != null && AUTO_BACKUP.matcher(name).matches()) {
                    backups.add(new String[] { name, cursor.getString(1) });
                }
            }
        }
        // The date is in the name, so the newest sort first.
        Collections.sort(backups, (a, b) -> b[0].compareTo(a[0]));
        for (int i = keep; i < backups.size(); i++) {
            deleteQuietly(DocumentsContract.buildDocumentUriUsingTree(folder, backups.get(i)[1]));
        }
    }
}
