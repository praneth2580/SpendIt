package com.spendt.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.os.Bundle;
import android.provider.Telephony;
import android.telephony.SmsMessage;
import java.util.Calendar;

public class UpiSmsReceiver extends BroadcastReceiver {

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null || !Telephony.Sms.Intents.SMS_RECEIVED_ACTION.equals(intent.getAction())) {
            return;
        }

        Bundle bundle = intent.getExtras();
        if (bundle == null) return;

        Object[] pdus = (Object[]) bundle.get("pdus");
        if (pdus == null || pdus.length == 0) return;

        String format = bundle.getString("format");
        StringBuilder body = new StringBuilder();
        String sender = "";

        for (Object pdu : pdus) {
            SmsMessage sms = SmsMessage.createFromPdu((byte[]) pdu, format);
            if (sms == null) continue;
            if (sender.isEmpty()) {
                String address = sms.getDisplayOriginatingAddress();
                sender = address != null ? address : "";
            }
            String part = sms.getMessageBody();
            if (part != null) body.append(part);
        }

        if (body.length() == 0) return;

        Context app = context.getApplicationContext();
        if (!SpendtPrefs.isSmsAutoImport(app)) return;

        String text = body.toString();
        long now = System.currentTimeMillis();
        UpiSmsPlugin plugin = UpiSmsPlugin.getInstance();
        boolean appOpen = plugin != null && plugin.isInForeground();

        PaymentSms payment = PaymentSms.parse(sender, text);
        if (payment == null) {
            CardDue due = CardDue.parse(sender, text, Calendar.getInstance());
            if (due == null) return;
            UpiSmsQueue.addCardDue(app, due, sender, text, now);
            if (appOpen) plugin.notifyQueued();
            return;
        }
        UpiSmsQueue.Added added = UpiSmsQueue.add(app, payment, sender, text, now, appOpen);
        if (added == null) return;

        if (appOpen) {
            plugin.notifyQueued();
            return;
        }
        if (!PaymentSms.PAYMENT.equals(added.kind)) {
            // The first of the two messages looked like spending.
            if (added.pairSpent > 0) {
                SpendtPrefs.removeSpent(app, added.pairSpent, added.pairTimestamp, Calendar.getInstance());
                BudgetWidget.refreshAll(app);
                TodayWidget.refreshAll(app);
            }
            String about = added.pairId != null ? added.pairId : added.id;
            SpendtNotificationHelper.showMoneyMoved(app, about, added.kind, payment.amount);
            return;
        }
        if (!payment.income) {
            Calendar today = Calendar.getInstance();
            SpendtPrefs.addSpent(app, payment.amount, today);
            SpendtPrefs.addSpentToday(app, payment.amount, 1, today);
            BudgetWidget.refreshAll(app);
            TodayWidget.refreshAll(app);
        }
        String name = SpendtPrefs.getLearnedName(app, payment.name);
        SpendtNotificationHelper.showPaymentAdded(app, added.id, payment, name);
    }
}
