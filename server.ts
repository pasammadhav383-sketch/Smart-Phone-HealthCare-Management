import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { createServer as createViteServer } from 'vite';
import {
  getActiveDevice,
  getAllDevices,
  getAndroidHistory,
  getIotHistory,
  getLatestAndroidReading,
  getLatestIotReading,
  getTelemetryCounts,
  getUsageSummary,
  insertAndroidReading,
  insertIotReading,
  registerOrUpdateDevice,
  seedDatabaseIfEmpty,
  setActiveDevice,
} from './src/server/db';
import {
  estimateBatteryHealth,
  predictBatteryRuntime,
  predictLongTermLifespan,
} from './src/server/mlEngine';
import type {
  AndroidReading,
  DashboardPayload,
  IotSensorReading,
  SystemTelemetryState,
} from './src/types/telemetry';

const PORT = Number(process.env.PORT || 3000);
const COMPANION_ROOT = path.resolve(process.cwd(), 'companion');

// Ephemeral session key if SMARTPHONEX_DEVICE_KEY env var is not configured
const EPHEMERAL_DEVICE_KEY = crypto.randomBytes(18).toString('hex');
function getActiveDeviceKey(): string {
  const configured = process.env.SMARTPHONEX_DEVICE_KEY?.trim();
  return configured && configured.length > 0 ? configured : EPHEMERAL_DEVICE_KEY;
}

function verifyDeviceKeyHeader(req: Request): boolean {
  const headerVal =
    req.header('x-device-key') ||
    (req.header('authorization')?.startsWith('Bearer ') ? req.header('authorization')!.slice(7) : '');
  if (!headerVal) return false;
  const expected = getActiveDeviceKey();
  const bufA = Buffer.from(headerVal);
  const bufB = Buffer.from(expected);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

// Initialize SQLite database & seed initial demonstration records if empty
seedDatabaseIfEmpty();

// Live runtime telemetry state
const runtimeState: SystemTelemetryState = {
  monitoringActive: true,
  simulationMode: true,
  esp32Connected: true,
  androidConnected: true,
  mqttBrokerStatus: 'CONNECTED (LOCAL SIM/HTTP BRIDGE)',
  lastIotSyncAt: new Date().toISOString(),
  lastAndroidSyncAt: new Date().toISOString(),
  totalIotRecords: 0,
  totalAndroidRecords: 0,
};

let pendingInjectedFault: 'NONE' | 'THERMAL_SPIKE' | 'DS18B20_DISCONNECTED' | 'OVERCURRENT' = 'NONE';
let simTickCounter = 0;

// SSE client registry
const sseClients = new Set<Response>();

function buildDashboardPayload(): DashboardPayload {
  const activeDevice = getActiveDevice();
  const devices = getAllDevices();
  const latestIot = getLatestIotReading(activeDevice.id);
  const latestAndroid = getLatestAndroidReading(activeDevice.id);
  const iotHistory = getIotHistory(activeDevice.id, 48);
  const androidHistory = getAndroidHistory(activeDevice.id, 48);
  const counts = getTelemetryCounts();

  runtimeState.totalIotRecords = counts.totalIotRecords;
  runtimeState.totalAndroidRecords = counts.totalAndroidRecords;
  runtimeState.lastIotSyncAt = latestIot?.recordedAt ?? null;
  runtimeState.lastAndroidSyncAt = latestAndroid?.recordedAt ?? null;

  const batteryHealth = estimateBatteryHealth(activeDevice, latestIot, latestAndroid);
  const runtimePrediction = predictBatteryRuntime(activeDevice, latestIot, latestAndroid, androidHistory);
  const lifespanPrediction = predictLongTermLifespan(activeDevice, batteryHealth, latestIot, androidHistory);

  return {
    activeDevice,
    devices,
    latestIot,
    latestAndroid,
    iotHistory,
    androidHistory,
    batteryHealth,
    runtimePrediction,
    lifespanPrediction,
    systemState: { ...runtimeState },
  };
}

function broadcastDashboardUpdate(): void {
  if (sseClients.size === 0) return;
  const payload = JSON.stringify(buildDashboardPayload());
  for (const client of sseClients) {
    client.write(`event: telemetry\ndata: ${payload}\n\n`);
  }
}

function generateSimulatedStep(): { iot: IotSensorReading; android: AndroidReading } {
  const device = getActiveDevice();
  const prevIot = getLatestIotReading(device.id);
  const prevAndroid = getLatestAndroidReading(device.id);
  simTickCounter += 1;

  const isChargingCycle = simTickCounter % 14 < 8;
  const baseVoltage = isChargingCycle ? 5.08 + Math.sin(simTickCounter * 0.4) * 0.05 : 4.96 + Math.cos(simTickCounter * 0.3) * 0.02;
  let currentMa = isChargingCycle
    ? Math.round(1450 + Math.sin(simTickCounter * 0.5) * 280)
    : Math.round(42 + Math.abs(Math.sin(simTickCounter)) * 18);
  let surfaceTemp = Number(
    (isChargingCycle ? 32.1 + Math.sin(simTickCounter * 0.3) * 1.4 : 29.4 + Math.cos(simTickCounter * 0.3) * 0.9).toFixed(2)
  );
  let sensorStatus: IotSensorReading['sensorStatus'] = 'NOMINAL';
  let faultMessage: string | null = null;

  if (pendingInjectedFault === 'THERMAL_SPIKE') {
    surfaceTemp = 44.6;
    sensorStatus = 'THERMAL_WARNING';
    faultMessage = 'DS18B20 surface probe detected abnormal heating (> 43.0 °C threshold). Reduce charging load.';
    pendingInjectedFault = 'NONE';
  } else if (pendingInjectedFault === 'DS18B20_DISCONNECTED') {
    surfaceTemp = -127.0;
    sensorStatus = 'SENSOR_FAULT';
    faultMessage = 'DS18B20 returned -127.0 °C (1-Wire bus open or 4.7 kOhm pull-up disconnected).';
    pendingInjectedFault = 'NONE';
  } else if (pendingInjectedFault === 'OVERCURRENT') {
    currentMa = 3840;
    sensorStatus = 'OVERCURRENT_WARNING';
    faultMessage = 'INA219 detected external supply current > 3500 mA. Inspect USB-C PD negotiation.';
    pendingInjectedFault = 'NONE';
  }

  const voltageV = Number(baseVoltage.toFixed(3));
  const powerMw = Number((voltageV * currentMa).toFixed(1));
  const rssi = Math.round(-55 - Math.abs(Math.sin(simTickCounter * 0.7)) * 9);
  const nowIso = new Date().toISOString();

  const iot = insertIotReading({
    deviceId: device.id,
    esp32NodeId: 'ESP32-NODE-01',
    ina219VoltageV: voltageV,
    ina219CurrentMa: currentMa,
    ina219PowerMw: powerMw,
    ds18b20SurfaceTempC: surfaceTemp,
    wifiRssiDbm: rssi,
    sensorStatus,
    faultMessage,
    sourceMode: 'SIMULATED',
    recordedAt: nowIso,
  });

  const prevPct = prevAndroid?.batteryPct ?? 72;
  const nextPct = isChargingCycle
    ? Number(Math.min(98, prevPct + 0.4).toFixed(1))
    : Number(Math.max(18, prevPct - 0.3).toFixed(1));
  const battMv = Math.round(3750 + (nextPct / 100) * 590);
  const internalTemp = surfaceTemp < -50 ? (prevAndroid?.internalTempC ?? 32.5) : Number((surfaceTemp + 1.8).toFixed(1));
  const sotMin = (prevAndroid?.screenOnTimeMin ?? 220) + (simTickCounter % 3 === 0 ? 1 : 0);
  const effectiveCap = device.currentCapacityMah ?? Math.round(device.originalCapacityMah * 0.9);

  const android = insertAndroidReading({
    deviceId: device.id,
    androidVersion: prevAndroid?.androidVersion ?? 'Android 13 (API 33)',
    batteryPct: nextPct,
    batteryVoltageMv: battMv,
    internalTempC: internalTemp,
    chargingStatus: nextPct >= 98 ? 'FULL' : isChargingCycle ? 'CHARGING_PD' : 'DISCHARGING',
    chargeCounterUah: Math.round((nextPct / 100) * effectiveCap * 1000),
    cycleCountReported: device.cycleCount,
    screenOnTimeMin: sotMin,
    screenOffDrainPctHr: prevAndroid?.screenOffDrainPctHr ?? 1.22,
    dailyConsumptionMah: Math.round(1820 + sotMin * 2.1),
    chargingFrequencyPerDay: prevAndroid?.chargingFrequencyPerDay ?? 1.6,
    avgChargeDurationMin: prevAndroid?.avgChargeDurationMin ?? 54,
    supportedParams: prevAndroid?.supportedParams ?? [
      'Build.MANUFACTURER & Build.MODEL',
      'BatteryManager.EXTRA_LEVEL',
      'BatteryManager.EXTRA_VOLTAGE',
      'BatteryManager.EXTRA_TEMPERATURE',
      'BatteryManager.EXTRA_STATUS / PLUGGED',
      'BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER',
      'UsageStatsManager.queryUsageStats (Screen-On & App Usage)',
    ],
    unsupportedParams: prevAndroid?.unsupportedParams ?? [
      'BatteryManager.BATTERY_PROPERTY_CYCLE_COUNT (Requires Android 14+ OEM HAL)',
      'Direct Cell Internal Impedance (Restricted Kernel Sysfs)',
    ],
    appUsage: prevAndroid?.appUsage ?? [],
    sourceMode: 'SIMULATED',
    recordedAt: nowIso,
  });

  runtimeState.esp32Connected = true;
  runtimeState.androidConnected = true;
  return { iot, android };
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '512kb' }));

  // Background live simulation tick every 3.5 seconds when monitoring & simulation mode are enabled
  setInterval(() => {
    if (runtimeState.monitoringActive && runtimeState.simulationMode) {
      generateSimulatedStep();
      broadcastDashboardUpdate();
    }
  }, 3500);

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'SmartPhoneX Telemetry Engine', timestamp: new Date().toISOString() });
  });

  app.get('/api/dashboard', (_req, res) => {
    res.json(buildDashboardPayload());
  });

  app.get('/api/stream', (req, res) => {
    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();

    sseClients.add(res);
    res.write(`event: telemetry\ndata: ${JSON.stringify(buildDashboardPayload())}\n\n`);

    req.on('close', () => {
      sseClients.delete(res);
    });
  });

  app.get('/api/devices', (_req, res) => {
    res.json({ devices: getAllDevices(), activeDevice: getActiveDevice() });
  });

  app.post('/api/devices', (req, res) => {
    const body = req.body ?? {};
    const brand = typeof body.brand === 'string' ? body.brand.trim().slice(0, 60) : '';
    const model = typeof body.model === 'string' ? body.model.trim().slice(0, 80) : '';
    const originalCapacityMah = Number(body.originalCapacityMah);

    if (!brand || !model || !Number.isFinite(originalCapacityMah) || originalCapacityMah < 500 || originalCapacityMah > 15000) {
      res.status(400).json({ error: 'Valid brand, model, and originalCapacityMah (500–15000) are required.' });
      return;
    }

    const currentCapacityMah =
      body.currentCapacityMah !== null && body.currentCapacityMah !== undefined && body.currentCapacityMah !== ''
        ? Number(body.currentCapacityMah)
        : null;
    if (currentCapacityMah !== null && (!Number.isFinite(currentCapacityMah) || currentCapacityMah < 200 || currentCapacityMah > 15000)) {
      res.status(400).json({ error: 'currentCapacityMah must be between 200 and 15000.' });
      return;
    }

    const cycleCount =
      body.cycleCount !== null && body.cycleCount !== undefined && body.cycleCount !== '' ? Number(body.cycleCount) : null;
    if (cycleCount !== null && (!Number.isFinite(cycleCount) || cycleCount < 0 || cycleCount > 5000)) {
      res.status(400).json({ error: 'cycleCount must be between 0 and 5000.' });
      return;
    }

    const dailyUsageHours =
      body.dailyUsageHours !== null && body.dailyUsageHours !== undefined && body.dailyUsageHours !== ''
        ? Number(body.dailyUsageHours)
        : null;

    const validConditions = ['Mint', 'Good', 'Fair', 'Worn'] as const;
    const physicalCondition = validConditions.includes(body.physicalCondition) ? body.physicalCondition : 'Good';

    const device = registerOrUpdateDevice({
      id: typeof body.id === 'string' ? body.id : undefined,
      brand,
      model,
      purchaseDate: typeof body.purchaseDate === 'string' && body.purchaseDate ? body.purchaseDate : null,
      firstUseDate: typeof body.firstUseDate === 'string' && body.firstUseDate ? body.firstUseDate : null,
      datesVerified: Boolean(body.datesVerified),
      originalCapacityMah: Math.round(originalCapacityMah),
      currentCapacityMah: currentCapacityMah !== null ? Math.round(currentCapacityMah) : null,
      cycleCount: cycleCount !== null ? Math.round(cycleCount) : null,
      dailyUsageHours: dailyUsageHours !== null && Number.isFinite(dailyUsageHours) ? Math.min(24, Math.max(0, dailyUsageHours)) : null,
      storageUsedPct: Math.min(99, Math.max(5, Number(body.storageUsedPct) || 45)),
      osSecurityPatchMonths: Math.min(72, Math.max(0, Number(body.osSecurityPatchMonths) || 4)),
      performanceScore: Math.min(100, Math.max(20, Number(body.performanceScore) || 84)),
      physicalCondition,
      dataSourceType: runtimeState.simulationMode ? 'SIMULATED' : 'LIVE',
    });

    // Ensure the newly registered device has baseline telemetry points if it has none yet
    if (getIotHistory(device.id, 1).length === 0) {
      generateSimulatedStep();
    }

    broadcastDashboardUpdate();
    res.status(201).json({ device, dashboard: buildDashboardPayload() });
  });

  app.put('/api/devices/:id/select', (req, res) => {
    const selected = setActiveDevice(req.params.id);
    if (!selected) {
      res.status(404).json({ error: 'Device not found.' });
      return;
    }
    if (getIotHistory(selected.id, 1).length === 0) {
      generateSimulatedStep();
    }
    broadcastDashboardUpdate();
    res.json({ device: selected, dashboard: buildDashboardPayload() });
  });

  // External ESP32 Hardware Telemetry Ingestion Endpoint (authenticated via X-Device-Key)
  app.post('/api/iot/readings', (req, res) => {
    if (!verifyDeviceKeyHeader(req)) {
      res.status(401).json({ error: 'Unauthorized: missing or invalid X-Device-Key header.' });
      return;
    }

    const b = req.body ?? {};
    const voltageV = Number(b.ina219VoltageV);
    const currentMa = Number(b.ina219CurrentMa);
    const surfaceTempC = Number(b.ds18b20SurfaceTempC);

    if (!Number.isFinite(voltageV) || voltageV < 0 || voltageV > 26) {
      res.status(422).json({ error: 'ina219VoltageV must be between 0V and 26V.' });
      return;
    }
    if (!Number.isFinite(currentMa) || currentMa < -500 || currentMa > 6000) {
      res.status(422).json({ error: 'ina219CurrentMa out of INA219 sensor range (-500 to 6000 mA).' });
      return;
    }
    if (!Number.isFinite(surfaceTempC)) {
      res.status(422).json({ error: 'ds18b20SurfaceTempC must be a valid numeric reading.' });
      return;
    }

    let sensorStatus: IotSensorReading['sensorStatus'] = 'NOMINAL';
    let faultMessage: string | null = null;
    if (surfaceTempC <= -55 || surfaceTempC >= 125) {
      sensorStatus = 'SENSOR_FAULT';
      faultMessage = 'DS18B20 probe disconnected or reading out of bounds (-55°C to 125°C).';
    } else if (surfaceTempC >= 43) {
      sensorStatus = 'THERMAL_WARNING';
      faultMessage = `Abnormal surface temperature detected (${surfaceTempC.toFixed(1)} °C).`;
    } else if (currentMa >= 3500) {
      sensorStatus = 'OVERCURRENT_WARNING';
      faultMessage = `High external charging current (${currentMa.toFixed(0)} mA).`;
    }

    const activeDevice = getActiveDevice();
    const targetDeviceId = typeof b.deviceId === 'string' && b.deviceId ? b.deviceId : activeDevice.id;
    const powerMw = Number.isFinite(Number(b.ina219PowerMw)) ? Number(b.ina219PowerMw) : Number((voltageV * currentMa).toFixed(1));

    const inserted = insertIotReading({
      deviceId: targetDeviceId,
      esp32NodeId: typeof b.esp32NodeId === 'string' ? b.esp32NodeId.slice(0, 40) : 'ESP32-NODE-01',
      ina219VoltageV: Number(voltageV.toFixed(3)),
      ina219CurrentMa: Number(currentMa.toFixed(1)),
      ina219PowerMw: Number(powerMw.toFixed(1)),
      ds18b20SurfaceTempC: Number(surfaceTempC.toFixed(2)),
      wifiRssiDbm: Number.isFinite(Number(b.wifiRssiDbm)) ? Math.round(Number(b.wifiRssiDbm)) : -58,
      sensorStatus,
      faultMessage,
      sourceMode: 'LIVE_HARDWARE',
      recordedAt: new Date().toISOString(),
    });

    runtimeState.simulationMode = false;
    runtimeState.esp32Connected = true;
    broadcastDashboardUpdate();
    res.status(201).json({ status: 'recorded', reading: inserted });
  });

  // External Android Java App Ingestion Endpoint
  app.post('/api/android/readings', (req, res) => {
    if (!verifyDeviceKeyHeader(req)) {
      res.status(401).json({ error: 'Unauthorized: missing or invalid X-Device-Key header.' });
      return;
    }

    const b = req.body ?? {};
    const batteryPct = Number(b.batteryPct);
    const batteryVoltageMv = Number(b.batteryVoltageMv);
    const internalTempC = Number(b.internalTempC);

    if (!Number.isFinite(batteryPct) || batteryPct < 0 || batteryPct > 100) {
      res.status(422).json({ error: 'batteryPct must be between 0 and 100.' });
      return;
    }
    if (!Number.isFinite(batteryVoltageMv) || batteryVoltageMv < 2000 || batteryVoltageMv > 5500) {
      res.status(422).json({ error: 'batteryVoltageMv must be between 2000 and 5500 mV.' });
      return;
    }

    const activeDevice = getActiveDevice();
    const targetDeviceId = typeof b.deviceId === 'string' && b.deviceId ? b.deviceId : activeDevice.id;
    const validStatuses = ['CHARGING_AC', 'CHARGING_USB', 'CHARGING_PD', 'DISCHARGING', 'FULL'] as const;
    const chargingStatus = validStatuses.includes(b.chargingStatus) ? b.chargingStatus : 'DISCHARGING';

    const inserted = insertAndroidReading({
      deviceId: targetDeviceId,
      androidVersion: typeof b.androidVersion === 'string' ? b.androidVersion.slice(0, 40) : 'Android 13',
      batteryPct: Number(batteryPct.toFixed(1)),
      batteryVoltageMv: Math.round(batteryVoltageMv),
      internalTempC: Number.isFinite(internalTempC) ? Number(internalTempC.toFixed(1)) : 31.0,
      chargingStatus,
      chargeCounterUah: b.chargeCounterUah !== null && b.chargeCounterUah !== undefined ? Math.round(Number(b.chargeCounterUah)) : null,
      cycleCountReported:
        b.cycleCountReported !== null && b.cycleCountReported !== undefined ? Math.round(Number(b.cycleCountReported)) : null,
      screenOnTimeMin: Math.max(0, Math.round(Number(b.screenOnTimeMin) || 0)),
      screenOffDrainPctHr: Math.max(0.1, Number(b.screenOffDrainPctHr) || 1.2),
      dailyConsumptionMah: Math.max(0, Number(b.dailyConsumptionMah) || 1800),
      chargingFrequencyPerDay: Math.max(0, Number(b.chargingFrequencyPerDay) || 1.4),
      avgChargeDurationMin: Math.max(5, Number(b.avgChargeDurationMin) || 48),
      supportedParams: Array.isArray(b.supportedParams) ? b.supportedParams.map(String) : [],
      unsupportedParams: Array.isArray(b.unsupportedParams) ? b.unsupportedParams.map(String) : [],
      appUsage: Array.isArray(b.appUsage) ? b.appUsage : [],
      sourceMode: 'ANDROID_API',
      recordedAt: new Date().toISOString(),
    });

    runtimeState.androidConnected = true;
    broadcastDashboardUpdate();
    res.status(201).json({ status: 'recorded', reading: inserted });
  });

  // UI Monitoring & Simulation Controls
  app.post('/api/iot/control', (req, res) => {
    const action = String(req.body?.action || '');
    if (action === 'start') {
      runtimeState.monitoringActive = true;
      runtimeState.esp32Connected = true;
    } else if (action === 'stop') {
      runtimeState.monitoringActive = false;
    } else if (action === 'refresh') {
      generateSimulatedStep();
    } else if (action === 'toggle_simulation') {
      runtimeState.simulationMode = Boolean(req.body?.enabled);
      if (!runtimeState.simulationMode) {
        runtimeState.mqttBrokerStatus = 'STANDBY';
      } else {
        runtimeState.mqttBrokerStatus = 'CONNECTED (LOCAL SIM/HTTP BRIDGE)';
      }
    } else if (action === 'inject_fault') {
      const faultType = req.body?.faultType;
      if (faultType === 'THERMAL_SPIKE' || faultType === 'DS18B20_DISCONNECTED' || faultType === 'OVERCURRENT') {
        pendingInjectedFault = faultType;
        generateSimulatedStep();
      }
    } else if (action === 'android_sync_demo') {
      const device = getActiveDevice();
      const prevAndroid = getLatestAndroidReading(device.id);
      const nowIso = new Date().toISOString();
      insertAndroidReading({
        deviceId: device.id,
        androidVersion: 'Android 14 (API 34)',
        batteryPct: prevAndroid ? Math.max(20, Number((prevAndroid.batteryPct - 0.5).toFixed(1))) : 76.5,
        batteryVoltageMv: 4085,
        internalTempC: 32.4,
        chargingStatus: 'DISCHARGING',
        chargeCounterUah: 3040000,
        cycleCountReported: device.cycleCount,
        screenOnTimeMin: (prevAndroid?.screenOnTimeMin ?? 240) + 12,
        screenOffDrainPctHr: 1.18,
        dailyConsumptionMah: 2290,
        chargingFrequencyPerDay: 1.5,
        avgChargeDurationMin: 50,
        supportedParams: [
          'Build.MANUFACTURER & Build.MODEL',
          'BatteryManager.EXTRA_LEVEL',
          'BatteryManager.EXTRA_VOLTAGE',
          'BatteryManager.EXTRA_TEMPERATURE',
          'BatteryManager.EXTRA_STATUS / PLUGGED',
          'BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER',
          'BatteryManager.EXTRA_CYCLE_COUNT (API 34)',
          'UsageStatsManager.queryAndAggregateUsageStats',
        ],
        unsupportedParams: ['Direct Cell Internal Impedance (Kernel Restricted)'],
        appUsage: prevAndroid?.appUsage ?? [],
        sourceMode: 'ANDROID_API',
        recordedAt: nowIso,
      });
      runtimeState.androidConnected = true;
    } else {
      res.status(400).json({ error: 'Unknown control action.' });
      return;
    }

    broadcastDashboardUpdate();
    res.json({ systemState: runtimeState, dashboard: buildDashboardPayload() });
  });

  app.get('/api/usage', (req, res) => {
    const rangeParam = req.query.range;
    const range: 'daily' | 'weekly' | 'monthly' =
      rangeParam === 'weekly' || rangeParam === 'monthly' ? rangeParam : 'daily';
    const device = getActiveDevice();
    res.json(getUsageSummary(device.id, range));
  });

  app.get('/api/pairing-info', (_req, res) => {
    res.json({
      iotEndpoint: '/api/iot/readings',
      androidEndpoint: '/api/android/readings',
      deviceKeyPreview: getActiveDeviceKey(),
      keySource: process.env.SMARTPHONEX_DEVICE_KEY ? 'ENVIRONMENT_SECRET' : 'EPHEMERAL_SESSION_KEY',
    });
  });

  // Serve companion engineering source files safely with path confinement
  app.get('/api/companion-files', (_req, res) => {
    const allowedRelative = [
      'README.md',
      'backend/app.py',
      'backend/ml_models.py',
      'backend/mqtt_subscriber.py',
      'backend/requirements.txt',
      'esp32_firmware/smartphonex_esp32.ino',
      'android_java/SmartPhoneXTelemetryService.java',
      'android_java/API_DOCUMENTATION.md',
      'dataset/smartphone_battery_sample.csv',
    ];

    const files = allowedRelative
      .map((relPath) => {
        const resolved = path.resolve(COMPANION_ROOT, relPath);
        if (!resolved.startsWith(COMPANION_ROOT + path.sep) || !fs.existsSync(resolved)) {
          return null;
        }
        return {
          path: relPath,
          content: fs.readFileSync(resolved, 'utf8'),
        };
      })
      .filter(Boolean);

    res.json({ files });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SmartPhoneX server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SmartPhoneX server:', err);
  process.exit(1);
});
