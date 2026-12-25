package com.spendt.app;

import static org.junit.Assert.assertEquals;
import static org.junit.Assert.assertNotEquals;
import static org.junit.Assert.assertNotNull;
import static org.junit.Assert.assertNull;

import org.junit.Test;

public class PaymentSmsTest {

    private static void check(String body, double amount, boolean income, String name, String method) {
        PaymentSms sms = PaymentSms.parse("AD-HDFCBK", body);
        assertNotNull(body, sms);
        assertEquals(body, amount, sms.amount, 0.001);
        assertEquals(body, income, sms.income);
        assertEquals(body, name, sms.name);
        assertEquals(body, method, sms.method);
    }

    private static void ignored(String body) {
        assertNull(body, PaymentSms.parse("AD-HDFCBK", body));
    }

    @Test
    public void readsTheBalanceAfterIt() {
        assertEquals(5000, PaymentSms.parse("AD-HDFCBK", "INR 2,000.00 withdrawn from A/c XX1234 at ATM on 24-12-26. Avl Bal INR 5,000.00").balance, 0.001);
        assertEquals(9000, PaymentSms.parse("AD-HDFCBK", "Avl Bal Rs 9,000 in A/c XX12 after Rs 500 debited on 24-12-26").balance, 0.001);
        assertEquals(12345.67, PaymentSms.parse("AD-AXISBK", "Rs 250 debited from A/c no. XX1234 via UPI to swiggy@icici. Available Balance: Rs.12,345.67").balance, 0.001);
        // A card's limit isn't a balance.
        assertEquals(-1, PaymentSms.parse("AD-HDFCBK", "Rs.649 spent on your HDFC Bank Credit Card ending 1234 at NETFLIX on 24-12-26. Avl limit: Rs.45,000").balance, 0.001);
        assertEquals(-1, PaymentSms.parse("AD-HDFCBK", "Sent Rs.250.00 From HDFC Bank A/C *1234 To ZOMATO On 24/12/26").balance, 0.001);
    }

    @Test
    public void readsMoneyGoingOut() {
        check("Sent Rs.250.00\nFrom HDFC Bank A/C *1234\nTo ZOMATO\nOn 24/12/26\nRef 123456789012\nNot You?\nCall 18002586161/SMS BLOCK UPI to 7308080808",
            250, false, "Zomato", "upi");
        check("Dear UPI user A/C X1234 debited by 60.0 on date 24Dec26 trf to RAVI KUMAR Refno 635812345678. If not u? call 1800111109. -SBI",
            60, false, "Ravi Kumar", "upi");
        check("ICICI Bank Acct XX123 debited for Rs 1,299.50 on 24-Dec-26; AMAZON PAY credited. UPI:635812345678. Call 18002662 for dispute.",
            1299.5, false, "Amazon Pay", "upi");
        check("Rs.649 spent on your HDFC Bank Credit Card ending 1234 at NETFLIX on 24-12-26. Avl limit: Rs.45,000",
            649, false, "Netflix", "card");
        check("Your a/c XX12 is debited for Rs.120.00 to VPA bigbasket@ybl on 24-12-26 (UPI Ref 1234). Never share your OTP with anyone.",
            120, false, "Bigbasket", "upi");
        check("INR 2,000.00 withdrawn from A/c XX1234 at ATM on 24-12-26. Avl Bal INR 5,000.00", 2000, false, "ATM", "card");
        check("Avl Bal Rs 9,000 in A/c XX12 after Rs 500 debited on 24-12-26", 500, false, "", "bank");
    }

    @Test
    public void readsMoneyComingIn() {
        check("Rs.500.00 credited to your A/c XX1234 on 24-12-26 by VPA pratheek.k@okaxis (UPI Ref No 1234)",
            500, true, "Pratheek.K", "upi");
        check("Received Rs.1500 in your Kotak Bank AC X1234 from shruti@okicici on 24-12-26. UPI Ref:1234",
            1500, true, "Shruti", "upi");
        check("Your A/C XXXXX1234 is credited with INR 65,000.00 on 24-12-26 by NEFT. Avl Bal INR 82,000", 65000, true, "", "bank");
    }

    @Test
    public void ignoresMessagesThatAreNotPayments() {
        ignored("482910 is your OTP for a transaction of Rs.500 at AMAZON on your card XX12. Do not share OTP with anyone.");
        ignored("Rs.649 will be debited from your A/c XX12 on 27-12-26 for NETFLIX UPI mandate");
        ignored("Your credit card XX12 bill: Total due Rs 5,000, min due Rs 250");
        ignored("RAVI has requested Rs.300 from you on UPI. Pay now");
        ignored("Your UPI payment of Rs.300 to RAVI has failed. Any amount debited is refunded.");
        ignored("Get a pre-approved loan of Rs 5,00,000 credited to your account today!");
        ignored("Your account balance is Rs 5,000");
        ignored("Your parcel was received at the hub");
        assertNull(PaymentSms.parse("+91 98765 43210", "I paid Rs 500 to your account for dinner"));
    }

    private static void kind(String kind, String body) {
        PaymentSms sms = PaymentSms.parse("AD-HDFCBK", body);
        assertNotNull(body, sms);
        assertEquals(body, kind, sms.kind);
    }

    @Test
    public void tellsMovedMoneyFromSpending() {
        kind("card_bill", "Rs.8500 debited from A/c XX12 to HDFC CREDIT CARD on 24-12-26");
        kind("card_bill", "INR 8,500 debited from A/c XX12 towards your ICICI Bank Credit Card XX4321");
        kind("card_bill", "Payment of Rs.8,500.00 received towards your HDFC Bank Credit Card ending 4321 on 24-12-26");
        kind("atm", "INR 2,000.00 withdrawn from A/c XX1234 at ATM on 24-12-26. Avl Bal INR 5,000.00");
        kind("payment", "Rs.649 spent on your HDFC Bank Credit Card ending 1234 at NETFLIX on 24-12-26. Avl limit: Rs.45,000");
        kind("payment", "Rs.300 paid to ZOMATO using HDFC Credit Card XX1234");
        kind("payment", "Refund of Rs.300 for your payment credited to your Credit Card ending 1234");
        kind("payment", "Your A/C XXXXX1234 is credited with INR 65,000.00 on 24-12-26 by NEFT. Avl Bal INR 82,000");
        kind("payment", "Your a/c XX12 is debited for Rs.120.00 to VPA bigbasket@ybl on 24-12-26 (UPI Ref 1234).");
    }

    private static void due(double amount, String dueOn, String name, String body) {
        CardDue due = CardDue.parse("AD-HDFCBK", body, new java.util.GregorianCalendar(2026, 11, 24));
        assertNotNull(body, due);
        assertEquals(body, amount, due.amount, 0.001);
        assertEquals(body, dueOn, due.dueOn);
        assertEquals(body, name, due.name);
        assertNull(body, PaymentSms.parse("AD-HDFCBK", body));
    }

    @Test
    public void readsCardBills() {
        due(12345, "2027-01-05", "HDFC card 1234", "Your HDFC Bank Credit Card XX1234 statement is ready. Total due: Rs.12,345.00 Min due: Rs.617 Due date: 05-01-27");
        due(5000, "2027-01-05", "ICICI card 4321", "ICICI Bank Credit Card XX4321 Statement is sent to a@b.com. Total of Rs 5,000.00 or minimum of Rs 250.00 is due by 05-JAN-27.");
        due(899.5, "2027-01-05", "SBI card 7788", "Payment of Rs.899.50 for your SBI Card ending 7788 is due on 05 Jan. Ignore if paid.");
        due(7000, "2026-12-30", "AXIS card", "Min amt due Rs 350, total amt due INR 7,000 on your Axis Bank Credit Card. Pay by 30/12/2026");
        java.util.Calendar now = new java.util.GregorianCalendar(2026, 11, 24);
        assertNull(CardDue.parse("AD-HDFCBK", "Get a HDFC credit card with Rs.500 cashback. Apply by 30-12-26", now));
        assertNull(CardDue.parse("AD-HDFCBK", "Your loan EMI of Rs.5,000 is due on 05-01-27", now));
        assertNull(CardDue.parse("+91 98765 43210", "Total due Rs 500 for the credit card, due date 05-01-27", now));
    }

    @Test
    public void equalPaymentsHaveDifferentKeys() {
        String text = "Your A/c XX12 is debited for Rs.250 on 24-12-26. UPI Ref 63581234";
        assertNotEquals(
            PaymentSms.dedupeKey("AD-SBIINB", text + "5678", 250, 0),
            PaymentSms.dedupeKey("AD-SBIINB", text + "9999", 250, 0)
        );
    }
}
