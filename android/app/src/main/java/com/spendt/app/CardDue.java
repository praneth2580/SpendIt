package com.spendt.app;

import java.util.Calendar;
import java.util.GregorianCalendar;
import java.util.Locale;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

/** A credit card bill read from a statement or reminder message. */
final class CardDue {

    final double amount;
    /** yyyy-MM-dd */
    final String dueOn;
    /** Last digits, or empty when the message doesn't say */
    final String card;
    /** "HDFC card 1234" */
    final String name;

    private CardDue(double amount, String dueOn, String card, String name) {
        this.amount = amount;
        this.dueOn = dueOn;
        this.card = card;
        this.name = name;
    }

    private static Pattern re(String pattern) {
        return Pattern.compile(pattern, Pattern.CASE_INSENSITIVE);
    }

    private static final Pattern CARD = re("\\bcredit card\\b|\\b(?:sbi|axis|hdfc|icici|kotak|amex|rbl|idfc|yes|onecard)\\b[^.]{0,20}\\bcard\\b");
    private static final String MONEY = "(?:rs\\.?|inr\\.?|₹)\\s*(\\d[\\d,]*(?:\\.\\d{1,2})?)";
    /** The full bill, never the minimum */
    private static final Pattern TOTAL = re(
        "\\btotal\\b(?:(?!min)[^\\d₹]){0,30}?" + MONEY
    );
    private static final Pattern ANY_MONEY = re("(?:\\b|(?=₹))" + MONEY);
    private static final Pattern MINIMUM_BEFORE = re("\\bmin(?:imum)?\\b[^\\d]{0,25}$|(?:limit|lmt|bal|balance)\\b[^\\d]{0,12}$");
    private static final String MONTHS = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";
    private static final Pattern DUE_DATE = re(
        "\\b(?:due(?: date)?|pay(?:able)?|payment|paid)\\b(?:\\s*(?:is|on|by|before|date|dt|:|-))*\\s*"
            + "(\\d{1,2})(?:st|nd|rd|th)?[\\s/.-]*(" + MONTHS + "|\\d{1,2}(?=[/.-]))[a-z]*[\\s/.,'-]*(\\d{4}|\\d{2})?\\b"
    );
    private static final Pattern TAIL = re("\\bcard\\b(?:\\s*(?:no|number|ending|with|in|account))*[\\s.:-]*[x*.]*(\\d{4})(?!\\d)");
    private static final Pattern BANK = re("\\b(sbi|axis|hdfc|icici|kotak|amex|rbl|idfc|yes|indusind|federal|hsbc|citi|au|bob|onecard)\\b");

    /** Returns null unless the message names both an amount and a date. */
    static CardDue parse(String sender, String body, Calendar now) {
        if (PaymentSms.isFromPhoneNumber(sender)) return null;
        String text = body.replaceAll("\\s+", " ").trim();
        if (!CARD.matcher(text).find()) return null;
        Matcher date = DUE_DATE.matcher(text);
        if (!date.find()) return null;
        double amount = findAmount(text);
        if (amount <= 0) return null;
        String dueOn = toDate(date, now);
        if (dueOn == null) return null;

        Matcher tail = TAIL.matcher(text);
        String card = tail.find() ? tail.group(1) : "";
        Matcher bank = BANK.matcher(text);
        String name = bank.find() ? bank.group(1).toUpperCase(Locale.ROOT) + " card" : "Credit card";
        return new CardDue(amount, dueOn, card, card.isEmpty() ? name : name + " " + card);
    }

    private static double findAmount(String text) {
        Matcher total = TOTAL.matcher(text);
        if (total.find()) return PaymentSms.toNumber(total.group(1));
        Matcher any = ANY_MONEY.matcher(text);
        while (any.find()) {
            if (MINIMUM_BEFORE.matcher(text.substring(0, any.start())).find()) continue;
            return PaymentSms.toNumber(any.group(1));
        }
        return 0;
    }

    private static String toDate(Matcher date, Calendar now) {
        int day = Integer.parseInt(date.group(1));
        String monthText = date.group(2).toLowerCase(Locale.ROOT);
        int month = Character.isDigit(monthText.charAt(0))
            ? Integer.parseInt(monthText)
            : MONTHS.indexOf(monthText) / 4 + 1;
        if (month < 1 || month > 12 || day < 1 || day > 31) return null;
        int year = now.get(Calendar.YEAR);
        if (date.group(3) != null) {
            year = Integer.parseInt(date.group(3));
            if (year < 100) year += 2000;
        } else if (month < now.get(Calendar.MONTH) + 1 - 6) {
            year++; // "due on 05 Jan" in a message from December
        }
        long days = (new GregorianCalendar(year, month - 1, day).getTimeInMillis() - now.getTimeInMillis())
            / (24L * 60 * 60 * 1000);
        // A bill is due within weeks. Anything else was not its date.
        if (days < -5 || days > 70) return null;
        return String.format(Locale.US, "%04d-%02d-%02d", year, month, day);
    }
}
