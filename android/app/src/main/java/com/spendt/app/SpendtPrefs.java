package com.spendt.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Calendar;

public final class SpendtPrefs {

    private static final String PREFS = "spendt_background";
    private static final String KEY_RULES_JSON = "recurring_rules_json";
    private static final String KEY_APPLY_MODE = "recurring_apply_mode";
    private static final String KEY_SMS_AUTO = "sms_auto_import";
    private static final String KEY_SMS_MODE = "sms_import_mode";
    private static final String KEY_RECURRING_NOTIFIED_PREFIX = "recurring_notified_";

    private static final String KEY_BUDGET_LIMIT = "budget_limit";
    private static final String KEY_BUDGET_SPENT = "budget_spent";
    private static final String KEY_BUDGET_MONTH = "budget_month";
    private static final String KEY_BUDGET_SYMBOL = "budget_symbol";

    private SpendtPrefs() {}

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    public static void saveRecurringRules(Context context, String rulesJson, String applyMode) {
        prefs(context).edit()
            .putString(KEY_RULES_JSON, rulesJson != null ? rulesJson : "[]")
            .putString(KEY_APPLY_MODE, applyMode != null ? applyMode : "smart")
            .apply();
    }

    public static String getRecurringRulesJson(Context context) {
        return prefs(context).getString(KEY_RULES_JSON, "[]");
    }

    public static String getRecurringApplyMode(Context context) {
        return prefs(context).getString(KEY_APPLY_MODE, "smart");
    }

    public static void saveSmsSettings(Context context, boolean autoImport, String importMode) {
        prefs(context).edit()
            .putBoolean(KEY_SMS_AUTO, autoImport)
            .putString(KEY_SMS_MODE, importMode != null ? importMode : "confirm")
            .apply();
    }

    public static boolean isSmsAutoImport(Context context) {
        return prefs(context).getBoolean(KEY_SMS_AUTO, false);
    }

    public static String getSmsImportMode(Context context) {
        return prefs(context).getString(KEY_SMS_MODE, "confirm");
    }

    public static void markRecurringNotified(Context context, String ruleId, long atMillis) {
        if (ruleId == null || ruleId.isEmpty()) return;
        prefs(context).edit().putLong(KEY_RECURRING_NOTIFIED_PREFIX + ruleId, atMillis).apply();
    }

    public static long getRecurringLastNotified(Context context, String ruleId) {
        if (ruleId == null || ruleId.isEmpty()) return 0L;
        return prefs(context).getLong(KEY_RECURRING_NOTIFIED_PREFIX + ruleId, 0L);
    }

    public static void saveBudget(Context context, double limit, double spent, String month, String symbol) {
        prefs(context).edit()
            .putString(KEY_BUDGET_LIMIT, Double.toString(limit))
            .putString(KEY_BUDGET_SPENT, Double.toString(spent))
            .putString(KEY_BUDGET_MONTH, month)
            .putString(KEY_BUDGET_SYMBOL, symbol)
            .apply();
    }

    public static boolean hasBudget(Context context) {
        return prefs(context).contains(KEY_BUDGET_MONTH);
    }

    public static BudgetSnapshot getBudget(Context context, Calendar today) {
        SharedPreferences prefs = prefs(context);
        return BudgetSnapshot.forDay(
            Double.parseDouble(prefs.getString(KEY_BUDGET_LIMIT, "0")),
            Double.parseDouble(prefs.getString(KEY_BUDGET_SPENT, "0")),
            prefs.getString(KEY_BUDGET_MONTH, ""),
            today
        );
    }

    public static String getBudgetSymbol(Context context) {
        return prefs(context).getString(KEY_BUDGET_SYMBOL, "");
    }
}
