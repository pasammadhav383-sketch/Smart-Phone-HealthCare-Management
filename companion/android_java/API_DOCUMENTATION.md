# SmartPhoneX Android & ESP32 Integration API Documentation

## Authentication
All external hardware/mobile telemetry ingestion requests (`POST /api/iot/readings`, `POST /api/android/readings`) verify the `X-Device-Key` header against `SMARTPHONEX_DEVICE_KEY` (or the active session pairing key shown on the Android Integration page).

## 1. ESP32 Hardware Sensor Ingestion
- **Endpoint**: `POST /api/iot/readings`
- **Headers**: `Content-Type: application/json`, `X-Device-Key: <key>`
- **Body**:
```json
{
  "deviceId": "dev-pixel7a-lab01",
  "esp32NodeId": "ESP32-NODE-01",
  "ina219VoltageV": 5.09,
  "ina219CurrentMa": 1640,
  "ina219PowerMw": 8347.6,
  "ds18b20SurfaceTempC": 32.4,
  "wifiRssiDbm": -58,
  "sensorStatus": "NOMINAL"
}
```

## 2. Android Java Client Ingestion
- **Endpoint**: `POST /api/android/readings`
- **Required Android Manifest Permissions**:
  - `android.permission.INTERNET`
  - `android.permission.ACCESS_NETWORK_STATE`
  - `android.permission.PACKAGE_USAGE_STATS` (user-granted via `Settings.ACTION_USAGE_ACCESS_SETTINGS`)
- **Body**:
```json
{
  "deviceId": "dev-pixel7a-lab01",
  "androidVersion": "Android 13 (API 33)",
  "batteryPct": 74.0,
  "batteryVoltageMv": 4120,
  "internalTempC": 34.1,
  "chargingStatus": "CHARGING_PD",
  "chargeCounterUah": 2930000,
  "cycleCountReported": null,
  "screenOnTimeMin": 245,
  "dailyConsumptionMah": 2380,
  "supportedParams": ["BatteryManager.EXTRA_LEVEL", "BatteryManager.EXTRA_VOLTAGE"],
  "unsupportedParams": ["BatteryManager.EXTRA_CYCLE_COUNT (Requires Android 14+)"],
  "appUsage": []
}
```
