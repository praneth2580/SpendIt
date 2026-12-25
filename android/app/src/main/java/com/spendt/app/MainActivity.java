package com.spendt.app;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(UpiSmsPlugin.class);
        registerPlugin(SpendtBackgroundPlugin.class);
        registerPlugin(BackupPlugin.class);
        registerPlugin(GoogleDrivePlugin.class);
        registerPlugin(AppLockPlugin.class);
        registerPlugin(PrintPlugin.class);
        super.onCreate(savedInstanceState);
        RecurringAlarmScheduler.rescheduleAll(getApplicationContext());
    }
}
