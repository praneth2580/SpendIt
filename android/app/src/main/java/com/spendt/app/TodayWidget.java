package com.spendt.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.util.Calendar;

/** Shows how much was spent today, and this month. */
public class TodayWidget extends AppWidgetProvider {

    private static final String ACTION_REFRESH = "com.spendt.app.REFRESH_TODAY_WIDGET";

    public static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, TodayWidget.class));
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
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.spendt_widget_today);
        views.setOnClickPendingIntent(R.id.today_root, WidgetLinks.open(context, "/transactions?preset=today"));
        views.setOnClickPendingIntent(R.id.today_add, WidgetLinks.open(context, "/add?type=expense"));

        if (!SpendtPrefs.hasToday(context)) {
            views.setTextViewText(R.id.today_amount, "");
            views.setTextViewText(R.id.today_detail, context.getString(R.string.today_open_app));
            return views;
        }

        Calendar now = Calendar.getInstance();
        String symbol = SpendtPrefs.getBudgetSymbol(context);
        int count = SpendtPrefs.getCountToday(context, now);
        views.setTextViewText(R.id.today_amount, money(symbol, SpendtPrefs.getSpentToday(context, now)));
        String payments = count == 0
            ? context.getString(R.string.today_nothing)
            : context.getResources().getQuantityString(R.plurals.today_payments, count, count);
        String detail = SpendtPrefs.hasBudget(context)
            ? context.getString(
                R.string.today_with_month,
                payments,
                money(symbol, SpendtPrefs.getBudget(context, now).spent)
            )
            : payments;
        views.setTextViewText(R.id.today_detail, detail);
        return views;
    }

    private static String money(String symbol, double value) {
        return symbol + NumberFormat.getIntegerInstance().format(Math.round(value));
    }

    /** Today starts from zero at midnight. Doesn't wake the phone; it runs when it is next in use. */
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
        Intent intent = new Intent(context, TodayWidget.class).setAction(ACTION_REFRESH);
        return PendingIntent.getBroadcast(
            context,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
