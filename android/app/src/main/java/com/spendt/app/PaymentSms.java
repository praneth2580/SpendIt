package com.spendt.app;

import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** A completed payment read from a bank or UPI text message. */
final class PaymentSms {

    final double amount;
    final boolean income;
    /** Who was paid or who paid, or empty when the message doesn't say. */
    final String name;
    /** "upi", "card" or "bank" */
    final String method;
    /** PAYMENT, or money that only moved to another place of yours and wasn't spent. */
    final String kind;
    /** The account's balance after it, when the message says ("Avl Bal Rs 9,000"), or -1 */
    final double balance;

    static final String PAYMENT = "payment";
    static final String CARD_BILL = "card_bill";
    static final String ATM = "atm";
    /** Between your own accounts. One message can't tell; see PaymentMatch.pairWith. */
    static final String TRANSFER = "transfer";

    private PaymentSms(double amount, boolean income, String name, String method, String kind, double balance) {
        this.kind = kind;
        this.balance = balance;
        this.amount = amount;
        this.income = income;
        this.name = name;
        this.method = method;
    }

    private static Pattern re(String pattern) {
        return Pattern.compile(pattern, Pattern.CASE_INSENSITIVE);
    }

    /** Banks use names or short codes. A full phone number is a person writing about money. */
    private static final Pattern PHONE_NUMBER = re("^\\+?\\d{8,}$");
    private static final Pattern SAFETY_ADVICE = re(
        "\\b(?:never|do not|don'?t)\\s+(?:share|disclose)\\b[^.]*"
    );
    private static final Pattern OTP = re("\\b(?:otp|one[- ]?time (?:password|pin|code)|verification code)\\b");
    /** Reminders, requests, failures and offers mention money that hasn't moved. */
    private static final Pattern NOT_A_PAYMENT = re(
        "\\b(?:(?:will|to|shall|would) be (?:auto[- ]?)?(?:debited|credited|deducted|paid)"
            + "|due (?:on|date|by|amount)|(?:total|minimum|min|amount|amt) due|overdue"
            + "|request(?:ed|s|ing)?|failed|declined|unsuccessful|not (?:been )?(?:processed|completed|successful)"
            + "|pre-?approved|eligible|offers?|win|voucher|coupon|statement (?:is|has|for|of))\\b"
    );
    private static final Pattern ACCOUNT_OR_UPI = re(
        "\\b(?:a/?c|acct|account|card|upi|vpa|wallet|imps|neft|rtgs|atm)\\b"
    );
    private static final Pattern MOVED = re(
        "\\b(?:(debited|spent|paid|sent|withdrawn|transferred|purchase)|(credited|received|deposited|refunded))\\b"
    );
    private static final String NUMBER = "(\\d[\\d,]*(?:\\.\\d{1,2})?)";
    private static final Pattern MONEY = re("(?:\\brs\\.?|\\binr\\.?|₹)\\s*" + NUMBER);
    /** SBI leaves the currency out: "debited by 250.0" */
    private static final Pattern BARE_MONEY = re(
        "\\b(?:debited|credited)\\s+(?:by|with|for)\\s+" + NUMBER
    );
    private static final Pattern BALANCE_BEFORE = re("(?:bal|balance|limit|lmt)\\b[^\\d]{0,12}$");
    /** Only a balance, not a card's limit */
    private static final Pattern ONLY_BALANCE_BEFORE = re("(?:bal|balance)\\b[^\\d]{0,12}$");

    private static final String NAME = "([a-z][a-z0-9@.&'/_ -]{1,59}?)";
    private static final String NAME_END =
        "(?=\\s+(?:on|ref|refno|upi|via|at|using|from|towards|dated|not|avl|bal)\\b|\\s*[(;,]|\\.\\s|\\.?$|\\s+-|\\s+\\d)";
    private static final Pattern CREDITED_PARTY = re("[;,]\\s*" + NAME + "\\s+credited\\b");
    private static final Pattern PAID_TO = re("\\b(?:to|at)\\s+(?:vpa\\s+)?" + NAME + NAME_END);
    private static final Pattern PAID_BY = re("\\b(?:from|by)\\s+(?:vpa\\s+)?" + NAME + NAME_END);
    private static final Pattern NOT_A_NAME = re(
        "^(?:your?|the|a/?c|acct|account|block|report|call|sms|vpa|upi|neft|imps|rtgs|rs|inr|bank|not|us|link)\\b"
            + "|\\b(?:a/?c|acct|account)\\b"
    );

    /** "to HDFC Credit Card", but not "to Zomato using HDFC Credit Card" */
    private static final Pattern TO_CREDIT_CARD = re(
        "\\b(?:to|towards|for)\\s+(?:(?!(?:on|using|via|from|at|by|with|purchase|txn|transaction)\\b)[\\w.&*'/-]+\\s+){0,5}?"
            + "(?:credit card|cc payment|cc bill|card bill|sbi ?card)\\b"
    );
    private static final Pattern CREDIT_CARD = re("\\b(?:credit card|sbi ?card|card (?:ending|no|number|xx|x))");
    private static final Pattern PAYMENT_WORD = re("\\b(?:payment|bill)\\b");
    private static final Pattern MONEY_BACK = re("\\b(?:refund\\w*|revers\\w*|cashback|cash back|merchant)\\b");
    private static final Pattern CASH = re("\\batm\\b|\\bcash\\s+(?:withdrawal|withdrawn|wdl)\\b");
    private static final Pattern WITHDRAWN = re("\\bwithdraw\\w*|\\bwdl\\b");

    private static String findKind(String text, boolean income) {
        if (income) {
            boolean bill = CREDIT_CARD.matcher(text).find()
                && PAYMENT_WORD.matcher(text).find()
                && !MONEY_BACK.matcher(text).find();
            return bill ? CARD_BILL : PAYMENT;
        }
        if (TO_CREDIT_CARD.matcher(text).find()) return CARD_BILL;
        return CASH.matcher(text).find() && WITHDRAWN.matcher(text).find() ? ATM : PAYMENT;
    }

    static boolean isMoneyBack(String text) {
        return MONEY_BACK.matcher(text).find();
    }

    static boolean isFromPhoneNumber(String sender) {
        return sender != null && PHONE_NUMBER.matcher(sender.replaceAll("[\\s-]", "")).find();
    }

    /** Returns null for anything that isn't a completed payment. */
    static PaymentSms parse(String sender, String body) {
        if (isFromPhoneNumber(sender)) return null;
        String text = body.replaceAll("\\s+", " ").trim();
        if (OTP.matcher(SAFETY_ADVICE.matcher(text).replaceAll("")).find()) return null;
        if (NOT_A_PAYMENT.matcher(text).find() || !ACCOUNT_OR_UPI.matcher(text).find()) return null;

        Matcher moved = MOVED.matcher(text);
        if (!moved.find()) return null;
        // "debited for Rs 250; ZOMATO credited" is money going out: the first word decides.
        boolean income = moved.group(2) != null;

        double amount = findAmount(text);
        if (amount <= 0) return null;

        String method = re("\\b(?:upi|vpa)\\b|\\w@\\w").matcher(text).find()
            ? "upi"
            : re("\\b(?:card|atm)\\b").matcher(text).find() ? "card" : "bank";
        return new PaymentSms(amount, income, findName(text, income), method, findKind(text, income), findBalance(text));
    }

    /** A card message's balance is what is owed or the limit left, so only bank accounts count. */
    static double findBalance(String text) {
        if (CREDIT_CARD.matcher(text).find()) return -1;
        Matcher money = MONEY.matcher(text);
        while (money.find()) {
            if (ONLY_BALANCE_BEFORE.matcher(text.substring(0, money.start())).find()) return toNumber(money.group(1));
        }
        return -1;
    }

    private static double findAmount(String text) {
        Matcher money = MONEY.matcher(text);
        while (money.find()) {
            if (BALANCE_BEFORE.matcher(text.substring(0, money.start())).find()) continue;
            return toNumber(money.group(1));
        }
        Matcher bare = BARE_MONEY.matcher(text);
        return bare.find() ? toNumber(bare.group(1)) : 0;
    }

    static double toNumber(String digits) {
        return Double.parseDouble(digits.replace(",", ""));
    }

    private static String findName(String text, boolean income) {
        Pattern[] patterns = income
            ? new Pattern[] { PAID_BY }
            : new Pattern[] { CREDITED_PARTY, PAID_TO };
        for (Pattern pattern : patterns) {
            Matcher match = pattern.matcher(text);
            int from = 0;
            while (match.find(from)) {
                String name = match.group(1).trim();
                if (!NOT_A_NAME.matcher(name).find()) return tidy(name);
                from = match.start(1);
            }
        }
        return "";
    }

    /** "zomato@hdfcbank" becomes "Zomato" and "BIG BASKET" becomes "Big Basket". */
    private static String tidy(String raw) {
        String name = raw;
        int at = name.indexOf('@');
        if (at > 0 && name.substring(0, at).replaceAll("[^A-Za-z]", "").length() >= 3) {
            name = name.substring(0, at);
        }
        boolean shouting = name.equals(name.toUpperCase(Locale.ROOT));
        boolean handle = at > 0 && name.equals(name.toLowerCase(Locale.ROOT));
        if (!(shouting && name.length() > 4) && !handle) return name;
        StringBuilder result = new StringBuilder();
        boolean start = true;
        for (char c : name.toCharArray()) {
            result.append(start ? Character.toUpperCase(c) : Character.toLowerCase(c));
            start = c == ' ' || c == '.' || c == '-';
        }
        return result.toString();
    }

    /** Uses the whole text: two equal payments may differ only in the reference at the end. */
    static String dedupeKey(String sender, String body, double amount, long timestamp) {
        String text = body.replaceAll("\\s+", " ").trim();
        return sender + "|" + amount + "|" + timestamp / 60_000 + "|" + text;
    }
}
