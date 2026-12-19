package com.smartphonex.telemetry;

import android.app.usage.UsageStats;
import android.app.usage.UsageStatsManager;
import android.content.Context;
import android.content.Intent;
import android.content.IntentFilter;
import android.os.BatteryManager;
import android.os.Build;

import org.json.JSONArray;
import org.json.JSONObject;

import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;

/**
 * SmartPhoneX Android Telemetry Collector (Java / Android Studio)
 * Collects BatteryManager and UsageStatsManager metrics safely without reading private app content.
 * Gracefully records unsupported API parameters depending on OEM HAL and Android API level.
 */
public class SmartPhoneXTelemetryService {

    private final Context context;
    private final String backendEndpoint;
    private final String deviceApiKey;
    private final String deviceId;

    public SmartPhoneXTelemetryService(Context context, String backendEndpoint, String deviceApiKey, String deviceId) {
        this.context = context;
        this.backendEndpoint = backendEndpoint;
        this.deviceApiKey = deviceApiKey;
        this.deviceId = deviceId;
    }

    public JSONObject collectTelemetry() throws Exception {
        IntentFilter filter = new IntentFilter(Intent.ACTION_BATTERY_CHANGED);
        Intent batteryStatus = context.registerReceiver(null, filter);
        BatteryManager bm = (BatteryManager) context.getSystemService(Context.BATTERY_SERVICE);

        List<String> supportedParams = new ArrayList<>();
        List<String> unsupportedParams = new ArrayList<>();

        supportedParams.add("Build.MANUFACTURER & Build.MODEL");

        int level = batteryStatus != null ? batteryStatus.getIntExtra(BatteryManager.EXTRA_LEVEL, -1) : -1;
        int scale = batteryStatus != null ? batteryStatus.getIntExtra(BatteryManager.EXTRA_SCALE, 100) : 100;
        double batteryPct = level >= 0 ? (level * 100.0) / scale : 0.0;
        if (level >= 0) supportedParams.add("BatteryManager.EXTRA_LEVEL");

        int voltageMv = batteryStatus != null ? batteryStatus.getIntExtra(BatteryManager.EXTRA_VOLTAGE, 0) : 0;
        if (voltageMv > 0) supportedParams.add("BatteryManager.EXTRA_VOLTAGE");

        int tempTenths = batteryStatus != null ? batteryStatus.getIntExtra(BatteryManager.EXTRA_TEMPERATURE, 0) : 0;
        double internalTempC = tempTenths / 10.0;
        if (tempTenths > 0) supportedParams.add("BatteryManager.EXTRA_TEMPERATURE");

        int status = batteryStatus != null ? batteryStatus.getIntExtra(BatteryManager.EXTRA_STATUS, -1) : -1;
        int plugged = batteryStatus != null ? batteryStatus.getIntExtra(BatteryManager.EXTRA_PLUGGED, 0) : 0;
        String chargingState = mapChargingState(status, plugged);
        supportedParams.add("BatteryManager.EXTRA_STATUS / PLUGGED");

        Integer chargeCounterUah = null;
        if (bm != null) {
            long cc = bm.getLongProperty(BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER);
            if (cc > 0 && cc != Long.MIN_VALUE) {
                chargeCounterUah = (int) cc;
                supportedParams.add("BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER");
            } else {
                unsupportedParams.add("BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER (OEM returns Long.MIN_VALUE)");
            }
        }

        // Cycle count requires Android 14 (API 34) + OEM HAL support
        Integer cycleCount = null;
        if (Build.VERSION.SDK_INT >= 34 && batteryStatus != null) {
            int rawCycle = batteryStatus.getIntExtra("android.os.extra.CYCLE_COUNT", -1);
            if (rawCycle >= 0) {
                cycleCount = rawCycle;
                supportedParams.add("BatteryManager.EXTRA_CYCLE_COUNT");
            } else {
                unsupportedParams.add("BatteryManager.EXTRA_CYCLE_COUNT (Not exposed by OEM HAL)");
            }
        } else {
            unsupportedParams.add("BatteryManager.EXTRA_CYCLE_COUNT (Requires Android 14+ API 34)");
        }

        // UsageStatsManager requires user-granted PACKAGE_USAGE_STATS permission
        JSONArray appUsageArray = new JSONArray();
        int screenOnMinutes = 0;
        UsageStatsManager usm = (UsageStatsManager) context.getSystemService(Context.USAGE_STATS_SERVICE);
        if (usm != null) {
            long end = System.currentTimeMillis();
            long start = end - (24L * 60L * 60L * 1000L);
            Map<String, UsageStats> statsMap = usm.queryAndAggregateUsageStats(start, end);
            if (statsMap != null && !statsMap.isEmpty()) {
                supportedParams.add("UsageStatsManager.queryAndAggregateUsageStats");
                for (UsageStats stat : statsMap.values()) {
                    long fgMin = stat.getTotalTimeInForeground() / 60000L;
                    if (fgMin >= 5) {
                        screenOnMinutes += (int) fgMin;
                        JSONObject item = new JSONObject();
                        item.put("packageName", stat.getPackageName());
                        item.put("appName", stat.getPackageName());
                        item.put("category", "Android App");
                        item.put("minutes", fgMin);
                        item.put("estimatedBatteryPct", Math.round((fgMin / 12.0) * 10.0) / 10.0);
                        appUsageArray.put(item);
                    }
                }
            } else {
                unsupportedParams.add("UsageStatsManager (Usage Access permission not yet granted by user)");
            }
        }

        JSONObject payload = new JSONObject();
        payload.put("deviceId", deviceId);
        payload.put("androidVersion", "Android " + Build.VERSION.RELEASE + " (API " + Build.VERSION.SDK_INT + ")");
        payload.put("brand", Build.MANUFACTURER);
        payload.put("model", Build.MODEL);
        payload.put("batteryPct", Math.round(batteryPct * 10.0) / 10.0);
        payload.put("batteryVoltageMv", voltageMv);
        payload.put("internalTempC", internalTempC);
        payload.put("chargingStatus", chargingState);
        payload.put("chargeCounterUah", chargeCounterUah != null ? chargeCounterUah : JSONObject.NULL);
        payload.put("cycleCountReported", cycleCount != null ? cycleCount : JSONObject.NULL);
        payload.put("screenOnTimeMin", screenOnMinutes);
        payload.put("supportedParams", new JSONArray(supportedParams));
        payload.put("unsupportedParams", new JSONArray(unsupportedParams));
        payload.put("appUsage", appUsageArray);
        return payload;
    }

    public int postTelemetry(JSONObject payload) throws Exception {
        URL url = new URL(backendEndpoint);
        HttpURLConnection conn = (HttpURLConnection) url.openConnection();
        conn.setRequestMethod("POST");
        conn.setRequestProperty("Content-Type", "application/json; charset=UTF-8");
        conn.setRequestProperty("X-Device-Key", deviceApiKey);
        conn.setDoOutput(true);
        conn.setConnectTimeout(5000);
        conn.setReadTimeout(5000);

        try (OutputStream os = conn.getOutputStream()) {
            os.write(payload.toString().getBytes(StandardCharsets.UTF_8));
        }
        return conn.getResponseCode();
    }

    private String mapChargingState(int status, int plugged) {
        if (status == BatteryManager.BATTERY_STATUS_FULL) return "FULL";
        if (status == BatteryManager.BATTERY_STATUS_CHARGING) {
            if (plugged == BatteryManager.BATTERY_PLUGGED_AC) return "CHARGING_AC";
            if (plugged == BatteryManager.BATTERY_PLUGGED_USB) return "CHARGING_USB";
            return "CHARGING_PD";
        }
        return "DISCHARGING";
    }
}
