/*
 * SmartPhoneX - ESP32 IoT Hardware Firmware (Arduino C++)
 * Hardware:
 *   - ESP32 DevKit V1
 *   - INA219 I2C Current & Voltage Sensor (SDA: GPIO 21, SCL: GPIO 22)
 *     NOTE: Wired in series on an external, fuse-protected USB-C VBUS breakout path.
 *     Measures EXTERNAL charging supply voltage/current/power only — never tapped
 *     directly onto the smartphone's internal lithium-ion battery terminals.
 *   - DS18B20 1-Wire Surface Temperature Probe (DATA: GPIO 4 with 4.7 kOhm pull-up to 3.3V)
 *     NOTE: Mounted externally near the rear smartphone chassis over the battery zone
 *     using non-conductive thermal tape without obstructing heat dissipation.
 */

#include <WiFi.h>
#include <HTTPClient.h>
#include <PubSubClient.h>
#include <Wire.h>
#include <Adafruit_INA219.h>
#include <OneWire.h>
#include <DallasTemperature.h>

// Configure Wi-Fi and Backend via build flags or local secrets header (never commit credentials)
const char* WIFI_SSID       = "YOUR_WIFI_SSID";
const char* WIFI_PASSWORD   = "YOUR_WIFI_PASSWORD";
const char* SERVER_ENDPOINT = "http://192.168.1.50:3000/api/iot/readings";
const char* DEVICE_API_KEY  = "REPLACE_WITH_SESSION_OR_ENV_KEY";
const char* DEVICE_ID       = "dev-pixel7a-lab01";
const char* ESP32_NODE_ID   = "ESP32-NODE-01";

// Optional MQTT Broker configuration
const bool  USE_MQTT        = false;
const char* MQTT_BROKER     = "192.168.1.50";
const int   MQTT_PORT       = 1883;
const char* MQTT_TOPIC      = "smartphonex/esp32/node01/telemetry";

#define ONE_WIRE_BUS 4
Adafruit_INA219 ina219;
OneWire oneWire(ONE_WIRE_BUS);
DallasTemperature tempSensors(&oneWire);

WiFiClient wifiClient;
PubSubClient mqttClient(wifiClient);

unsigned long lastSampleMs = 0;
const unsigned long SAMPLE_INTERVAL_MS = 2500;

void connectWiFi() {
  WiFi.mode(WIFI_STA);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.print("Connecting to Wi-Fi");
  int attempts = 0;
  while (WiFi.status() != WL_CONNECTED && attempts < 30) {
    delay(500);
    Serial.print(".");
    attempts++;
  }
  Serial.println(WiFi.status() == WL_CONNECTED ? "\nWi-Fi Connected." : "\nWi-Fi Retry Pending.");
}

void setup() {
  Serial.begin(115200);
  Wire.begin(21, 22);

  if (!ina219.begin()) {
    Serial.println("ERROR: INA219 sensor not detected on I2C bus (0x40).");
  }
  tempSensors.begin();
  connectWiFi();

  if (USE_MQTT) {
    mqttClient.setServer(MQTT_BROKER, MQTT_PORT);
  }
}

void loop() {
  if (WiFi.status() != WL_CONNECTED) {
    connectWiFi();
  }

  unsigned long now = millis();
  if (now - lastSampleMs < SAMPLE_INTERVAL_MS) {
    return;
  }
  lastSampleMs = now;

  // Read INA219 External USB Charging Bus
  float busVoltageV = ina219.getBusVoltage_V();
  float currentMa   = ina219.getCurrent_mA();
  float powerMw     = ina219.getPower_mW();

  // Read DS18B20 External Surface Temperature
  tempSensors.requestTemperatures();
  float surfaceTempC = tempSensors.getTempCByIndex(0);

  String status = "NOMINAL";
  if (surfaceTempC == DEVICE_DISCONNECTED_C || surfaceTempC < -55.0) {
    status = "SENSOR_FAULT";
  } else if (surfaceTempC >= 43.0) {
    status = "THERMAL_WARNING";
  } else if (currentMa >= 3500.0) {
    status = "OVERCURRENT_WARNING";
  }

  String jsonPayload = "{";
  jsonPayload += "\"deviceId\":\"" + String(DEVICE_ID) + "\",";
  jsonPayload += "\"esp32NodeId\":\"" + String(ESP32_NODE_ID) + "\",";
  jsonPayload += "\"ina219VoltageV\":" + String(busVoltageV, 3) + ",";
  jsonPayload += "\"ina219CurrentMa\":" + String(currentMa, 1) + ",";
  jsonPayload += "\"ina219PowerMw\":" + String(powerMw, 1) + ",";
  jsonPayload += "\"ds18b20SurfaceTempC\":" + String(surfaceTempC, 2) + ",";
  jsonPayload += "\"wifiRssiDbm\":" + String(WiFi.RSSI()) + ",";
  jsonPayload += "\"sensorStatus\":\"" + status + "\"";
  jsonPayload += "}";

  if (USE_MQTT) {
    if (!mqttClient.connected()) {
      mqttClient.connect(ESP32_NODE_ID);
    }
    mqttClient.publish(MQTT_TOPIC, jsonPayload.c_str());
    mqttClient.loop();
  } else if (WiFi.status() == WL_CONNECTED) {
    HTTPClient http;
    http.begin(SERVER_ENDPOINT);
    http.addHeader("Content-Type", "application/json");
    http.addHeader("X-Device-Key", DEVICE_API_KEY);
    int httpCode = http.POST(jsonPayload);
    Serial.printf("POST %d | V=%.2fV I=%.0fmA T=%.2fC\n", httpCode, busVoltageV, currentMa, surfaceTempC);
    http.end();
  }
}
