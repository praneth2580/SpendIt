package com.spendt.app;

import android.app.AlarmManager;
import android.content.Intent;
import android.net.Uri;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "SpendtBackground")
public class SpendtBackgroundPlugin extends Plugin {

    @PluginMethod
    public void openExactAlarmSettings(PluginCall call) {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
            AlarmManager am = (AlarmManager) getContext().getSystemService(android.content.Context.ALARM_SERVICE);
            if (am != null && !am.canScheduleExactAlarms()) {
                Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
                intent.setData(Uri.parse("package:" + getContext().getPackageName()));
                intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
                getContext().startActivity(intent);
            }
        }
        call.resolve();
    }

    @PluginMethod
    public void syncRecurringSchedule(PluginCall call) {
        String rulesJson = call.getString("rulesJson", "[]");
        String applyMode = call.getString("applyMode", "smart");
        SpendtPrefs.saveRecurringRules(getContext(), rulesJson, applyMode);
        RecurringAlarmScheduler.rescheduleAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void syncSmsSettings(PluginCall call) {
        boolean autoImport = Boolean.TRUE.equals(call.getBoolean("smsAutoImport", false));
        String mode = call.getString("smsImportMode", "confirm");
        SpendtPrefs.saveSmsSettings(getContext(), autoImport, mode);
        SpendtPrefs.saveLearnedNames(getContext(), call.getString("namesJson", "{}"));
        SpendtPrefs.saveCategories(
            getContext(),
            call.getString("categoriesJson", "{}"),
            call.getString("topCategoriesJson", "[]")
        );
        call.resolve();
    }

    @PluginMethod
    public void syncTodayWidget(PluginCall call) {
        SpendtPrefs.saveToday(
            getContext(),
            call.getString("day", ""),
            call.getData().optDouble("spent", 0),
            call.getInt("count", 0),
            call.getString("symbol", "")
        );
        TodayWidget.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void syncBillsWidget(PluginCall call) {
        SpendtPrefs.saveBills(getContext(), call.getString("billsJson", "[]"), call.getString("symbol", ""));
        BillsWidget.refreshAll(getContext());
        call.resolve();
    }

    @PluginMethod
    public void syncBudgetWidget(PluginCall call) {
        BudgetSnapshot.Saved budget = new BudgetSnapshot.Saved();
        budget.startDay = call.getInt("startDay", 1);
        budget.month = call.getString("month", "");
        budget.limit = call.getData().optDouble("limit", 0);
        budget.spent = call.getData().optDouble("spent", 0);
        budget.bills = call.getData().optDouble("bills", 0);
        budget.nextMonth = call.getString("nextMonth", "");
        budget.nextLimit = call.getData().optDouble("nextLimit", budget.limit);
        budget.nextBills = call.getData().optDouble("nextBills", 0);
        budget.rollover = Boolean.TRUE.equals(call.getBoolean("rollover", false));
        SpendtPrefs.saveBudget(getContext(), budget, call.getString("symbol", ""));
        BudgetWidget.refreshAll(getContext());
        call.resolve();
    }
}
