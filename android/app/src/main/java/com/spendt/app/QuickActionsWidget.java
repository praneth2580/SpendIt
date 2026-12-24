package com.spendt.app;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.Context;
import android.widget.RemoteViews;

public class QuickActionsWidget extends AppWidgetProvider {

    @Override
    public void onUpdate(Context context, AppWidgetManager manager, int[] widgetIds) {
        RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.spendt_widget_quick_actions);
        views.setOnClickPendingIntent(R.id.widget_add_expense, WidgetLinks.open(context, "/add?type=expense"));
        views.setOnClickPendingIntent(R.id.widget_add_income, WidgetLinks.open(context, "/add?type=income"));
        views.setOnClickPendingIntent(R.id.widget_add_transfer, WidgetLinks.open(context, "/add?type=transfer"));
        manager.updateAppWidget(widgetIds, views);
    }
}
