# SmartPhoneX — IoT-Based Smartphone Health Monitoring, Usage Analysis & Battery-Life Prediction System

## Overview
SmartPhoneX combines physical IoT power/thermal instrumentation (**ESP32 + INA219 + DS18B20**) with an **Android Java diagnostics client**, **SQLite telemetry storage**, **machine learning regression/classification**, and an interactive **React + Chart.js web dashboard**.

## Project Structure
- `/` — Live full-stack Node/Express + SQLite + React + Chart.js web platform (runs on port 3000)
- `/companion/backend/` — Python Flask REST API (`app.py`), Scikit-learn ML modules (`ml_models.py`), Paho-MQTT subscriber (`mqtt_subscriber.py`), `requirements.txt`
- `/companion/esp32_firmware/` — Arduino/C++ firmware (`smartphonex_esp32.ino`) for ESP32 + INA219 + DS18B20
- `/companion/android_java/` — Java `BatteryManager` & `UsageStatsManager` collector + API docs
- `/companion/dataset/` — Sample telemetry CSV dataset

## Hardware Safety Notes
1. **INA219 Wiring**: Connect the INA219 sensor exclusively in series on an isolated, fuse-protected external USB-C VBUS breakout path. Never solder or tap directly onto the smartphone's internal lithium-ion battery leads.
2. **DS18B20 Mounting**: Place the waterproof probe against the rear exterior surface over the battery area using non-conductive Kapton/thermal tape with a 4.7 kΩ pull-up resistor between DATA (GPIO 4) and 3.3V.

## Running the Live Platform
```bash
npm install
npm run dev
```

## Running the Companion Python Flask + MQTT Stack (Optional Lab Setup)
```bash
cd companion/backend
pip install -r requirements.txt
python app.py
```
