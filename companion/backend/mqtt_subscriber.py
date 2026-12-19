"""
SmartPhoneX - MQTT Broker Subscriber Bridge
Subscribes to ESP32 sensor telemetry and forwards validated readings to the Flask REST API.
"""

import json
import os
import paho.mqtt.client as mqtt
import requests

MQTT_BROKER = os.getenv("MQTT_BROKER_HOST", "localhost")
MQTT_PORT = int(os.getenv("MQTT_BROKER_PORT", "1883"))
MQTT_TOPIC = os.getenv("MQTT_TOPIC", "smartphonex/esp32/+/telemetry")
BACKEND_URL = os.getenv("BACKEND_URL", "http://localhost:5000/api/iot/readings")
DEVICE_KEY = os.getenv("SMARTPHONEX_DEVICE_KEY", "")


def on_connect(client, userdata, flags, reason_code, properties=None):
    print(f"Connected to MQTT broker ({reason_code}), subscribing to {MQTT_TOPIC}")
    client.subscribe(MQTT_TOPIC, qos=1)


def on_message(client, userdata, msg):
    try:
        payload = json.loads(msg.payload.decode("utf-8"))
        headers = {"Content-Type": "application/json"}
        if DEVICE_KEY:
            headers["X-Device-Key"] = DEVICE_KEY
        resp = requests.post(BACKEND_URL, json=payload, headers=headers, timeout=5)
        print(f"Forwarded MQTT telemetry -> HTTP {resp.status_code}")
    except Exception as exc:
        print(f"Failed to process MQTT payload: {exc}")


if __name__ == "__main__":
    client = mqtt.Client(mqtt.CallbackAPIVersion.VERSION2)
    client.on_connect = on_connect
    client.on_message = on_message
    client.connect(MQTT_BROKER, MQTT_PORT, keepalive=60)
    client.loop_forever()
