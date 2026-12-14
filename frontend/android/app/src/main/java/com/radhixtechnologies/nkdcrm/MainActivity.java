package com.radhixtechnologies.nkdcrm;

import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(android.os.Bundle state) {
        registerPlugin(PunchLocationPlugin.class);
        registerPlugin(AppDownloadPlugin.class);
        super.onCreate(state);

    }
}
