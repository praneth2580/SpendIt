package com.spendt.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.view.View;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.util.Calendar;
import java.util.concurrent.TimeUnit;
import org.json.JSONArray;
import org.json.JSONObject;

/** The next few bills, as the app last worked them out. */
public class BillsWidget extends AppWidgetProvider {

    private static final String ACTION_REFRESH = "com.spendt.app.REFRESH_BILLS_WIDGET";
    private static final int[][] ROWS = {
        { R.id.bill_row_1, R.id.bill_name_1, R.id.bill_due_1, R.id.bill_amount_1 },
        { R.id.bill_row_2, R.id.bill_name_2, R.id.bill_due_2, R.id.bill_amount_2 },
        { R.id.bill_row_3, R.id.bill_name_3, R.id.bill_due_3, R.id.bill_amount_3 },
    };

    public static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, BillsWidget.class));
        if (ids.length == 0) return;
        manager.updateAppWidget(ids, buildViews(context));
        refreshAfterMidnight(context);
    }

    @Override
    public void onReceive(Context context, Intent intent) {
        super.onReceive(context, intent);
        String action = intent.getAction();
        if (
            ACTION_REFRESH.equals(action) ||
            Intent.ACTION_TIME_CHANGED.equals(action) ||
            Intent.ACTION_TIMEZONE_CHANGED.equals(action)
        ) {
            refreshAll(context);
        }
    }

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        refreshAll(context);
    }

    @Override
    public void onDisabled(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms != null) alarms.cancel(refreshIntent(context));
    }

    private static RemoteViews buildViews(Context context) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.spendt_widget_bills);
        views.setOnClickPendingIntent(R.id.bills_root, WidgetLinks.open(context, "/calendar"));

        String symbol = SpendtPrefs.getBudgetSymbol(context);
        JSONArray bills = SpendtPrefs.getBills(context);
        Calendar today = Calendar.getInstance();
        int shown = 0;
        for (int i = 0; i < bills.length() && shown < ROWS.length; i++) {
            JSONObject bill = bills.optJSONObject(i);
            if (bill == null) continue;
            long days = daysFrom(today, bill.optString("due"));
            // Late bills stay until the app hears they were paid; others go once their day is over.
            if (days < 0 && !bill.optBoolean("overdue")) continue;
            int[] row = ROWS[shown++];
            views.setViewVisibility(row[0], View.VISIBLE);
            views.setTextViewText(row[1], bill.optString("name"));
            views.setTextViewText(row[2], dueLabel(context, days));
            views.setTextViewText(row[3], symbol + NumberFormat.getIntegerInstance().format(Math.round(bill.optDouble("amount"))));
        }
        for (int i = shown; i < ROWS.length; i++) views.setViewVisibility(ROWS[i][0], View.GONE);
        views.setViewVisibility(R.id.bills_empty, shown == 0 ? View.VISIBLE : View.GONE);
        views.setTextViewText(
            R.id.bills_empty,
            context.getString(SpendtPrefs.hasBills(context) ? R.string.bills_none : R.string.bills_open_app)
        );
        return views;
    }

    /** Days from today until a yyyy-mm-dd date; negative once it has passed. */
    private static long daysFrom(Calendar today, String day) {
        String[] parts = day.split("-");
        if (parts.length != 3) return Long.MIN_VALUE;
        try {
            Calendar due = Calendar.getInstance();
            due.clear();
            due.set(Integer.parseInt(parts[0]), Integer.parseInt(parts[1]) - 1, Integer.parseInt(parts[2]));
            Calendar start = Calendar.getInstance();
            start.clear();
            start.set(today.get(Calendar.YEAR), today.get(Calendar.MONTH), today.get(Calendar.DAY_OF_MONTH));
            // Rounded, since a day with a clock change isn't 24 hours long.
            return Math.round((due.getTimeInMillis() - start.getTimeInMillis()) / (double) TimeUnit.DAYS.toMillis(1));
        } catch (NumberFormatException e) {
            return Long.MIN_VALUE;
        }
    }

    private static String dueLabel(Context context, long days) {
        if (days < 0) return context.getString(R.string.bills_overdue);
        if (days == 0) return context.getString(R.string.bills_today);
        if (days == 1) return context.getString(R.string.bills_tomorrow);
        return context.getResources().getQuantityString(R.plurals.bills_in_days, (int) days, (int) days);
    }

    /** Labels change at midnight. Doesn't wake the phone; it runs when it is next in use. */
    private static void refreshAfterMidnight(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        if (alarms == null) return;
        Calendar next = Calendar.getInstance();
        next.add(Calendar.DAY_OF_MONTH, 1);
        next.set(Calendar.HOUR_OF_DAY, 0);
        next.set(Calendar.MINUTE, 0);
        next.set(Calendar.SECOND, 5);
        alarms.set(AlarmManager.RTC, next.getTimeInMillis(), refreshIntent(context));
    }

    private static PendingIntent refreshIntent(Context context) {
        Intent intent = new Intent(context, BillsWidget.class).setAction(ACTION_REFRESH);
        return PendingIntent.getBroadcast(
            context,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
