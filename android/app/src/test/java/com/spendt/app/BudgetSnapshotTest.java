package com.spendt.app;

import static org.junit.Assert.*;

import java.util.Calendar;
import java.util.GregorianCalendar;
import org.junit.Test;

public class BudgetSnapshotTest {

    private static Calendar day(int year, int month, int day) {
        return new GregorianCalendar(year, month - 1, day, 9, 0);
    }

    @Test
    public void sharesWhatIsLeftAcrossRemainingDays() {
        BudgetSnapshot b = BudgetSnapshot.forDay(30000, 22063, "2026-12", day(2026, 12, 24));
        assertEquals(8, b.daysLeft);
        assertEquals(992, b.perDay());
        assertEquals(74, b.percentUsed());
    }

    @Test
    public void nextDayRaisesTheDailyAmount() {
        assertEquals(1133, BudgetSnapshot.forDay(30000, 22063, "2026-12", day(2026, 12, 25)).perDay());
    }

    @Test
    public void newMonthStartsFromZero() {
        BudgetSnapshot b = BudgetSnapshot.forDay(31000, 22063, "2026-12", day(2027, 1, 1));
        assertEquals(1000, b.perDay());
        assertEquals(0, b.percentUsed());
    }

    @Test
    public void overBudgetAndNoBudget() {
        BudgetSnapshot over = BudgetSnapshot.forDay(1000, 1500, "2026-12", day(2026, 12, 31));
        assertEquals(1, over.daysLeft);
        assertEquals(0, over.perDay());
        assertEquals(-500, over.left(), 0);
        assertEquals(100, over.percentUsed());
        assertFalse(BudgetSnapshot.forDay(0, 1500, "2026-12", day(2026, 12, 31)).hasLimit());
    }
}
