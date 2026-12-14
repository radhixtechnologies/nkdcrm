package com.radhixtechnologies.nkdcrm;

import android.content.Intent;
import android.net.Uri;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "AppDownload")
public class AppDownloadPlugin extends Plugin {
    @PluginMethod
    public void open(PluginCall call) {
        try {
            getActivity().startActivity(new Intent(Intent.ACTION_VIEW,
                Uri.parse("https://nkdpowersolutions.in/api/download/apk?v=5")));
            call.resolve();
        } catch (android.content.ActivityNotFoundException e) {
            call.reject("Open nkdpowersolutions.in in a browser to download the app.");
        }
    }
}
