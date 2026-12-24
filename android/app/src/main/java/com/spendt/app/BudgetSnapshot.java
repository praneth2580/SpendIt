package com.spendt.app;

import java.util.Calendar;
import java.util.Locale;

/** Budget numbers saved by the app, worked out again for whatever day it is now. */
public final class BudgetSnapshot {

    /** What the app saved: one month in detail, and what it knows about the month after. */
    static final class Saved {
        /** Month in which the budget month started, that {@code limit}, {@code spent} and {@code bills} belong to, e.g. "2026-12" */
        String month = "";
        /** Day on which a budget month starts */
        int startDay = 1;
        double limit;
        double spent;
        /** Unpaid recurring payments due in {@code month} */
        double bills;
        String nextMonth = "";
        /** Without anything carried over */
        double nextLimit;
        double nextBills;
        /** Unspent money moves to the next month */
        boolean rollover;
    }

    public final double limit;
    public final double spent;
    public final double bills;
    public final int daysLeft;

    private BudgetSnapshot(double limit, double spent, double bills, int daysLeft) {
        this.limit = limit;
        this.spent = spent;
        this.bills = bills;
        this.daysLeft = daysLeft;
    }

    /** First day of the budget month containing {@code day}. Start days go up to 28. */
    private static Calendar startOf(Calendar day, int startDay) {
        Calendar start = (Calendar) day.clone();
        start.set(Calendar.DAY_OF_MONTH, startDay);
        if (day.get(Calendar.DAY_OF_MONTH) < startDay) start.add(Calendar.MONTH, -1);
        return start;
    }

    static String monthOf(Calendar date, int startDay) {
        Calendar day = startOf(date, startDay);
        return String.format(Locale.US, "%04d-%02d", day.get(Calendar.YEAR), day.get(Calendar.MONTH) + 1);
    }

    static BudgetSnapshot forDay(Saved saved, Calendar today) {
        String current = monthOf(today, saved.startDay);
        Calendar start = startOf(today, saved.startDay);
        int length = start.getActualMaximum(Calendar.DAY_OF_MONTH);
        int day = today.get(Calendar.DAY_OF_MONTH) - saved.startDay;
        int days = day >= 0 ? length - day : -day;
        if (current.equals(saved.month)) {
            return new BudgetSnapshot(saved.limit, saved.spent, saved.bills, days);
        }
        // A new month starts from zero, even if the app hasn't been opened yet.
        boolean isNext = current.equals(saved.nextMonth);
        double carried = isNext && saved.rollover && saved.nextLimit > 0
            ? Math.max(0, saved.limit - saved.spent - saved.bills)
            : 0;
        return new BudgetSnapshot(saved.nextLimit + carried, 0, isNext ? saved.nextBills : 0, days);
    }

    public boolean hasLimit() {
        return limit > 0;
    }

    public double left() {
        return limit - spent;
    }

    /** What is left once this month's bills are paid. Negative when they cost more than that. */
    public double free() {
        return left() - bills;
    }

    public long perDay() {
        return (long) Math.floor(Math.max(0, free()) / daysLeft);
    }

    public int percentUsed() {
        if (!hasLimit()) return 0;
        return (int) Math.max(0, Math.min(100, Math.round(spent / limit * 100)));
    }
}
