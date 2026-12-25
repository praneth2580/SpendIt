package com.spendt.app;

import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;

/**
 * Buttons on a payment's notification. The app may not be running, so a picked category is kept
 * for it to save when it next opens.
 */
public class SmsActionReceiver extends BroadcastReceiver {

    private static final String ACTION_CATEGORY = "com.spendt.app.SMS_PICK_CATEGORY";
    private static final String ACTION_DISMISS = "com.spendt.app.SMS_LOOKS_RIGHT";
    private static final String EXTRA_NOTIFICATION = "notification";
    private static final String EXTRA_TRANSACTION = "transaction";
    private static final String EXTRA_TITLE = "title";
    private static final String EXTRA_CATEGORY_ID = "categoryId";
    private static final String EXTRA_CATEGORY_NAME = "categoryName";
    /** Request codes for the buttons of one notification */
    private static final int SLOT_DISMISS = 3;

    static PendingIntent pickCategory(
        Context context, int notification, int slot, String transactionId, String title,
        String categoryId, String categoryName
    ) {
        Intent intent = new Intent(context, SmsActionReceiver.class)
            .setAction(ACTION_CATEGORY)
            .putExtra(EXTRA_NOTIFICATION, notification)
            .putExtra(EXTRA_TRANSACTION, transactionId)
            .putExtra(EXTRA_TITLE, title)
            .putExtra(EXTRA_CATEGORY_ID, categoryId)
            .putExtra(EXTRA_CATEGORY_NAME, categoryName);
        return broadcast(context, notification, slot, intent);
    }

    static PendingIntent dismiss(Context context, int notification) {
        Intent intent = new Intent(context, SmsActionReceiver.class)
            .setAction(ACTION_DISMISS)
            .putExtra(EXTRA_NOTIFICATION, notification);
        return broadcast(context, notification, SLOT_DISMISS, intent);
    }

    private static PendingIntent broadcast(Context context, int notification, int slot, Intent intent) {
        return PendingIntent.getBroadcast(
            context,
            (notification << 2) | slot,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        Context app = context.getApplicationContext();
        int notification = intent.getIntExtra(EXTRA_NOTIFICATION, 0);

        if (ACTION_DISMISS.equals(intent.getAction())) {
            SpendtNotificationHelper.cancel(app, notification);
            return;
        }
        if (!ACTION_CATEGORY.equals(intent.getAction())) return;

        String transactionId = intent.getStringExtra(EXTRA_TRANSACTION);
        String categoryId = intent.getStringExtra(EXTRA_CATEGORY_ID);
        if (transactionId == null || categoryId == null) return;
        UpiSmsQueue.addEdit(app, transactionId, categoryId, System.currentTimeMillis());

        String title = intent.getStringExtra(EXTRA_TITLE);
        String category = intent.getStringExtra(EXTRA_CATEGORY_NAME);
        SpendtNotificationHelper.showCategoryPicked(
            app, notification, title != null ? title : "", transactionId, category != null ? category : ""
        );

        // An app running in the background saves it right away.
        UpiSmsPlugin plugin = UpiSmsPlugin.getInstance();
        if (plugin != null) plugin.notifyQueued();
    }
}
