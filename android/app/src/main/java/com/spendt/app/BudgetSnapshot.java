package com.spendt.app;

import java.util.Calendar;
import java.util.Locale;

/** Budget numbers saved by the app, worked out again for whatever day it is now. */
public final class BudgetSnapshot {

    public final double limit;
    public final double spent;
    public final int daysLeft;

    private BudgetSnapshot(double limit, double spent, int daysLeft) {
        this.limit = limit;
        this.spent = spent;
        this.daysLeft = daysLeft;
    }

    /** @param month the month {@code spent} belongs to, e.g. "2026-12" */
    public static BudgetSnapshot forDay(double limit, double spent, String month, Calendar today) {
        String current = String.format(
            Locale.US,
            "%04d-%02d",
            today.get(Calendar.YEAR),
            today.get(Calendar.MONTH) + 1
        );
        // A new month starts from zero, even if the app hasn't been opened yet.
        double spentNow = current.equals(month) ? spent : 0;
        int days = today.getActualMaximum(Calendar.DAY_OF_MONTH) - today.get(Calendar.DAY_OF_MONTH) + 1;
        return new BudgetSnapshot(limit, spentNow, days);
    }

    public boolean hasLimit() {
        return limit > 0;
    }

    public double left() {
        return limit - spent;
    }

    public long perDay() {
        return (long) Math.floor(Math.max(0, left()) / daysLeft);
    }

    public int percentUsed() {
        if (!hasLimit()) return 0;
        return (int) Math.max(0, Math.min(100, Math.round(spent / limit * 100)));
    }
}
