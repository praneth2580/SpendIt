package com.spendt.app;

import android.Manifest;
import com.getcapacitor.JSObject;
import com.getcapacitor.PermissionState;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(
    name = "UpiSms",
    permissions = {
        @Permission(strings = { Manifest.permission.RECEIVE_SMS, Manifest.permission.READ_SMS }, alias = UpiSmsPlugin.SMS)
    }
)
public class UpiSmsPlugin extends Plugin {

    static final String SMS = "sms";
    private static UpiSmsPlugin instance;
    private boolean inForeground = false;

    @Override
    public void load() {
        super.load();
        instance = this;
    }

    @Override
    protected void handleOnResume() {
        super.handleOnResume();
        inForeground = true;
    }

    @Override
    protected void handleOnPause() {
        inForeground = false;
        super.handleOnPause();
    }

    @Override
    protected void handleOnDestroy() {
        if (instance == this) {
            instance = null;
        }
        super.handleOnDestroy();
    }

    public static UpiSmsPlugin getInstance() {
        return instance;
    }

    public boolean isInForeground() {
        return inForeground;
    }

    /** Tells the app to look in the queue. */
    public void notifyQueued() {
        notifyListeners("upiSmsReceived", new JSObject());
    }

    @PluginMethod
    public void checkPermissions(PluginCall call) {
        JSObject result = new JSObject();
        result.put(SMS, getSmsPermissionState());
        call.resolve(result);
    }

    @PluginMethod
    public void requestPermissions(PluginCall call) {
        if (getSmsPermissionState().equals("granted")) {
            JSObject result = new JSObject();
            result.put(SMS, "granted");
            call.resolve(result);
            return;
        }
        requestPermissionForAlias(SMS, call, "smsPermsCallback");
    }

    @PermissionCallback
    private void smsPermsCallback(PluginCall call) {
        JSObject result = new JSObject();
        result.put(SMS, getSmsPermissionState());
        call.resolve(result);
    }

    @PluginMethod
    public void getPending(PluginCall call) {
        JSObject result = new JSObject();
        result.put("messages", UpiSmsQueue.all(getContext()));
        call.resolve(result);
    }

    /** The app has saved or dismissed this payment. */
    @PluginMethod
    public void finish(PluginCall call) {
        String id = call.getString("id");
        if (id != null) UpiSmsQueue.remove(getContext(), id);
        call.resolve();
    }

    /** Categories picked on notifications while the app was closed. */
    @PluginMethod
    public void getEdits(PluginCall call) {
        JSObject result = new JSObject();
        result.put("edits", UpiSmsQueue.edits(getContext()));
        call.resolve(result);
    }

    /** The app has saved this pick, or given up on it. */
    @PluginMethod
    public void finishEdit(PluginCall call) {
        String id = call.getString("id");
        if (id != null) UpiSmsQueue.removeEdit(getContext(), id);
        call.resolve();
    }

    private String getSmsPermissionState() {
        PermissionState receive = getPermissionState(SMS);
        if (receive == PermissionState.GRANTED) {
            return "granted";
        }
        if (receive == PermissionState.DENIED) {
            return "denied";
        }
        return "prompt";
    }
}
