package com.spendt.app;

import static org.junit.Assert.*;

import org.junit.Test;

public class PaymentMatchTest {

    private static final long MINUTE = 60_000;
    private static final String SBI =
        "Dear UPI user A/C X1234 debited by 250.0 on date 24Dec26 trf to ZOMATO Refno 635812345678. -SBI";

    private static PaymentMatch sms(double amount, String sender, String body, long minute) {
        return new PaymentMatch(amount, false, sender, body, minute * MINUTE, "", PaymentSms.PAYMENT);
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
        assertFalse(bank.samePayment(new PaymentMatch(250, true, "JM-PAYTMB", app, MINUTE, "", PaymentSms.PAYMENT)));
    }

    /** Read the way the app does it */
    private static PaymentMatch read(String sender, String body, long minute) {
        PaymentSms sms = PaymentSms.parse(sender, body);
        assertNotNull(body, sms);
        return new PaymentMatch(sms.amount, sms.income, sender, body, minute * MINUTE, sms.name, sms.kind);
    }

    @Test
    public void moneyBetweenOwnAccountsIsAPair() {
        PaymentMatch out = read("AD-HDFCBK", "Sent Rs.5000.00 From HDFC Bank A/C *1234 To PRANAV K On 24/12/26 Ref 635812345678", 0);
        String in = "Dear SBI user, your A/C X9876 is credited by Rs.5000.00 on 24Dec26 by PRANAV K Ref No 635812345678";
        assertEquals("transfer", out.pairWith(read("AD-SBIINB", in, 2)));
        assertEquals("transfer", read("AD-SBIINB", in, 0).pairWith(out));
        assertNull(out.pairWith(read("AD-SBIINB", in.replace("345678", "345679"), 2)));
        // The same account again: the payment failed and came back.
        assertNull(out.pairWith(read("AD-HDFCBK", in.replace("X9876", "X1234"), 2)));
        assertNull(out.pairWith(read("AD-SBIINB", in + " reversal", 2)));
    }

    @Test
    public void withoutReferenceOnlyNamelessTextsPair() {
        PaymentMatch out = read("AD-HDFCBK", "Rs.5000 debited from A/c XX1234 and credited to A/c XX9876 on 24-12-26", 0);
        String in = "Your A/C XX9876 is credited with INR 5,000.00 on 24-12-26 by NEFT";
        assertEquals("transfer", out.pairWith(read("AD-SBIINB", in, 5)));
        assertNull(out.pairWith(read("AD-SBIINB", in, 15)));
        PaymentMatch shop = read("AD-HDFCBK", "Rs.500 debited from A/c XX1234 to ZOMATO on 24-12-26", 1);
        PaymentMatch friend = read("AD-SBIINB", "Rs.500 credited to your A/c XX9876 on 24-12-26 by SHRUTI", 0);
        assertNull(shop.pairWith(friend));
    }

    @Test
    public void bothSidesOfACardBillAreAPair() {
        String card = "Payment of Rs.8,500.00 received towards your HDFC Bank Credit Card ending 4321 on 24-12-26";
        PaymentMatch in = read("AD-HDFCBK", card, 24 * 60);
        assertEquals("card_bill", in.pairWith(read("AD-SBIINB", "Rs.8500 debited from A/c XX12 to HDFC CREDIT CARD on 23-12-26", 0)));
        assertEquals("card_bill", in.pairWith(read("AD-SBIINB", "Rs.8500 debited from A/c XX12 to CRED on 23-12-26 UPI Ref 635812345678", 0)));
        assertNull(in.pairWith(read("AD-SBIINB", "Rs.8500 debited from A/c XX12 to LANDLORD on 23-12-26", 0)));
    }

    @Test
    public void equalPaymentsInARowAreKept() {
        PaymentMatch first = sms(20, "AD-HDFCBK", "Rs.20 spent on card XX12 at TEA. Avl bal Rs 500", 0);
        assertFalse(first.samePayment(sms(20, "AD-HDFCBK", "Rs.20 spent on card XX12 at TEA. Avl bal Rs 480", 2)));
        assertTrue(first.samePayment(sms(20, "VM-HDFCBK", "Rs.20 spent on card XX12 at  TEA. Avl bal Rs 500", 2)));
        assertFalse(first.samePayment(sms(20, "AD-ICICIB", "Rs.20 spent on card XX98 at TEA", 2)));
    }
}
