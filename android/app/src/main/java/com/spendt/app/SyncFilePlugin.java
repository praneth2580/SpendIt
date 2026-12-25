package com.spendt.app;

import android.app.Activity;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.net.Uri;
import android.provider.OpenableColumns;
import androidx.activity.result.ActivityResult;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.ActivityCallback;
import com.getcapacitor.annotation.CapacitorPlugin;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * One file the person picks once, usually in Google Drive through Android's file picker, that
 * SpendIt keeps reading and writing to sync phones. The Drive app (or any other cloud app in the
 * picker) moves the file between phones, so SpendIt needs no sign-in of its own.
 */
@CapacitorPlugin(name = "SyncFile")
public class SyncFilePlugin extends Plugin {

    private static final String PREFS = "spendt_sync_file";
    private static final String KEY_URI = "uri";
    private static final int ACCESS = Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_WRITE_URI_PERMISSION;

    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    private SharedPreferences prefs() {
        return getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private ContentResolver files() {
        return getContext().getContentResolver();
    }

    private Uri linked() {
        String saved = prefs().getString(KEY_URI, null);
        return saved == null ? null : Uri.parse(saved);
    }

    /** Asks where to make a new sync file. Resolves with its name, or empty when cancelled. */
    @PluginMethod
    public void create(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_CREATE_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("application/json")
            .putExtra(Intent.EXTRA_TITLE, call.getString("name", "SpendIt sync.json"))
            .addFlags(ACCESS | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "onChosen");
    }

    /** Asks for an existing sync file. Resolves with its name, or empty when cancelled. */
    @PluginMethod
    public void open(PluginCall call) {
        Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT)
            .addCategory(Intent.CATEGORY_OPENABLE)
            .setType("*/*")
            // Cloud apps don't agree on what a .json file is.
            .putExtra(Intent.EXTRA_MIME_TYPES, new String[] { "application/json", "application/octet-stream", "text/plain" })
            .addFlags(ACCESS | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
        startActivityForResult(call, intent, "onChosen");
    }

    @ActivityCallback
    private void onChosen(PluginCall call, ActivityResult result) {
        if (call == null) return;
        Intent data = result.getData();
        Uri file = result.getResultCode() == Activity.RESULT_OK && data != null ? data.getData() : null;
        if (file == null) {
            call.resolve(new JSObject());
            return;
        }
        try {
            // Without this the access ends when the app closes.
            files().takePersistableUriPermission(file, ACCESS);
        } catch (SecurityException e) {
            call.reject("SpendIt can't keep using a file there. Choose another place, such as Google Drive.", "NOT_PERSISTABLE", e);
            return;
        }
        Uri previous = linked();
        if (previous != null && !previous.equals(file)) release(previous);
        prefs().edit().putString(KEY_URI, file.toString()).commit();
        String name = nameOf(file);
        call.resolve(new JSObject().put("name", name == null ? "Sync file" : name));
    }

    /** The linked file's name, or empty when there is none. */
    @PluginMethod
    public void info(PluginCall call) {
        Uri file = linked();
        if (file == null) {
            call.resolve(new JSObject());
            return;
        }
        worker.execute(() -> {
            String name = nameOf(file);
            call.resolve(new JSObject().put("name", name == null ? "Sync file" : name));
        });
    }

    /** The file's text. Rejects with NO_FILE when none is linked, ACCESS_LOST when it can't be read. */
    @PluginMethod
    public void read(PluginCall call) {
        Uri file = linked();
        if (file == null) {
            call.reject("No sync file", "NO_FILE");
            return;
        }
        worker.execute(() -> {
            try (InputStream in = files().openInputStream(file)) {
                if (in == null) throw new IOException("Could not open the sync file");
                ByteArrayOutputStream bytes = new ByteArrayOutputStream();
                byte[] buffer = new byte[64 * 1024];
                for (int read; (read = in.read(buffer)) != -1; ) bytes.write(buffer, 0, read);
                call.resolve(new JSObject().put("content", bytes.toString(StandardCharsets.UTF_8.name())));
            } catch (SecurityException e) {
                call.reject("SpendIt lost access to the sync file", "ACCESS_LOST", e);
            } catch (Exception e) {
                call.reject("Could not read the sync file", "READ_FAILED", e);
            }
        });
    }

    /** Replaces the file's text. */
    @PluginMethod
    public void write(PluginCall call) {
        Uri file = linked();
        if (file == null) {
            call.reject("No sync file", "NO_FILE");
            return;
        }
        byte[] bytes = call.getString("content", "").getBytes(StandardCharsets.UTF_8);
        worker.execute(() -> {
            // "wt" empties the file first, so a shorter text leaves no old end behind.
            try (OutputStream out = files().openOutputStream(file, "wt")) {
                if (out == null) throw new IOException("Could not open the sync file");
                out.write(bytes);
                call.resolve();
            } catch (SecurityException e) {
                call.reject("SpendIt lost access to the sync file", "ACCESS_LOST", e);
            } catch (Exception e) {
                call.reject("Could not write the sync file", "WRITE_FAILED", e);
            }
        });
    }

    /** Stops using the file. The file itself stays where it is. */
    @PluginMethod
    public void forget(PluginCall call) {
        Uri file = linked();
        if (file != null) release(file);
        prefs().edit().remove(KEY_URI).commit();
        call.resolve();
    }

    private void release(Uri file) {
        try {
            files().releasePersistableUriPermission(file, ACCESS);
        } catch (SecurityException ignored) {
            // Access was already gone.
        }
    }

    private String nameOf(Uri file) {
        try (Cursor cursor = files().query(file, new String[] { OpenableColumns.DISPLAY_NAME }, null, null, null)) {
            return cursor != null && cursor.moveToFirst() ? cursor.getString(0) : null;
        } catch (Exception e) {
            return null;
        }
    }
}
