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

    @Test
    public void equalPaymentsHaveDifferentKeys() {
        String text = "Your A/c XX12 is debited for Rs.250 on 24-12-26. UPI Ref 63581234";
        assertNotEquals(
            PaymentSms.dedupeKey("AD-SBIINB", text + "5678", 250, 0),
            PaymentSms.dedupeKey("AD-SBIINB", text + "9999", 250, 0)
        );
    }
}
