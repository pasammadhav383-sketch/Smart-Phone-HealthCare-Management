"""
SmartPhoneX - Python Flask Backend & SQLite + MQTT Ingestion Server
Companion backend implementation for local laboratory deployment with physical ESP32 and Android devices.
"""

from datetime import datetime, timezone
import json
import os
import sqlite3
from flask import Flask, jsonify, request
from flask_cors import CORS
from ml_models import (
    classify_device_usage,
    estimate_battery_health,
    forecast_degradation,
    predict_runtime_regression,
    assess_overall_device_condition,
)

app = Flask(__name__)
CORS(app, resources={r"/api/*": {"origins": os.getenv("ALLOWED_ORIGIN", "http://localhost:3000")}})

DB_PATH = os.getenv("SMARTPHONEX_DB_PATH", "smartphonex_flask.db")
DEVICE_API_KEY = os.getenv("SMARTPHONEX_DEVICE_KEY", "")


def get_db():
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    return conn


def init_db():
    conn = get_db()
    conn.executescript(
        """
        CREATE TABLE IF NOT EXISTS devices (
            id TEXT PRIMARY KEY,
            brand TEXT NOT NULL,
            model TEXT NOT NULL,
            purchase_date TEXT,
            first_use_date TEXT,
            dates_verified INTEGER DEFAULT 0,
            original_capacity_mah INTEGER NOT NULL,
            current_capacity_mah INTEGER,
            cycle_count INTEGER,
            daily_usage_hours REAL,
            created_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS iot_readings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            device_id TEXT NOT NULL,
            esp32_node_id TEXT NOT NULL,
            ina219_voltage_v REAL NOT NULL,
            ina219_current_ma REAL NOT NULL,
            ina219_power_mw REAL NOT NULL,
            ds18b20_surface_temp_c REAL NOT NULL,
            wifi_rssi_dbm INTEGER NOT NULL,
            sensor_status TEXT NOT NULL,
            source_mode TEXT NOT NULL,
            recorded_at TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS android_readings (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            device_id TEXT NOT NULL,
            battery_pct REAL NOT NULL,
            battery_voltage_mv INTEGER NOT NULL,
            internal_temp_c REAL NOT NULL,
            charging_status TEXT NOT NULL,
            charge_counter_uah INTEGER,
            cycle_count_reported INTEGER,
            screen_on_time_min INTEGER NOT NULL,
            daily_consumption_mah REAL NOT NULL,
            app_usage_json TEXT,
            source_mode TEXT NOT NULL,
            recorded_at TEXT NOT NULL
        );
        """
    )
    conn.commit()
    conn.close()


def verify_device_key():
    if not DEVICE_API_KEY:
        return True
    provided = request.headers.get("X-Device-Key", "")
    return provided == DEVICE_API_KEY


@app.route("/api/health", methods=["GET"])
def health():
    return jsonify({"status": "ok", "service": "SmartPhoneX Flask Backend"})


@app.route("/api/iot/readings", methods=["POST"])
def ingest_iot_reading():
    if not verify_device_key():
        return jsonify({"error": "Unauthorized device key"}), 401

    payload = request.get_json(silent=True) or {}
    try:
        device_id = str(payload["device_id"])
        esp32_node_id = str(payload.get("esp32_node_id", "ESP32-NODE-01"))
        voltage_v = float(payload["ina219_voltage_v"])
        current_ma = float(payload["ina219_current_ma"])
        power_mw = float(payload.get("ina219_power_mw", voltage_v * current_ma))
        surface_temp_c = float(payload["ds18b20_surface_temp_c"])
        wifi_rssi = int(payload.get("wifi_rssi_dbm", -60))
    except (KeyError, TypeError, ValueError) as exc:
        return jsonify({"error": f"Invalid sensor payload: {exc}"}), 400

    # Range validation & hardware fault detection
    if not (0.0 <= voltage_v <= 26.0) or not (-500.0 <= current_ma <= 5000.0):
        return jsonify({"error": "INA219 reading outside calibrated measurement bounds"}), 422

    sensor_status = "NOMINAL"
    if surface_temp_c <= -55.0 or surface_temp_c >= 125.0:
        sensor_status = "SENSOR_FAULT"
    elif surface_temp_c >= 43.0:
        sensor_status = "THERMAL_WARNING"
    elif current_ma >= 3500.0:
        sensor_status = "OVERCURRENT_WARNING"

    recorded_at = datetime.now(timezone.utc).isoformat()
    conn = get_db()
    conn.execute(
        """
        INSERT INTO iot_readings (
            device_id, esp32_node_id, ina219_voltage_v, ina219_current_ma,
            ina219_power_mw, ds18b20_surface_temp_c, wifi_rssi_dbm,
            sensor_status, source_mode, recorded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            device_id,
            esp32_node_id,
            voltage_v,
            current_ma,
            power_mw,
            surface_temp_c,
            wifi_rssi,
            sensor_status,
            "LIVE_HARDWARE",
            recorded_at,
        ),
    )
    conn.commit()
    conn.close()
    return jsonify({"status": "recorded", "sensor_status": sensor_status, "recorded_at": recorded_at}), 201


@app.route("/api/android/readings", methods=["POST"])
def ingest_android_reading():
    if not verify_device_key():
        return jsonify({"error": "Unauthorized device key"}), 401

    payload = request.get_json(silent=True) or {}
    try:
        device_id = str(payload["device_id"])
        battery_pct = float(payload["battery_pct"])
        battery_voltage_mv = int(payload["battery_voltage_mv"])
        internal_temp_c = float(payload["internal_temp_c"])
        charging_status = str(payload["charging_status"])
        screen_on_time_min = int(payload.get("screen_on_time_min", 0))
        daily_consumption_mah = float(payload.get("daily_consumption_mah", 0.0))
    except (KeyError, TypeError, ValueError) as exc:
        return jsonify({"error": f"Invalid Android telemetry payload: {exc}"}), 400

    charge_counter_uah = payload.get("charge_counter_uah")
    cycle_count_reported = payload.get("cycle_count_reported")
    app_usage = payload.get("app_usage", [])
    recorded_at = datetime.now(timezone.utc).isoformat()

    conn = get_db()
    conn.execute(
        """
        INSERT INTO android_readings (
            device_id, battery_pct, battery_voltage_mv, internal_temp_c,
            charging_status, charge_counter_uah, cycle_count_reported,
            screen_on_time_min, daily_consumption_mah, app_usage_json,
            source_mode, recorded_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
        """,
        (
            device_id,
            battery_pct,
            battery_voltage_mv,
            internal_temp_c,
            charging_status,
            int(charge_counter_uah) if charge_counter_uah is not None else None,
            int(cycle_count_reported) if cycle_count_reported is not None else None,
            screen_on_time_min,
            daily_consumption_mah,
            json.dumps(app_usage),
            "ANDROID_API",
            recorded_at,
        ),
    )
    conn.commit()
    conn.close()
    return jsonify({"status": "recorded", "recorded_at": recorded_at}), 201


@app.route("/api/predictions/<device_id>", methods=["GET"])
def get_predictions(device_id):
    conn = get_db()
    device = conn.execute("SELECT * FROM devices WHERE id = ?", (device_id,)).fetchone()
    history = conn.execute(
        "SELECT * FROM android_readings WHERE device_id = ? ORDER BY id DESC LIMIT 60",
        (device_id,),
    ).fetchall()
    conn.close()

    if not device:
        return jsonify({"error": "Device not found"}), 404

    usage_cls = classify_device_usage(dict(device))
    health = estimate_battery_health(dict(device))
    runtime = predict_runtime_regression([dict(r) for r in history], health)
    lifespan = forecast_degradation(dict(device), health)
    overall = assess_overall_device_condition(dict(device), health)

    return jsonify(
        {
            "usage_classification": usage_cls,
            "battery_health": health,
            "runtime_prediction": runtime,
            "lifespan_forecast": lifespan,
            "overall_device_condition": overall,
        }
    )


if __name__ == "__main__":
    init_db()
    app.run(host="0.0.0.0", port=int(os.getenv("PORT", "5000")), debug=False)
