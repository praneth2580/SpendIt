package com.spendt.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.text.SpannableString;
import android.text.Spanned;
import android.text.style.RelativeSizeSpan;
import android.view.View;
import android.widget.RemoteViews;
import java.text.NumberFormat;
import java.util.Calendar;

/** Shows how much can still be spent per day this month. */
public class BudgetWidget extends AppWidgetProvider {

    private static final String ACTION_REFRESH = "com.spendt.app.REFRESH_BUDGET_WIDGET";

    public static void refreshAll(Context context) {
        AppWidgetManager manager = AppWidgetManager.getInstance(context);
        int[] ids = manager.getAppWidgetIds(new ComponentName(context, BudgetWidget.class));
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
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.spendt_widget_budget);
        views.setOnClickPendingIntent(R.id.budget_root, WidgetLinks.open(context, "/"));
        views.setOnClickPendingIntent(R.id.budget_add, WidgetLinks.open(context, "/add?type=expense"));

        if (!SpendtPrefs.hasBudget(context)) {
            show(views, context.getString(R.string.budget_widget_name), null, context.getString(R.string.budget_open_app));
            views.setViewVisibility(R.id.budget_bar, View.GONE);
            return views;
        }

        BudgetSnapshot budget = SpendtPrefs.getBudget(context, Calendar.getInstance());
        String symbol = SpendtPrefs.getBudgetSymbol(context);
        views.setViewVisibility(R.id.budget_bar, budget.hasLimit() ? View.VISIBLE : View.GONE);
        views.setProgressBar(R.id.budget_bar, 100, budget.percentUsed(), false);

        if (!budget.hasLimit()) {
            show(
                views,
                context.getString(R.string.budget_spent_title),
                money(symbol, budget.spent),
                context.getString(R.string.budget_this_month)
            );
        } else if (budget.left() < 0) {
            show(
                views,
                context.getString(R.string.budget_over_title),
                money(symbol, -budget.left()),
                context.getString(R.string.budget_of_limit, money(symbol, budget.spent), money(symbol, budget.limit))
            );
        } else {
            show(
                views,
                context.getString(R.string.budget_today_title),
                perDay(context, money(symbol, budget.perDay())),
                budget.free() < 0
                    ? context.getString(R.string.budget_bills_short, money(symbol, -budget.free()))
                    : context.getResources().getQuantityString(
                        budget.bills > 0 ? R.plurals.budget_left_after_bills : R.plurals.budget_left_for_days,
                        budget.daysLeft,
                        money(symbol, budget.free()),
                        budget.daysLeft
                    )
            );
        }
        return views;
    }

    private static void show(RemoteViews views, String title, CharSequence amount, String detail) {
        views.setTextViewText(R.id.budget_title, title);
        views.setTextViewText(R.id.budget_amount, amount);
        views.setViewVisibility(R.id.budget_amount, amount == null ? View.GONE : View.VISIBLE);
        views.setTextViewText(R.id.budget_detail, detail);
    }

    private static CharSequence perDay(Context context, String amount) {
        SpannableString text = new SpannableString(context.getString(R.string.budget_per_day, amount));
        int unit = text.toString().indexOf(amount) + amount.length();
        text.setSpan(new RelativeSizeSpan(0.55f), unit, text.length(), Spanned.SPAN_EXCLUSIVE_EXCLUSIVE);
        return text;
    }

    private static String money(String symbol, double value) {
        return symbol + NumberFormat.getIntegerInstance().format(Math.round(value));
    }

    /** The daily amount changes at midnight. Doesn't wake the phone; it runs when it is next in use. */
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
        Intent intent = new Intent(context, BudgetWidget.class).setAction(ACTION_REFRESH);
        return PendingIntent.getBroadcast(
            context,
            0,
            intent,
            PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE
        );
    }
}
