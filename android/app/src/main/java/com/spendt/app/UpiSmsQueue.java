package com.spendt.app;

import android.content.Context;
import android.content.SharedPreferences;
import com.getcapacitor.JSObject;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;
import org.json.JSONArray;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * Payments read from messages, kept until the app confirms it has saved them. The app's data can
 * only be written while it is running, so nothing may be dropped before that.
 */
public final class UpiSmsQueue {
    private static final String PREFS = "upi_sms_queue";
    private static final String KEY = "payments";
    /** Payments of the last days, including saved ones, to recognise a second message about one. */
    private static final String KEY_RECENT = "recent";
    private static final int MAX_RECENT = 200;
    /** Unread messages from before payments were read here */
    private static final String OLD_KEY = "messages";
    /** Categories picked on payment notifications, for the app to save */
    private static final String KEY_EDITS = "edits";

    private UpiSmsQueue() {}

    private static SharedPreferences prefs(Context context) {
        return context.getApplicationContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    }

    private static JSONArray read(SharedPreferences prefs, String key) {
        try {
            return new JSONArray(prefs.getString(key, "[]"));
        } catch (JSONException e) {
            return new JSONArray();
        }
    }

    /**
     * @param askName the app was open, so it asks for the name instead of saving right away
     * @return null if this payment is already known
     */
    static synchronized Added add(
        Context context, PaymentSms payment, String sender, String body, long timestamp, boolean askName
    ) {
        SharedPreferences prefs = prefs(context);
        JSONArray queue = read(prefs, KEY);
        String dedupeKey = PaymentSms.dedupeKey(sender, body, payment.amount, timestamp);

        PaymentMatch match = new PaymentMatch(payment.amount, payment.income, sender, body, timestamp, payment.name, payment.kind);
        JSONObject pair = null;
        String kind = payment.kind;
        JSONArray recent = new JSONArray();
        JSONArray known = read(prefs, KEY_RECENT);
        for (int i = Math.max(0, known.length() - MAX_RECENT + 1); i < known.length(); i++) {
            JSONObject seen = known.optJSONObject(i);
            if (seen == null) continue;
            long seenAt = seen.optLong("timestamp");
            if (Math.abs(timestamp - seenAt) > PaymentMatch.REFERENCE_WINDOW_MS) continue;
            PaymentMatch earlier = new PaymentMatch(
                seen.optDouble("amount"), seen.optBoolean("income"),
                seen.optString("sender"), seen.optString("body"), seenAt,
                seen.optString("name"), seen.optString("kind", PaymentSms.PAYMENT)
            );
            if (match.samePayment(earlier)) {
                addMissingName(prefs, queue, seen.optString("id"), payment.name);
                return null;
            }
            recent.put(seen);
            // The latest one wins. One message can only be half of one pair.
            String together = seen.optBoolean("paired") ? null : match.pairWith(earlier);
            if (together != null) {
                pair = seen;
                kind = together;
            }
        }

        String id = "sms-" + UUID.randomUUID();
        JSObject seen = new JSObject();
        seen.put("id", id);
        seen.put("amount", payment.amount);
        seen.put("income", payment.income);
        seen.put("sender", sender);
        seen.put("body", body);
        seen.put("timestamp", timestamp);
        seen.put("name", payment.name);
        seen.put("kind", payment.kind);
        seen.put("paired", pair != null);
        recent.put(seen);

        JSObject item = new JSObject();
        item.put("id", id);
        item.put("amount", payment.amount);
        item.put("type", payment.income ? "income" : "expense");
        item.put("name", payment.name);
        item.put("method", payment.method);
        item.put("sender", sender);
        item.put("body", body);
        item.put("timestamp", timestamp);
        item.put("dedupeKey", dedupeKey);
        item.put("askName", askName);
        item.put("kind", kind);
        if (payment.balance >= 0) item.put("balance", payment.balance);
        if (pair != null) {
            item.put("pairId", pair.optString("id"));
            item.put("pairSender", pair.optString("sender"));
            item.put("pairBody", pair.optString("body"));
            try {
                pair.put("paired", true);
            } catch (JSONException ignored) {
                // Only a null name throws
            }
        }
        queue.put(item);
        // The process may end right after a message arrives.
        prefs.edit().putString(KEY, queue.toString()).putString(KEY_RECENT, recent.toString()).commit();
        return new Added(id, kind, pair);
    }

    static final class Added {
        /** Id its transaction will have */
        final String id;
        final String kind;
        /** Id of the earlier message about the other half, or null */
        final String pairId;
        /** What the other half added to this month's spending */
        final double pairSpent;
        final long pairTimestamp;

        private Added(String id, String kind, JSONObject pair) {
            this.id = id;
            this.kind = kind;
            this.pairId = pair == null ? null : pair.optString("id");
            boolean counted = pair != null && !pair.optBoolean("income")
                && PaymentSms.PAYMENT.equals(pair.optString("kind", PaymentSms.PAYMENT));
            this.pairSpent = counted ? pair.optDouble("amount") : 0;
            this.pairTimestamp = pair == null ? 0 : pair.optLong("timestamp");
        }
    }

    /** The app keeps one bill per card, so a repeated reminder does no harm. */
    static synchronized void addCardDue(
        Context context, CardDue due, String sender, String body, long timestamp
    ) {
        SharedPreferences prefs = prefs(context);
        JSONArray queue = read(prefs, KEY);
        JSObject item = new JSObject();
        item.put("id", "due-" + UUID.randomUUID());
        item.put("kind", "card_due");
        item.put("amount", due.amount);
        item.put("name", due.name);
        item.put("card", due.card);
        item.put("dueOn", due.dueOn);
        item.put("sender", sender);
        item.put("body", body);
        item.put("timestamp", timestamp);
        item.put("dedupeKey", PaymentSms.dedupeKey(sender, body, due.amount, timestamp));
        queue.put(item);
        prefs.edit().putString(KEY, queue.toString()).commit();
    }

    /** The second message about a payment may say who was paid when the first one didn't. */
    private static void addMissingName(SharedPreferences prefs, JSONArray queue, String id, String name) {
        if (name.isEmpty()) return;
        for (int i = 0; i < queue.length(); i++) {
            JSONObject item = queue.optJSONObject(i);
            if (item == null || !id.equals(item.optString("id")) || !item.optString("name").isEmpty()) continue;
            try {
                item.put("name", name);
            } catch (JSONException ignored) {
                return;
            }
            prefs.edit().putString(KEY, queue.toString()).commit();
        }
    }

    static synchronized JSONArray all(Context context) {
        SharedPreferences prefs = prefs(context);
        Set<String> old = new HashSet<>(prefs.getStringSet(OLD_KEY, new HashSet<>()));
        if (!old.isEmpty()) {
            for (String encoded : old) {
                try {
                    JSONObject message = new JSONObject(encoded);
                    String sender = message.optString("sender");
                    String body = message.optString("body");
                    PaymentSms payment = PaymentSms.parse(sender, body);
                    if (payment != null) {
                        add(context, payment, sender, body, message.optLong("timestamp"), false);
                    }
                } catch (JSONException ignored) {
                    // skip malformed entries
                }
            }
            prefs.edit().remove(OLD_KEY).commit();
        }
        return read(prefs, KEY);
    }

    /** A later pick for the same payment replaces the earlier one. */
    static synchronized void addEdit(Context context, String id, String categoryId, long at) {
        SharedPreferences prefs = prefs(context);
        JSONArray rest = without(read(prefs, KEY_EDITS), id);
        JSObject edit = new JSObject();
        edit.put("id", id);
        edit.put("categoryId", categoryId);
        edit.put("at", at);
        rest.put(edit);
        prefs.edit().putString(KEY_EDITS, rest.toString()).commit();
    }

    static synchronized JSONArray edits(Context context) {
        return read(prefs(context), KEY_EDITS);
    }

    static synchronized void removeEdit(Context context, String id) {
        SharedPreferences prefs = prefs(context);
        prefs.edit().putString(KEY_EDITS, without(read(prefs, KEY_EDITS), id).toString()).commit();
    }

    private static JSONArray without(JSONArray items, String id) {
        JSONArray rest = new JSONArray();
        for (int i = 0; i < items.length(); i++) {
            JSONObject item = items.optJSONObject(i);
            if (item != null && !id.equals(item.optString("id"))) rest.put(item);
        }
        return rest;
    }

    static synchronized void remove(Context context, String id) {
        SharedPreferences prefs = prefs(context);
        JSONArray queue = read(prefs, KEY);
        JSONArray rest = new JSONArray();
        for (int i = 0; i < queue.length(); i++) {
            JSONObject item = queue.optJSONObject(i);
            if (item != null && !id.equals(item.optString("id"))) rest.put(item);
        }
        prefs.edit().putString(KEY, rest.toString()).commit();
    }
}
