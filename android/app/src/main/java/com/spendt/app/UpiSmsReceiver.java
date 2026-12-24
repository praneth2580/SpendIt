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
        PaymentSms payment = PaymentSms.parse(sender, text);
        if (payment == null) return;

        UpiSmsPlugin plugin = UpiSmsPlugin.getInstance();
        boolean appOpen = plugin != null && plugin.isInForeground();
        String id = UpiSmsQueue.add(app, payment, sender, text, System.currentTimeMillis(), appOpen);
        if (id == null) return;

        if (appOpen) {
            plugin.notifyQueued();
            return;
        }
        if (!payment.income) {
            SpendtPrefs.addSpent(app, payment.amount, Calendar.getInstance());
            BudgetWidget.refreshAll(app);
        }
        SpendtNotificationHelper.showPaymentAdded(app, id, payment);
    }
}
