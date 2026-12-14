package com.radhixtechnologies.nkdcrm;

import static org.junit.Assert.*;
import android.app.Instrumentation;
import android.content.Intent;
import androidx.test.platform.app.InstrumentationRegistry;
import com.getcapacitor.JSObject;
import com.getcapacitor.PluginCall;
import java.util.concurrent.ArrayBlockingQueue;
import java.util.concurrent.TimeUnit;
import org.junit.Test;

public class PunchLocationTest {
    @Test public void physicalGpsWithoutAttendanceWrite() throws Exception {
        Instrumentation runner = InstrumentationRegistry.getInstrumentation();
        Intent intent = new Intent(runner.getTargetContext(), MainActivity.class);
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
        MainActivity activity = (MainActivity)runner.startActivitySync(intent);
        try {
            PunchLocationPlugin gps = (PunchLocationPlugin)activity.getBridge().getPlugin("PunchLocation").getInstance();
            ArrayBlockingQueue<String> result = new ArrayBlockingQueue<>(1);
            gps.current(new PluginCall(null, "PunchLocation", "test", "current", new JSObject()) {
                @Override public void resolve(JSObject fix) {
                    boolean ok = !fix.optBoolean("is_mock", true) &&
                        Math.abs(fix.optDouble("latitude")) <= 90 &&
                        Math.abs(fix.optDouble("longitude")) <= 180 &&
                        fix.optDouble("location_accuracy") >= 0;
                    result.offer(ok ? "fresh" : "Invalid GPS response");
                }
                @Override public void reject(String message) { result.offer(message); }
            });
            assertEquals("fresh", result.poll(60, TimeUnit.SECONDS));
        } finally {
            runner.runOnMainSync(activity::finish);
        }
    }
}
