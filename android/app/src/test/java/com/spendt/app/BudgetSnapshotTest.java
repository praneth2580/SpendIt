package com.spendt.app;

import static org.junit.Assert.*;

import java.util.Calendar;
import java.util.GregorianCalendar;
import org.junit.Test;

public class BudgetSnapshotTest {

    private static Calendar day(int year, int month, int day) {
        return new GregorianCalendar(year, month - 1, day, 9, 0);
    }

    /** The next month has the same limit, without bills or rollover. */
    private static BudgetSnapshot.Saved december(double limit, double spent) {
        BudgetSnapshot.Saved saved = new BudgetSnapshot.Saved();
        saved.month = "2026-12";
        saved.limit = limit;
        saved.spent = spent;
        saved.nextMonth = "2027-01";
        saved.nextLimit = limit;
        return saved;
    }

    @Test
    public void setsMoneyAsideForBills() {
        BudgetSnapshot.Saved saved = december(30000, 22063);
        saved.bills = 3000;
        BudgetSnapshot b = BudgetSnapshot.forDay(saved, day(2026, 12, 24));
        assertEquals(4937, b.free(), 0);
        assertEquals(617, b.perDay());
        saved.bills = 9000;
        b = BudgetSnapshot.forDay(saved, day(2026, 12, 24));
        assertEquals(0, b.perDay());
        assertEquals(-1063, b.free(), 0);
    }

    @Test
    public void monthCanStartOnPayday() {
        BudgetSnapshot.Saved saved = december(31000, 1000);
        saved.startDay = 25;
        saved.month = "2026-11";
        saved.nextMonth = "2026-12";
        BudgetSnapshot last = BudgetSnapshot.forDay(saved, day(2026, 12, 24));
        assertEquals(1, last.daysLeft);
        assertEquals(1000, last.spent, 0);
        BudgetSnapshot first = BudgetSnapshot.forDay(saved, day(2026, 12, 25));
        assertEquals(31, first.daysLeft);
        assertEquals(0, first.spent, 0);
        saved.month = "2026-12";
        assertEquals(24, BudgetSnapshot.forDay(saved, day(2027, 1, 1)).daysLeft);
        assertEquals(1000, BudgetSnapshot.forDay(saved, day(2027, 1, 24)).spent, 0);
        saved.month = "2027-02";
        assertEquals(24, BudgetSnapshot.forDay(saved, day(2027, 3, 1)).daysLeft);
        assertEquals(28, BudgetSnapshot.forDay(saved, day(2027, 2, 25)).daysLeft);
    }

    @Test
    public void newMonthCarriesLeftoverAndItsOwnBills() {
        BudgetSnapshot.Saved saved = december(31000, 20000);
        saved.bills = 1000;
        saved.nextBills = 10000;
        saved.rollover = true;
        BudgetSnapshot b = BudgetSnapshot.forDay(saved, day(2027, 1, 1));
        assertEquals(41000, b.limit, 0);
        assertEquals(1000, b.perDay());
        saved.spent = 50000;
        assertEquals(31000, BudgetSnapshot.forDay(saved, day(2027, 1, 1)).limit, 0);
        assertEquals(31000, BudgetSnapshot.forDay(saved, day(2027, 2, 1)).limit, 0);
    }

    @Test
    public void sharesWhatIsLeftAcrossRemainingDays() {
        BudgetSnapshot b = BudgetSnapshot.forDay(december(30000, 22063), day(2026, 12, 24));
        assertEquals(8, b.daysLeft);
        assertEquals(992, b.perDay());
        assertEquals(74, b.percentUsed());
    }

    @Test
    public void nextDayRaisesTheDailyAmount() {
        assertEquals(1133, BudgetSnapshot.forDay(december(30000, 22063), day(2026, 12, 25)).perDay());
    }

    @Test
    public void newMonthStartsFromZero() {
        BudgetSnapshot b = BudgetSnapshot.forDay(december(31000, 22063), day(2027, 1, 1));
        assertEquals(1000, b.perDay());
        assertEquals(0, b.percentUsed());
    }

    @Test
    public void overBudgetAndNoBudget() {
        BudgetSnapshot over = BudgetSnapshot.forDay(december(1000, 1500), day(2026, 12, 31));
        assertEquals(1, over.daysLeft);
        assertEquals(0, over.perDay());
        assertEquals(-500, over.left(), 0);
        assertEquals(100, over.percentUsed());
        assertFalse(BudgetSnapshot.forDay(december(0, 1500), day(2026, 12, 31)).hasLimit());
    }
}
