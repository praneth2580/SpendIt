package com.spendt.app;

import static org.junit.Assert.*;

import org.junit.Test;

public class PaymentMatchTest {

    private static final long MINUTE = 60_000;
    private static final String SBI =
        "Dear UPI user A/C X1234 debited by 250.0 on date 24Dec26 trf to ZOMATO Refno 635812345678. -SBI";

    private static PaymentMatch sms(double amount, String sender, String body, long minute) {
        return new PaymentMatch(amount, false, sender, body, minute * MINUTE);
    }

    @Test
    public void sameReferenceIsOnePayment() {
        PaymentMatch bank = sms(250, "AD-SBIINB", SBI, 0);
        assertTrue(bank.samePayment(sms(250, "JM-PAYTMB", "Paid Rs.250 to Zomato. UPI Ref No: 635812345678", 1)));
        assertTrue(bank.samePayment(sms(250, "VM-SBIINB-S", SBI, 300)));
        assertFalse(bank.samePayment(sms(250, "JM-PAYTMB", "Paid Rs.250 to Zomato. UPI Ref 635812345679", 1)));
    }

    @Test
    public void anotherSenderAroundTheSameTimeIsOnePayment() {
        PaymentMatch bank = sms(250, "AD-SBIINB", SBI, 0);
        String app = "Rs.250 paid to Zomato from your UPI account";
        assertTrue(bank.samePayment(sms(250, "JM-PAYTMB", app, 9)));
        assertFalse(bank.samePayment(sms(250, "JM-PAYTMB", app, 11)));
        assertFalse(bank.samePayment(sms(251, "JM-PAYTMB", app, 1)));
        assertFalse(bank.samePayment(new PaymentMatch(250, true, "JM-PAYTMB", app, MINUTE)));
    }

    @Test
    public void equalPaymentsInARowAreKept() {
        PaymentMatch first = sms(20, "AD-HDFCBK", "Rs.20 spent on card XX12 at TEA. Avl bal Rs 500", 0);
        assertFalse(first.samePayment(sms(20, "AD-HDFCBK", "Rs.20 spent on card XX12 at TEA. Avl bal Rs 480", 2)));
        assertTrue(first.samePayment(sms(20, "VM-HDFCBK", "Rs.20 spent on card XX12 at  TEA. Avl bal Rs 500", 2)));
        assertFalse(first.samePayment(sms(20, "AD-ICICIB", "Rs.20 spent on card XX98 at TEA", 2)));
    }
}
