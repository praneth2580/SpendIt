package com.spendt.app;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import androidx.core.app.NotificationCompat;
import java.text.DecimalFormat;
import java.text.DecimalFormatSymbols;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

public final class SpendtNotificationHelper {

    public static final String CHANNEL_RECURRING = "recurring-payments";
    public static final String CHANNEL_UPI = "upi-sms";
    private static final int NOTIF_RECURRING_BASE = 70_000;
    /** One notification per payment */
    private static final int NOTIF_UPI_BASE = 100_000;

    private SpendtNotificationHelper() {}

    public static void ensureChannels(Context context) {
        if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return;
        NotificationManager nm = context.getSystemService(NotificationManager.class);
        if (nm == null) return;

        NotificationChannel recurring = new NotificationChannel(
            CHANNEL_RECURRING,
            "Recurring payments",
            NotificationManager.IMPORTANCE_HIGH
        );
        recurring.setDescription("Due recurring payments that need confirmation");
        recurring.enableVibration(true);
        nm.createNotificationChannel(recurring);

        NotificationChannel upi = new NotificationChannel(
            CHANNEL_UPI,
            "UPI / bank SMS",
            NotificationManager.IMPORTANCE_HIGH
        );
        upi.setDescription("Payments added from your bank and UPI messages");
        upi.enableVibration(true);
        nm.createNotificationChannel(upi);
    }

    private static PendingIntent deepLink(Context context, String path, int requestCode) {
        String scheme = context.getString(R.string.custom_url_scheme);
        Uri uri = Uri.parse(scheme + "://app" + path);
        Intent intent = new Intent(Intent.ACTION_VIEW, uri);
        intent.setClass(context, MainActivity.class);
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK
                | Intent.FLAG_ACTIVITY_SINGLE_TOP
                | Intent.FLAG_ACTIVITY_CLEAR_TOP
        );
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            flags |= PendingIntent.FLAG_MUTABLE;
        } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(context, requestCode, intent, flags);
    }

    public static void showRecurringDue(Context context, String ruleId, String title, String body) {
        ensureChannels(context);
        int id = NOTIF_RECURRING_BASE + (Math.abs(ruleId.hashCode()) % 8_000);
        String path = "/?recurringRule=" + Uri.encode(ruleId);
        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_RECURRING)
            .setSmallIcon(R.drawable.ic_notification)
            .setContentTitle(title)
            .setContentText(body)
            .setStyle(new NotificationCompat.BigTextStyle().bigText(body))
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(deepLink(context, path, id));
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(id, builder.build());
    }

    /** Opens the transaction, so its name and category can be corrected. */
    private static String rupees(double amount) {
        DecimalFormat format = new DecimalFormat(amount % 1 == 0 ? "#,##0" : "#,##0.00",
            DecimalFormatSymbols.getInstance(Locale.ENGLISH));
        // Messages are only read when the amount is in rupees.
        return "\u20B9" + format.format(amount);
    }

    /**
     * Spending gets buttons to set its category without opening the app.
     * @param name what the person calls whoever the message names
     */
    static void showPaymentAdded(Context context, String transactionId, PaymentSms payment, String name) {
        String title = rupees(payment.amount);
        if (name.isEmpty()) title += payment.income ? " received" : " spent";
        else title += (payment.income ? " received from " : " paid to ") + name;
        String path = "/transactions/" + transactionId;
        int id = upiId(transactionId);
        NotificationCompat.Builder builder = upiBuilder(context, title, path);

        JSONObject learned = payment.income ? null : SpendtPrefs.getLearnedCategory(context, payment.name);
        JSONArray top = payment.income ? new JSONArray() : SpendtPrefs.getTopCategories(context);
        if (learned != null && !learned.optString("name").isEmpty()) {
            builder.setContentText(learned.optString("name") + " · Added to SpendIt")
                .addAction(0, "Looks right", SmsActionReceiver.dismiss(context, id))
                .addAction(0, "Change", WidgetLinks.open(context, path));
        } else if (top.length() > 0) {
            builder.setContentText("What was it for?");
            for (int i = 0, slot = 0; i < top.length() && slot < 2; i++) {
                JSONObject category = top.optJSONObject(i);
                if (category == null || category.optString("id").isEmpty()) continue;
                builder.addAction(0, category.optString("name"), SmsActionReceiver.pickCategory(
                    context, id, slot++, transactionId, title,
                    category.optString("id"), category.optString("name")
                ));
            }
            builder.addAction(0, "Other…", WidgetLinks.open(context, path));
        } else {
            builder.setContentText(name.isEmpty()
                ? "Added to SpendIt. Tap to name it."
                : "Added to SpendIt. Tap to change the details.")
                .addAction(0, "Change", WidgetLinks.open(context, path));
        }
        notify(context, id, builder);
    }

    /** After a category was picked on the notification, which then needs no buttons. */
    static void showCategoryPicked(Context context, int id, String title, String transactionId, String category) {
        NotificationCompat.Builder builder = upiBuilder(context, title, "/transactions/" + transactionId)
            .setContentText(category + " ✓")
            .setOnlyAlertOnce(true)
            .setSilent(true);
        notify(context, id, builder);
    }

    /** Replaces the notification of the first message, which looked like a payment. */
    static void showMoneyMoved(Context context, String transactionId, String kind, double amount) {
        String title = rupees(amount) + (
            PaymentSms.CARD_BILL.equals(kind) ? " card bill paid"
                : PaymentSms.ATM.equals(kind) ? " taken out in cash"
                : " moved between your accounts");
        showUpi(context, transactionId, title, "Not counted as spending.", "/transactions");
    }

    private static void showUpi(Context context, String transactionId, String title, String text, String path) {
        notify(context, upiId(transactionId), upiBuilder(context, title, path).setContentText(text));
    }

    private static int upiId(String transactionId) {
        return NOTIF_UPI_BASE + (transactionId.hashCode() & 0xffff);
    }

    private static NotificationCompat.Builder upiBuilder(Context context, String title, String path) {
        ensureChannels(context);
        return new NotificationCompat.Builder(context, CHANNEL_UPI)
            .setSmallIcon(R.drawable.ic_notification)
            .setColor(context.getColor(R.color.ic_launcher_background))
            .setContentTitle(title)
            .setPriority(NotificationCompat.PRIORITY_HIGH)
            .setAutoCancel(true)
            .setContentIntent(WidgetLinks.open(context, path));
    }

    private static void notify(Context context, int id, NotificationCompat.Builder builder) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.notify(id, builder.build());
    }

    static void cancel(Context context, int id) {
        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm != null) nm.cancel(id);
    }
}
