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

    PaymentMatch(double amount, boolean income, String sender, String body, long timestamp) {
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

    boolean samePayment(PaymentMatch other) {
        if (income != other.income || Math.abs(amount - other.amount) > 0.004) return false;
        long apart = Math.abs(timestamp - other.timestamp);
        if (!reference.isEmpty() && !other.reference.isEmpty()) {
            return reference.equals(other.reference) && apart <= REFERENCE_WINDOW_MS;
        }
        if (apart > TIME_WINDOW_MS) return false;
        if (!account.isEmpty() && !other.account.isEmpty()
            && !account.endsWith(other.account) && !other.account.endsWith(account)) {
            return false;
        }
        // One sender writes once per payment, so only a repeated message is the same payment.
        if (senderName(sender).equals(senderName(other.sender))) return text.equals(other.text);
        return true;
    }
}
