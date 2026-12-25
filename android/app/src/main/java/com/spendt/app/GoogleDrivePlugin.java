package com.spendt.app;

import androidx.activity.result.ActivityResult;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.IntentSenderRequest;
import androidx.activity.result.contract.ActivityResultContracts;
import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.google.android.gms.auth.GoogleAuthUtil;
import com.google.android.gms.auth.api.identity.AuthorizationRequest;
import com.google.android.gms.auth.api.identity.AuthorizationResult;
import com.google.android.gms.auth.api.identity.Identity;
import com.google.android.gms.common.api.ApiException;
import com.google.android.gms.common.api.Scope;
import java.util.Collections;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/** Access to the app's own hidden folder in the person's Google Drive, for sync. */
@CapacitorPlugin(name = "GoogleDrive")
public class GoogleDrivePlugin extends Plugin {

    private static final Scope DRIVE_APPDATA = new Scope("https://www.googleapis.com/auth/drive.appdata");

    private final ExecutorService worker = Executors.newSingleThreadExecutor();
    private ActivityResultLauncher<IntentSenderRequest> consent;
    /** The call waiting for the person to pick an account or agree */
    private PluginCall waiting;

    @Override
    public void load() {
        consent = getActivity().registerForActivityResult(
            new ActivityResultContracts.StartIntentSenderForResult(),
            this::onConsent
        );
    }

    /** Resolves with an access token. Shows Google's screen only when `interactive` and needed. */
    @PluginMethod
    public void authorize(PluginCall call) {
        boolean interactive = Boolean.TRUE.equals(call.getBoolean("interactive", false));
        AuthorizationRequest request = AuthorizationRequest.builder()
            .setRequestedScopes(Collections.singletonList(DRIVE_APPDATA))
            .build();
        Identity.getAuthorizationClient(getActivity())
            .authorize(request)
            .addOnSuccessListener(result -> {
                if (!result.hasResolution()) {
                    resolveToken(call, result);
                    return;
                }
                if (!interactive || waiting != null || result.getPendingIntent() == null) {
                    call.reject("Sign in to Google again", "NEEDS_SIGN_IN");
                    return;
                }
                waiting = call;
                consent.launch(
                    new IntentSenderRequest.Builder(result.getPendingIntent().getIntentSender()).build()
                );
            })
            .addOnFailureListener(e -> call.reject("Could not reach Google", e));
    }

    private void onConsent(ActivityResult activityResult) {
        PluginCall call = waiting;
        waiting = null;
        if (call == null) return;
        try {
            AuthorizationResult result = Identity.getAuthorizationClient(getActivity())
                .getAuthorizationResultFromIntent(activityResult.getData());
            resolveToken(call, result);
        } catch (ApiException e) {
            call.reject("Google sign-in was cancelled", "NEEDS_SIGN_IN", e);
        }
    }

    private void resolveToken(PluginCall call, AuthorizationResult result) {
        String token = result.getAccessToken();
        if (token == null) {
            call.reject("Google gave no access", "NEEDS_SIGN_IN");
            return;
        }
        call.resolve(new JSObject().put("accessToken", token));
    }

    /** Forgets a token Google turned down, so the next authorize gets a fresh one. */
    @PluginMethod
    public void clearToken(PluginCall call) {
        String token = call.getString("token");
        if (token == null) {
            call.resolve();
            return;
        }
        // It talks to Google, so not on the main thread.
        worker.execute(() -> {
            try {
                GoogleAuthUtil.clearToken(getContext(), token);
            } catch (Exception ignored) {
                // Nothing to forget.
            }
            call.resolve();
        });
    }
}
