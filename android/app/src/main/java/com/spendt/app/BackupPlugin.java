package com.spendt.app;

import android.Manifest;
import android.app.Activity;
import android.content.ContentResolver;
import android.content.ContentUris;
import android.content.ContentValues;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.os.Build;
import android.os.Environment;
import android.provider.DocumentsContract;
import android.provider.MediaStore;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Collections;
import java.util.List;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import java.util.regex.Pattern;

/**
 * Saves files where the person can find them, and backups to Documents/SpendIt or a folder they
 * picked once. Both are shared storage, so the files stay when the app is uninstalled.
 */
@CapacitorPlugin(
    name = "Backup",
    permissions = {
        // Only Android 9 and older need it to write to Documents.
        @Permission(strings = { Manifest.permission.WRITE_EXTERNAL_STORAGE }, alias = BackupPlugin.STORAGE)
    }
)
public class BackupPlugin extends Plugin {

    static final String STORAGE = "storage";
    /** Where automatic backups go when no folder was picked */
    private static final String DOCUMENTS_FOLDER = "SpendIt";
    private static final String DOCUMENTS_PATH = Environment.DIRECTORY_DOCUMENTS + "/" + DOCUMENTS_FOLDER + "/";

    private static final String PREFS = "spendt_backup";
    private static final String KEY_FOLDER = "folder";
    private static final int FOLDER_ACCESS =
        Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;
    /** Only files with this name are ever deleted. "(1)" is added by Android when a name is taken. */
    private static final Pattern AUTO_BACKUP =
        Pattern.compile("^spendit-auto-backup-\\d{4}-\\d{2}-\\d{2}-\\d{6}(?: \\(\\d+\\))?\\.json$");
    /**
     * Replaced in place on each backup, so an app that copies the folder to the cloud keeps one
     * up-to-date file there instead of a growing pile.
     */
    private static final String LATEST = "spendit-backup-latest.json";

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

    /**
     * Writes a new file to the picked folder, then removes automatic backups beyond {@code keep}.
     * With latest=true it replaces {@link #LATEST} instead.
     */
    @PluginMethod
    public void writeBackup(PluginCall call) {
        String saved = prefs().getString(KEY_FOLDER, null);
        boolean latest = Boolean.TRUE.equals(call.getBoolean("latest", false));
        String name = latest ? LATEST : call.getString("name", "");
        if (saved == null || !(latest || AUTO_BACKUP.matcher(name).matches())) {
            call.reject("No backup folder");
            return;
        }
        int keep = Math.max(1, call.getInt("keep", 8));
        worker.execute(() -> {
            Uri folder = Uri.parse(saved);
            Uri existing = latest ? findChild(folder, LATEST) : null;
            Uri file = existing;
            try {
                if (file == null) file = DocumentsContract.createDocument(files(), folderDocument(folder), "application/json", name);
                if (file == null) throw new IOException("The folder didn't accept a new file");
                write(file, call.getString("content", ""));
            } catch (Exception e) {
                if (file != null && existing == null) deleteQuietly(file);
                call.reject("Could not write to the backup folder", e);
                return;
            }
            if (latest) {
                call.resolve();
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

    /** Android 10 and up write to Documents without asking. */
    private boolean canWriteDocuments() {
        return Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q || getPermissionState(STORAGE) == PermissionState.GRANTED;
    }

    /** Resolves granted=true when automatic backups to Documents can be written. */
    @PluginMethod
    public void requestDocumentsAccess(PluginCall call) {
        if (canWriteDocuments()) {
            call.resolve(new JSObject().put("granted", true));
            return;
        }
        requestPermissionForAlias(STORAGE, call, "onStoragePermission");
    }

    @PermissionCallback
    private void onStoragePermission(PluginCall call) {
        call.resolve(new JSObject().put("granted", canWriteDocuments()));
    }

    /**
     * Writes a backup to Documents/SpendIt, then removes automatic backups beyond {@code keep}.
     * Only files this install wrote can be removed; ones from before a reinstall stay.
     */
    @PluginMethod
    public void writeToDocuments(PluginCall call) {
        boolean latest = Boolean.TRUE.equals(call.getBoolean("latest", false));
        String name = latest ? LATEST : call.getString("name", "");
        if (!latest && !AUTO_BACKUP.matcher(name).matches()) {
            call.reject("Not a backup name");
            return;
        }
        if (!canWriteDocuments()) {
            call.reject("SpendIt needs permission to save to Documents", "NEEDS_PERMISSION");
            return;
        }
        int keep = Math.max(1, call.getInt("keep", 10));
        String content = call.getString("content", "");
        worker.execute(() -> {
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) writeMediaStore(name, content);
                else writeLegacy(name, content);
            } catch (Exception e) {
                call.reject("Could not save to Documents", e);
                return;
            }
            if (latest) {
                call.resolve(new JSObject().put("path", DOCUMENTS_PATH + name));
                return;
            }
            try {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) removeOldMediaStore(keep);
                else removeOldLegacy(keep);
            } catch (Exception ignored) {
                // The new backup is safe. Extra old ones do no harm.
            }
            call.resolve(new JSObject().put("path", DOCUMENTS_PATH + name));
        });
    }

    /** Asks for a backup file to restore, starting in Documents/SpendIt. Resolves empty when cancelled. */
    @PluginMethod
    public void pickBackupFile(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*")
            // File managers don't agree on what a .json file is.
            .putExtra(Intent.EXTRA_MIME_TYPES, new String[] { "application/json", "application/octet-stream", "text/plain" })
            .putExtra(
                DocumentsContract.EXTRA_INITIAL_URI,
                DocumentsContract.buildDocumentUri("com.android.externalstorage.documents", "primary:" + DOCUMENTS_PATH)
            );
        startActivityForResult(call, intent, "onBackupPicked");
    }

    @ActivityCallback
    private void onBackupPicked(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Uri file = chosen(result);
        if (file == null) {
            call.resolve(new JSObject());
            return;
        }
        worker.execute(() -> {
            try (InputStream in = files().openInputStream(file)) {
                if (in == null) throw new IOException("Could not open the file");
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] buffer = new byte[64 * 1024];
                for (int read; (read = in.read(buffer)) != -1; ) bytes.write(buffer, 0, read);
                String name = nameOf(file);
                call.resolve(
                    new JSObject()
                        .put("name", name == null ? "backup.json" : name)
                        .put("content", bytes.toString(StandardCharsets.UTF_8.name()))
                );
            } catch (Exception e) {
                call.reject("Could not read the file", e);
            }
        });
    }

    private Uri documentsCollection() {
        return MediaStore.Files.getContentUri(MediaStore.VOLUME_EXTERNAL_PRIMARY);
    }

    /** A file of this install in Documents/SpendIt with this name, or null. */
    private Uri findOwnDocument(String name) {
        String[] columns = { MediaStore.MediaColumns._ID };
        String where = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + "=?";
        try (Cursor cursor = files().query(documentsCollection(), columns, where, new String[] { DOCUMENTS_PATH, name }, null)) {
            return cursor != null && cursor.moveToFirst()
                ? ContentUris.withAppendedId(documentsCollection(), cursor.getLong(0))
                : null;
        } catch (Exception e) {
            return null;
        }
    }

    private void writeMediaStore(String name, String content) throws IOException {
        // The latest file is replaced in place. One left by an earlier install can't be seen,
        // so Android then names the new one "spendit-backup-latest (1).json".
        Uri own = LATEST.equals(name) ? findOwnDocument(name) : null;
        if (own != null) {
            write(own, content);
            return;
        }
        ContentValues values = new ContentValues();
        values.put(MediaStore.MediaColumns.DISPLAY_NAME, name);
        values.put(MediaStore.MediaColumns.MIME_TYPE, "application/json");
        values.put(MediaStore.MediaColumns.RELATIVE_PATH, DOCUMENTS_PATH);
        // Hidden from other apps until it is complete.
        values.put(MediaStore.MediaColumns.IS_PENDING, 1);
        Uri file = files().insert(documentsCollection(), values);
        if (file == null) throw new IOException("Documents didn't accept a new file");
        try {
            write(file, content);
            values.clear();
            values.put(MediaStore.MediaColumns.IS_PENDING, 0);
            files().update(file, values, null, null);
        } catch (IOException | RuntimeException e) {
            files().delete(file, null, null);
            throw e;
        }
    }

    private void removeOldMediaStore(int keep) {
        String[] columns = { MediaStore.MediaColumns._ID, MediaStore.MediaColumns.DISPLAY_NAME };
        String where = MediaStore.MediaColumns.RELATIVE_PATH + "=? AND " + MediaStore.MediaColumns.DISPLAY_NAME + " LIKE ?";
        String[] args = { DOCUMENTS_PATH, "spendit-auto-backup-%" };
        List<String[]> backups = new ArrayList<>();
        try (Cursor cursor = files().query(documentsCollection(), columns, where, args, null)) {
            while (cursor != null && cursor.moveToNext()) {
                String name = cursor.getString(1);
                if (name != null && AUTO_BACKUP.matcher(name).matches()) {
                    backups.add(new String[] { name, String.valueOf(cursor.getLong(0)) });
                }
            }
        }
        Collections.sort(backups, (a, b) -> b[0].compareTo(a[0]));
        for (int i = keep; i < backups.size(); i++) {
            Uri old = ContentUris.withAppendedId(documentsCollection(), Long.parseLong(backups.get(i)[1]));
            try {
                files().delete(old, null, null);
            } catch (Exception ignored) {
                // Not ours to delete.
            }
        }
    }

    @SuppressWarnings("deprecation")
    private File legacyFolder() {
        return new File(Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOCUMENTS), DOCUMENTS_FOLDER);
    }

    private void writeLegacy(String name, String content) throws IOException {
        File folder = legacyFolder();
        if (!folder.isDirectory() && !folder.mkdirs()) throw new IOException("Could not make " + folder);
        File file = new File(folder, name);
        try (OutputStream out = new FileOutputStream(file)) {
            out.write(content.getBytes(StandardCharsets.UTF_8));
        } catch (IOException e) {
            //noinspection ResultOfMethodCallIgnored
            file.delete();
            throw e;
        }
    }

    private void removeOldLegacy(int keep) {
        File[] all = legacyFolder().listFiles((dir, name) -> AUTO_BACKUP.matcher(name).matches());
        if (all == null) return;
        List<File> backups = new ArrayList<>(Arrays.asList(all));
        Collections.sort(backups, (a, b) -> b.getName().compareTo(a.getName()));
        for (int i = keep; i < backups.size(); i++) {
            //noinspection ResultOfMethodCallIgnored
            backups.get(i).delete();
        }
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

    /** The file with this name directly in the picked folder, or null. */
    private Uri findChild(Uri folder, String name) {
        Uri children = DocumentsContract.buildChildDocumentsUriUsingTree(
            folder, DocumentsContract.getTreeDocumentId(folder)
        );
        String[] columns = {
            DocumentsContract.Document.COLUMN_DISPLAY_NAME, DocumentsContract.Document.COLUMN_DOCUMENT_ID,
        };
        try (Cursor cursor = files().query(children, columns, null, null, null)) {
            while (cursor != null && cursor.moveToNext()) {
                if (name.equals(cursor.getString(0))) {
                    return DocumentsContract.buildDocumentUriUsingTree(folder, cursor.getString(1));
                }
            }
        } catch (Exception ignored) {
            // A new file is made instead.
        }
        return null;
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
