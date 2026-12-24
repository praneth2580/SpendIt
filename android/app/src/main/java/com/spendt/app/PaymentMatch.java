package com.spendt.app;

import java.util.regex.Matcher;
import java.util.regex.Pattern;

/**
 * Tells whether two messages are about the same payment. A bank and a UPI app often both write
 * about one payment, and networks sometimes deliver a message twice.
 */
final class PaymentMatch {

    static final long REFERENCE_WINDOW_MS = 3L * 24 * 60 * 60 * 1000;
    private static final long TIME_WINDOW_MS = 10L * 60 * 1000;

    /** UPI and IMPS give each payment a 12 digit number that every message about it repeats. */
    private static final Pattern REFERENCE = Pattern.compile(
        "\\b(?:ref(?:erence)?|refno|upi|imps|utr|rrn|txn|transaction)\\b[^0-9]{0,16}(\\d{12})(?!\\d)",
        Pattern.CASE_INSENSITIVE
    );
    private static final Pattern ACCOUNT = Pattern.compile(
        "\\b(?:a/?c|acct|account|card)\\b(?:\\s*(?:no|number|ending|with|in)\\b)*[\\s.:-]*[x*.]*(\\d{2,6})(?!\\d)",
        Pattern.CASE_INSENSITIVE
    );

    final double amount;
    final boolean income;
    final String sender;
    final String text;
    final long timestamp;
    private final String reference;
    private final String account;
    private final String name;
    private final String kind;

    PaymentMatch(
        double amount, boolean income, String sender, String body, long timestamp, String name, String kind
    ) {
        this.name = name;
        this.kind = kind;
        this.amount = amount;
        this.income = income;
        this.sender = sender == null ? "" : sender;
        this.text = body.replaceAll("\\s+", " ").trim();
        this.timestamp = timestamp;
        this.reference = first(REFERENCE, text);
        this.account = first(ACCOUNT, text);
    }

    private static String first(Pattern pattern, String text) {
        Matcher match = pattern.matcher(text);
        return match.find() ? match.group(1) : "";
    }

    /** "AD-SBIINB-S" and "VM-SBIINB" are the same bank through different networks. */
    private static String senderName(String sender) {
        return sender.toUpperCase(java.util.Locale.ROOT)
            .replaceFirst("^[A-Z]{2}-", "")
            .replaceFirst("-[A-Z]$", "");
    }

    private boolean accountsDiffer(PaymentMatch other) {
        return !account.isEmpty() && !other.account.isEmpty()
            && !account.endsWith(other.account) && !other.account.endsWith(account);
    }

    /** Apps and services that card bills are paid through */
    private static final Pattern BILL_PAYER = Pattern.compile(
        "\\b(?:cred|cheq|bill ?desk|bbps|bills?|cards?|paytm|phonepe|amazon pay|mobikwik)\\b",
        Pattern.CASE_INSENSITIVE
    );

    /**
     * Money leaving one account and arriving at another of yours gives two messages. Returns what
     * they are about together, or null if they aren't a pair.
     */
    String pairWith(PaymentMatch other) {
        if (income == other.income || Math.abs(amount - other.amount) > 0.004) return null;
        long apart = Math.abs(timestamp - other.timestamp);
        if (apart > REFERENCE_WINDOW_MS) return null;
        PaymentMatch in = income ? this : other;
        PaymentMatch out = income ? other : this;
        boolean bothReferences = !reference.isEmpty() && !other.reference.isEmpty();
        boolean sameReference = bothReferences && reference.equals(other.reference);

        if (in.kind.equals(PaymentSms.CARD_BILL)) {
            boolean paysBill = out.kind.equals(PaymentSms.CARD_BILL) || sameReference
                || (out.kind.equals(PaymentSms.PAYMENT)
                    && (out.name.isEmpty() || BILL_PAYER.matcher(out.name).find()));
            return paysBill ? PaymentSms.CARD_BILL : null;
        }
        if (!in.kind.equals(PaymentSms.PAYMENT) || !out.kind.equals(PaymentSms.PAYMENT)) return null;
        // A failed payment comes back to the account it left, with the same reference.
        if (PaymentSms.isMoneyBack(in.text)) return null;
        if (bothReferences) {
            boolean sameAccount = !account.isEmpty() && !other.account.isEmpty() && !accountsDiffer(other);
            return sameReference && !sameAccount ? PaymentSms.TRANSFER : null;
        }
        // A friend may send you exactly what you then pay a shop, so a name rules it out.
        return apart <= TIME_WINDOW_MS && accountsDiffer(other) && name.isEmpty() && other.name.isEmpty()
            ? PaymentSms.TRANSFER
            : null;
    }

    boolean samePayment(PaymentMatch other) {
        if (income != other.income || Math.abs(amount - other.amount) > 0.004) return false;
        long apart = Math.abs(timestamp - other.timestamp);
        if (!reference.isEmpty() && !other.reference.isEmpty()) {
            return reference.equals(other.reference) && apart <= REFERENCE_WINDOW_MS;
        }
        if (apart > TIME_WINDOW_MS) return false;
        if (accountsDiffer(other)) return false;
        // One sender writes once per payment, so only a repeated message is the same payment.
        if (senderName(sender).equals(senderName(other.sender))) return text.equals(other.text);
        return true;
    }
}
