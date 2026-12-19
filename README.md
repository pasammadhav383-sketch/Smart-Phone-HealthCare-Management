# SmartPhoneX
**Intelligent Smartphone Health Monitoring and Predictive Analytics**
SmartPhoneX is a full-stack IoT and machine learning platform for smartphone health monitoring, usage analytics, and battery-life prediction. It combines non-invasive external charging power and surface temperature measurements from an **ESP32 (INA219 + DS18B20)** hardware node with internal diagnostics from an **Android Java** client, stores timestamped telemetry in **SQLite**, forecasts battery runtime and long-term degradation, and exports PDF diagnostic reports.
---
## Features
- **Overview Dashboard:** Live smartphone identity, battery state of health (`%`), Android `BatteryManager` telemetry, ESP32/INA219/DS18B20 supply and thermal readings, calibrated SVG gauges, Chart.js time-series graphs, and explicit data provenance labeling (IoT sensor, Android API, calculated, ML prediction, simulated demo).
- **IoT Hardware Monitoring:** Dedicated cards for ESP32 DevKit V1, INA219 (external USB-C VBUS charging path), and DS18B20 (rear surface temperature probe). Includes Start/Stop monitoring, live refresh, Simulated IoT Mode toggle, fault-injection alert testing (thermal spike, overcurrent, `-127°C` probe fault), and an interactive system architecture diagram.
- **Android Integration:** Displays connection state, OS version, last sync timestamp, pairing instructions, and a breakdown of supported vs. OEM-restricted Android API parameters.
- **Device Inspection & Wear Classification:** Manual registration and inspection form evaluating cycle count, capacity retention, daily usage hours, and verified vs. estimated purchase/first-use dates to classify devices as *New / Very Lightly Used*, *Lightly Used*, *Moderately Used*, *Heavily Used*, or *Insufficient Data*.
- **Battery Health & Thermal Analysis:** Calculates `Battery Health (%) = (Current Full-Charge Capacity / Original Capacity) × 100`, tracks degradation, compares internal vs. external surface temperatures, analyzes charging behaviour, and surfaces actionable recommendations.
- **Usage Analytics:** Daily, weekly, and monthly views covering screen-on time, screen-on vs. screen-off drain rates, charging frequency/duration, and per-app foreground usage.
- **AI Runtime & Long-Term Lifespan Prediction:** Predicts remaining runtime with 95% confidence bounds and compares OLS Linear Regression, Decision Tree, and Gradient-Residual models. Forecasts 3-, 6-, and 12-month battery health, estimates time to the 80% replacement threshold, and separately assesses overall smartphone useful life (battery, storage, SoC performance, OS patch age, chassis condition).
- **PDF Diagnostic Reports:** One-click export of a formatted multi-section PDF report containing device info, IoT readings, battery health, usage stats, forecasts, and recommendations.
- **Companion Engineering Code Viewer:** Browse and copy the Python Flask, Scikit-learn, MQTT, ESP32 firmware, Android Java, and sample CSV dataset files directly inside the web app.
---
## System Architecture

```text
ESP32 + INA219 + DS18B20  ──(Wi-Fi HTTP / MQTT)──┐
                                                  ├──► Backend API + SQLite + ML Engine ──► React + Chart.js Dashboard
Android Smartphone (Java) ──(Wi-Fi HTTP REST)────┘
