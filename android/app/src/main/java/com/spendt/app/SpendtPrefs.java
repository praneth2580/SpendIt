package com.spendt.app;

import android.content.Context;
import android.content.SharedPreferences;
import java.util.Calendar;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

public final class SpendtPrefs {

    private static final String PREFS = "spendt_background";
    private static final String KEY_RULES_JSON = "recurring_rules_json";
    private static final String KEY_APPLY_MODE = "recurring_apply_mode";
    private static final String KEY_SMS_AUTO = "sms_auto_import";
    private static final String KEY_SMS_MODE = "sms_import_mode";
    private static final String KEY_RECURRING_NOTIFIED_PREFIX = "recurring_notified_";

    private static final String KEY_LEARNED_NAMES = "learned_names";
    private static final String KEY_BUDGET_START_DAY = "budget_start_day";
    private static final String KEY_BUDGET_LIMIT = "budget_limit";
    private static final String KEY_BUDGET_SPENT = "budget_spent";
    private static final String KEY_BUDGET_MONTH = "budget_month";
    private static final String KEY_BUDGET_BILLS = "budget_bills";
    private static final String KEY_BUDGET_NEXT_MONTH = "budget_next_month";
    private static final String KEY_BUDGET_NEXT_LIMIT = "budget_next_limit";
    private static final String KEY_BUDGET_NEXT_BILLS = "budget_next_bills";
    private static final String KEY_BUDGET_ROLLOVER = "budget_rollover";
    private static final String KEY_BUDGET_SYMBOL = "budget_symbol";
    private static final String KEY_LEARNED_CATEGORIES = "learned_categories";
    private static final String KEY_TOP_CATEGORIES = "top_categories";
    private static final String KEY_TODAY_DAY = "today_day";
    private static final String KEY_TODAY_SPENT = "today_spent";
    private static final String KEY_TODAY_COUNT = "today_count";
    private static final String KEY_BILLS = "bills_json";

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

    static void saveLearnedNames(Context context, String namesJson) {
        prefs(context).edit().putString(KEY_LEARNED_NAMES, namesJson).apply();
    }

    static void saveCategories(Context context, String learnedJson, String topJson) {
        prefs(context).edit()
            .putString(KEY_LEARNED_CATEGORIES, learnedJson != null ? learnedJson : "{}")
            .putString(KEY_TOP_CATEGORIES, topJson != null ? topJson : "[]")
            .apply();
    }

    /** The category ({@code id}, {@code name}) the person gave payments to this payee, or null. */
    static JSONObject getLearnedCategory(Context context, String name) {
        try {
            return new JSONObject(prefs(context).getString(KEY_LEARNED_CATEGORIES, "{}"))
                .optJSONObject(name.trim().toLowerCase(Locale.ROOT));
        } catch (JSONException e) {
            return null;
        }
    }

    /** The most used categories, each with {@code id} and {@code name}. */
    static JSONArray getTopCategories(Context context) {
        try {
            return new JSONArray(prefs(context).getString(KEY_TOP_CATEGORIES, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    /** What the person renamed this payee to, or the same name. */
    static String getLearnedName(Context context, String name) {
        try {
            return new JSONObject(prefs(context).getString(KEY_LEARNED_NAMES, "{}"))
                .optString(name.trim().toLowerCase(Locale.ROOT), name);
        } catch (JSONException e) {
            return name;
        }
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

    static void saveBudget(Context context, BudgetSnapshot.Saved budget, String symbol) {
        write(prefs(context).edit(), budget).putString(KEY_BUDGET_SYMBOL, symbol).apply();
    }

    private static SharedPreferences.Editor write(SharedPreferences.Editor editor, BudgetSnapshot.Saved budget) {
        return editor
            .putInt(KEY_BUDGET_START_DAY, budget.startDay)
            .putString(KEY_BUDGET_MONTH, budget.month)
            .putString(KEY_BUDGET_LIMIT, Double.toString(budget.limit))
            .putString(KEY_BUDGET_SPENT, Double.toString(budget.spent))
            .putString(KEY_BUDGET_BILLS, Double.toString(budget.bills))
            .putString(KEY_BUDGET_NEXT_MONTH, budget.nextMonth)
            .putString(KEY_BUDGET_NEXT_LIMIT, Double.toString(budget.nextLimit))
            .putString(KEY_BUDGET_NEXT_BILLS, Double.toString(budget.nextBills))
            .putBoolean(KEY_BUDGET_ROLLOVER, budget.rollover);
    }

    private static BudgetSnapshot.Saved readBudget(SharedPreferences prefs) {
        BudgetSnapshot.Saved budget = new BudgetSnapshot.Saved();
        String limit = prefs.getString(KEY_BUDGET_LIMIT, "0");
        budget.startDay = prefs.getInt(KEY_BUDGET_START_DAY, 1);
        budget.month = prefs.getString(KEY_BUDGET_MONTH, "");
        budget.limit = Double.parseDouble(limit);
        budget.spent = Double.parseDouble(prefs.getString(KEY_BUDGET_SPENT, "0"));
        budget.bills = Double.parseDouble(prefs.getString(KEY_BUDGET_BILLS, "0"));
        budget.nextMonth = prefs.getString(KEY_BUDGET_NEXT_MONTH, "");
        // Version 0.2 saved no next month; its limit was the same every month.
        budget.nextLimit = Double.parseDouble(prefs.getString(KEY_BUDGET_NEXT_LIMIT, limit));
        budget.nextBills = Double.parseDouble(prefs.getString(KEY_BUDGET_NEXT_BILLS, "0"));
        budget.rollover = prefs.getBoolean(KEY_BUDGET_ROLLOVER, false);
        return budget;
    }

    public static boolean hasBudget(Context context) {
        return prefs(context).contains(KEY_BUDGET_MONTH);
    }

    public static BudgetSnapshot getBudget(Context context, Calendar today) {
        return BudgetSnapshot.forDay(readBudget(prefs(context)), today);
    }

    /** Keeps the widget right until the app opens and saves the payment. */
    static void addSpent(Context context, double amount, Calendar now) {
        if (!hasBudget(context)) return;
        SharedPreferences prefs = prefs(context);
        BudgetSnapshot.Saved budget = readBudget(prefs);
        BudgetSnapshot today = BudgetSnapshot.forDay(budget, now);
        budget.month = BudgetSnapshot.monthOf(now, budget.startDay);
        budget.limit = today.limit;
        budget.spent = today.spent + amount;
        budget.bills = today.bills;
        write(prefs.edit(), budget).apply();
    }

    /** Takes back a payment that turned out not to be spending. */
    static void removeSpent(Context context, double amount, long paidAt, Calendar now) {
        int startDay = readBudget(prefs(context)).startDay;
        Calendar paid = Calendar.getInstance();
        paid.setTimeInMillis(paidAt);
        if (BudgetSnapshot.monthOf(paid, startDay).equals(BudgetSnapshot.monthOf(now, startDay))) {
            addSpent(context, -amount, now);
        }
        if (dayOf(paid).equals(dayOf(now))) addSpentToday(context, -amount, -1, now);
    }

    static String dayOf(Calendar date) {
        return String.format(
            Locale.US, "%04d-%02d-%02d",
            date.get(Calendar.YEAR), date.get(Calendar.MONTH) + 1, date.get(Calendar.DAY_OF_MONTH)
        );
    }

    static void saveToday(Context context, String day, double spent, int count, String symbol) {
        prefs(context).edit()
            .putString(KEY_TODAY_DAY, day)
            .putString(KEY_TODAY_SPENT, Double.toString(spent))
            .putInt(KEY_TODAY_COUNT, count)
            .putString(KEY_BUDGET_SYMBOL, symbol)
            .apply();
    }

    public static boolean hasToday(Context context) {
        return prefs(context).contains(KEY_TODAY_DAY);
    }

    /** Spent today; 0 when what the app saved was for another day. */
    public static double getSpentToday(Context context, Calendar today) {
        SharedPreferences prefs = prefs(context);
        if (!dayOf(today).equals(prefs.getString(KEY_TODAY_DAY, ""))) return 0;
        return Double.parseDouble(prefs.getString(KEY_TODAY_SPENT, "0"));
    }

    public static int getCountToday(Context context, Calendar today) {
        SharedPreferences prefs = prefs(context);
        if (!dayOf(today).equals(prefs.getString(KEY_TODAY_DAY, ""))) return 0;
        return prefs.getInt(KEY_TODAY_COUNT, 0);
    }

    /** Keeps the "Spent today" widget right until the app opens and saves the payment. */
    static void addSpentToday(Context context, double amount, int count, Calendar now) {
        if (!hasToday(context)) return;
        SharedPreferences prefs = prefs(context);
        prefs.edit()
            .putString(KEY_TODAY_DAY, dayOf(now))
            .putString(KEY_TODAY_SPENT, Double.toString(Math.max(0, getSpentToday(context, now) + amount)))
            .putInt(KEY_TODAY_COUNT, Math.max(0, getCountToday(context, now) + count))
            .apply();
    }

    static void saveBills(Context context, String billsJson, String symbol) {
        prefs(context).edit()
            .putString(KEY_BILLS, billsJson != null ? billsJson : "[]")
            .putString(KEY_BUDGET_SYMBOL, symbol)
            .apply();
    }

    public static boolean hasBills(Context context) {
        return prefs(context).contains(KEY_BILLS);
    }

    /** Each with {@code name}, {@code amount}, {@code due} (yyyy-mm-dd) and {@code overdue}. */
    public static JSONArray getBills(Context context) {
        try {
            return new JSONArray(prefs(context).getString(KEY_BILLS, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    public static String getBudgetSymbol(Context context) {
        return prefs(context).getString(KEY_BUDGET_SYMBOL, "");
    }
}
