package com.radhixtechnologies.nkdcrm;

import android.Manifest;
import android.annotation.SuppressLint;
import android.content.Context;
import android.location.Location;
import android.location.LocationListener;
import android.location.LocationManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Handler;
import android.os.Looper;
import android.os.SystemClock;
import com.getcapacitor.*;
import com.getcapacitor.annotation.CapacitorPlugin;
import com.getcapacitor.annotation.Permission;
import com.getcapacitor.annotation.PermissionCallback;

@CapacitorPlugin(name = "PunchLocation", permissions = {
    @Permission(alias = "gps", strings = { Manifest.permission.ACCESS_COARSE_LOCATION, Manifest.permission.ACCESS_FINE_LOCATION })
})
public class PunchLocationPlugin extends Plugin {
    private final Handler handler = new Handler(Looper.getMainLooper());

    @PluginMethod
    public void current(PluginCall call) {
        if (getPermissionState("gps") != PermissionState.GRANTED) {
            requestPermissionForAlias("gps", call, "locate");
        } else locate(call);
    }

    @PermissionCallback
    @SuppressLint("MissingPermission")
    private void locate(PluginCall call) {
        if (getPermissionState("gps") != PermissionState.GRANTED) {
            call.reject("Allow precise location for attendance.");
            return;
        }
        LocationManager manager = (LocationManager)getContext().getSystemService(Context.LOCATION_SERVICE);
        handler.post(() -> {
            if (!manager.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
                call.reject("Enable GPS to punch.");
                return;
            }
            class Fix implements LocationListener, Runnable {
                boolean done;
                void stop() {
                    done = true;
                    handler.removeCallbacks(this);
                    manager.removeUpdates(this);
                }
                public void run() {
                    if (done) return;
                    stop();
                    call.reject("No fresh GPS fix. Move near a window or outdoors and retry.");
                }
                public void onLocationChanged(Location fix) {
                    if (done) return;
                    boolean mock = Build.VERSION.SDK_INT >= 31 ? fix.isMock() : fix.isFromMockProvider();
                    if (mock) {
                        stop();
                        call.reject("Mock location detected. Turn off fake GPS and retry.");
                        return;
                    }
                    long age = SystemClock.elapsedRealtimeNanos() - fix.getElapsedRealtimeNanos();
                    if (age < 0 || age > 15000000000L || !fix.hasAccuracy()) return;
                    stop();
                    JSObject result = new JSObject();
                    result.put("latitude", fix.getLatitude());
                    result.put("longitude", fix.getLongitude());
                    result.put("location_accuracy", fix.getAccuracy());
                    result.put("is_mock", false);
                    call.resolve(result);
                }
                public void onProviderDisabled(String provider) { run(); }
                public void onProviderEnabled(String provider) {}
                public void onStatusChanged(String provider, int status, Bundle extras) {}
            }
            Fix fix = new Fix();
            try {
                manager.requestLocationUpdates(LocationManager.GPS_PROVIDER, 0, 0, fix, Looper.getMainLooper());
                handler.postDelayed(fix, 25000);
            } catch (SecurityException | IllegalArgumentException e) {
                call.reject("Precise GPS unavailable. Check location permissions.");
            }
        });
    }
}
