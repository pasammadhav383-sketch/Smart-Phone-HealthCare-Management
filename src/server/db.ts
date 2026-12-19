import fs from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import type {
  AndroidReading,
  AppUsageEntry,
  IotSensorReading,
  SmartphoneDevice,
  UsageAnalyticsSummary,
} from '../types/telemetry';
import { classifyDeviceUsage } from './mlEngine';

const DATA_DIR = path.resolve(process.cwd(), 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const DB_PATH = path.join(DATA_DIR, 'smartphonex.db');
const db = new DatabaseSync(DB_PATH);

// Enable WAL mode for concurrent reads and writes
db.exec('PRAGMA journal_mode = WAL;');

db.exec(`
  CREATE TABLE IF NOT EXISTS devices (
    id TEXT PRIMARY KEY,
    brand TEXT NOT NULL,
    model TEXT NOT NULL,
    purchase_date TEXT,
    first_use_date TEXT,
    dates_verified INTEGER NOT NULL DEFAULT 0,
    original_capacity_mah INTEGER NOT NULL,
    current_capacity_mah INTEGER,
    cycle_count INTEGER,
    daily_usage_hours REAL,
    storage_used_pct REAL NOT NULL DEFAULT 48,
    os_security_patch_months INTEGER NOT NULL DEFAULT 6,
    performance_score REAL NOT NULL DEFAULT 84,
    physical_condition TEXT NOT NULL DEFAULT 'Good',
    usage_classification TEXT NOT NULL,
    classification_reason TEXT NOT NULL,
    classification_factors_json TEXT NOT NULL,
    data_source_type TEXT NOT NULL DEFAULT 'SIMULATED',
    is_active INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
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
    fault_message TEXT,
    source_mode TEXT NOT NULL,
    recorded_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS android_readings (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    device_id TEXT NOT NULL,
    android_version TEXT NOT NULL,
    battery_pct REAL NOT NULL,
    battery_voltage_mv INTEGER NOT NULL,
    internal_temp_c REAL NOT NULL,
    charging_status TEXT NOT NULL,
    charge_counter_uah INTEGER,
    cycle_count_reported INTEGER,
    screen_on_time_min INTEGER NOT NULL,
    screen_off_drain_pct_hr REAL NOT NULL,
    daily_consumption_mah REAL NOT NULL,
    charging_frequency_per_day REAL NOT NULL,
    avg_charge_duration_min REAL NOT NULL,
    supported_params_json TEXT NOT NULL,
    unsupported_params_json TEXT NOT NULL,
    app_usage_json TEXT NOT NULL,
    source_mode TEXT NOT NULL,
    recorded_at TEXT NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_iot_device_time ON iot_readings (device_id, recorded_at);
  CREATE INDEX IF NOT EXISTS idx_android_device_time ON android_readings (device_id, recorded_at);
`);

function mapDeviceRow(row: Record<string, unknown>): SmartphoneDevice {
  return {
    id: String(row.id),
    brand: String(row.brand),
    model: String(row.model),
    purchaseDate: row.purchase_date ? String(row.purchase_date) : null,
    firstUseDate: row.first_use_date ? String(row.first_use_date) : null,
    datesVerified: Number(row.dates_verified) === 1,
    originalCapacityMah: Number(row.original_capacity_mah),
    currentCapacityMah: row.current_capacity_mah !== null ? Number(row.current_capacity_mah) : null,
    cycleCount: row.cycle_count !== null ? Number(row.cycle_count) : null,
    dailyUsageHours: row.daily_usage_hours !== null ? Number(row.daily_usage_hours) : null,
    storageUsedPct: Number(row.storage_used_pct),
    osSecurityPatchMonths: Number(row.os_security_patch_months),
    performanceScore: Number(row.performance_score),
    physicalCondition: String(row.physical_condition) as SmartphoneDevice['physicalCondition'],
    usageClassification: String(row.usage_classification) as SmartphoneDevice['usageClassification'],
    classificationReason: String(row.classification_reason),
    classificationFactors: JSON.parse(String(row.classification_factors_json || '[]')),
    dataSourceType: String(row.data_source_type) as SmartphoneDevice['dataSourceType'],
    isActive: Number(row.is_active) === 1,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

function mapIotRow(row: Record<string, unknown>): IotSensorReading {
  return {
    id: Number(row.id),
    deviceId: String(row.device_id),
    esp32NodeId: String(row.esp32_node_id),
    ina219VoltageV: Number(row.ina219_voltage_v),
    ina219CurrentMa: Number(row.ina219_current_ma),
    ina219PowerMw: Number(row.ina219_power_mw),
    ds18b20SurfaceTempC: Number(row.ds18b20_surface_temp_c),
    wifiRssiDbm: Number(row.wifi_rssi_dbm),
    sensorStatus: String(row.sensor_status) as IotSensorReading['sensorStatus'],
    faultMessage: row.fault_message ? String(row.fault_message) : null,
    sourceMode: String(row.source_mode) as IotSensorReading['sourceMode'],
    recordedAt: String(row.recorded_at),
  };
}

function mapAndroidRow(row: Record<string, unknown>): AndroidReading {
  return {
    id: Number(row.id),
    deviceId: String(row.device_id),
    androidVersion: String(row.android_version),
    batteryPct: Number(row.battery_pct),
    batteryVoltageMv: Number(row.battery_voltage_mv),
    internalTempC: Number(row.internal_temp_c),
    chargingStatus: String(row.charging_status) as AndroidReading['chargingStatus'],
    chargeCounterUah: row.charge_counter_uah !== null ? Number(row.charge_counter_uah) : null,
    cycleCountReported: row.cycle_count_reported !== null ? Number(row.cycle_count_reported) : null,
    screenOnTimeMin: Number(row.screen_on_time_min),
    screenOffDrainPctHr: Number(row.screen_off_drain_pct_hr),
    dailyConsumptionMah: Number(row.daily_consumption_mah),
    chargingFrequencyPerDay: Number(row.charging_frequency_per_day),
    avgChargeDurationMin: Number(row.avg_charge_duration_min),
    supportedParams: JSON.parse(String(row.supported_params_json || '[]')),
    unsupportedParams: JSON.parse(String(row.unsupported_params_json || '[]')),
    appUsage: JSON.parse(String(row.app_usage_json || '[]')),
    sourceMode: String(row.source_mode) as AndroidReading['sourceMode'],
    recordedAt: String(row.recorded_at),
  };
}

export function seedDatabaseIfEmpty(): void {
  const countRow = db.prepare('SELECT COUNT(*) as cnt FROM devices').get() as { cnt: number };
  if (countRow.cnt > 0) {
    return;
  }

  const now = new Date();
  const device1Id = 'dev-pixel7a-lab01';
  const device2Id = 'dev-galaxy-s22-lab02';

  const insertDevice = db.prepare(`
    INSERT INTO devices (
      id, brand, model, purchase_date, first_use_date, dates_verified,
      original_capacity_mah, current_capacity_mah, cycle_count, daily_usage_hours,
      storage_used_pct, os_security_patch_months, performance_score, physical_condition,
      usage_classification, classification_reason, classification_factors_json,
      data_source_type, is_active, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const c1 = classifyDeviceUsage({
    purchaseDate: '2025-05-14',
    firstUseDate: '2025-05-16',
    datesVerified: true,
    originalCapacityMah: 4385,
    currentCapacityMah: 3960,
    cycleCount: 284,
    dailyUsageHours: 4.8,
  });

  insertDevice.run(
    device1Id,
    'Google',
    'Pixel 7a (Lab Test Unit)',
    '2025-05-14',
    '2025-05-16',
    1,
    4385,
    3960,
    284,
    4.8,
    54,
    4,
    83,
    'Good',
    c1.classification,
    c1.reason,
    JSON.stringify(c1.factors),
    'SIMULATED',
    1,
    now.toISOString(),
    now.toISOString()
  );

  const c2 = classifyDeviceUsage({
    purchaseDate: '2024-01-10',
    firstUseDate: null,
    datesVerified: false,
    originalCapacityMah: 3700,
    currentCapacityMah: 2940,
    cycleCount: 642,
    dailyUsageHours: 7.2,
  });

  insertDevice.run(
    device2Id,
    'Samsung',
    'Galaxy S22 (Aged Reference)',
    '2024-01-10',
    null,
    0,
    3700,
    2940,
    642,
    7.2,
    81,
    11,
    71,
    'Fair',
    c2.classification,
    c2.reason,
    JSON.stringify(c2.factors),
    'SIMULATED',
    0,
    now.toISOString(),
    now.toISOString()
  );

  const insertIot = db.prepare(`
    INSERT INTO iot_readings (
      device_id, esp32_node_id, ina219_voltage_v, ina219_current_ma,
      ina219_power_mw, ds18b20_surface_temp_c, wifi_rssi_dbm, sensor_status,
      fault_message, source_mode, recorded_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const insertAndroid = db.prepare(`
    INSERT INTO android_readings (
      device_id, android_version, battery_pct, battery_voltage_mv, internal_temp_c,
      charging_status, charge_counter_uah, cycle_count_reported, screen_on_time_min,
      screen_off_drain_pct_hr, daily_consumption_mah, charging_frequency_per_day,
      avg_charge_duration_min, supported_params_json, unsupported_params_json,
      app_usage_json, source_mode, recorded_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  const sampleApps: AppUsageEntry[] = [
    { packageName: 'com.google.android.youtube', appName: 'YouTube', category: 'Video Streaming', minutes: 88, estimatedBatteryPct: 16.4 },
    { packageName: 'com.android.chrome', appName: 'Chrome Browser', category: 'Productivity', minutes: 64, estimatedBatteryPct: 9.8 },
    { packageName: 'com.whatsapp', appName: 'WhatsApp', category: 'Messaging', minutes: 52, estimatedBatteryPct: 6.2 },
    { packageName: 'com.instagram.android', appName: 'Instagram', category: 'Social', minutes: 44, estimatedBatteryPct: 8.1 },
    { packageName: 'com.google.android.apps.maps', appName: 'Google Maps', category: 'Navigation', minutes: 29, estimatedBatteryPct: 7.4 },
    { packageName: 'com.spotify.music', appName: 'Spotify', category: 'Audio', minutes: 41, estimatedBatteryPct: 3.1 },
  ];

  const supportedParams = [
    'Build.MANUFACTURER & Build.MODEL',
    'BatteryManager.EXTRA_LEVEL',
    'BatteryManager.EXTRA_VOLTAGE',
    'BatteryManager.EXTRA_TEMPERATURE',
    'BatteryManager.EXTRA_STATUS / PLUGGED',
    'BatteryManager.BATTERY_PROPERTY_CHARGE_COUNTER',
    'UsageStatsManager.queryUsageStats (Screen-On & App Usage)',
  ];

  const unsupportedParams = [
    'BatteryManager.BATTERY_PROPERTY_CYCLE_COUNT (Requires Android 14+ OEM HAL)',
    'Direct Cell Internal Impedance (Restricted Kernel Sysfs)',
  ];

  // Seed 28 historical points spanning recent intervals
  for (let i = 27; i >= 0; i--) {
    const t = new Date(now.getTime() - i * 15 * 60 * 1000);
    const phase = (27 - i) / 27;
    const isCharging = i <= 6;
    const voltage = isCharging ? Number((5.08 + Math.sin(i) * 0.04).toFixed(3)) : Number((4.98 + Math.cos(i) * 0.02).toFixed(3));
    const current = isCharging ? Math.round(1680 - (6 - i) * 65 + Math.sin(i * 1.4) * 35) : Math.round(45 + Math.sin(i) * 8);
    const power = Math.round(voltage * current);
    const surfaceTemp = Number((29.2 + (isCharging ? 3.8 : 0.8) + Math.sin(i * 0.5) * 0.7).toFixed(2));
    const rssi = Math.round(-56 - Math.abs(Math.sin(i)) * 8);

    insertIot.run(
      device1Id,
      'ESP32-NODE-01',
      voltage,
      current,
      power,
      surfaceTemp,
      rssi,
      'NOMINAL',
      null,
      'SIMULATED',
      t.toISOString()
    );

    const battPct = isCharging ? Math.min(84, Math.round(62 + (6 - i) * 3.4)) : Math.max(58, Math.round(86 - phase * 24));
    const battMv = Math.round(3760 + (battPct / 100) * 580);
    const intTemp = Number((surfaceTemp + 1.9).toFixed(1));
    const sot = Math.round(160 + (27 - i) * 4.2);
    const dailyMah = Math.round(1950 + Math.sin(i * 0.6) * 280 + sot * 1.3);

    insertAndroid.run(
      device1Id,
      'Android 13 (API 33)',
      battPct,
      battMv,
      intTemp,
      isCharging ? 'CHARGING_PD' : 'DISCHARGING',
      Math.round((battPct / 100) * 3960 * 1000),
      null,
      sot,
      1.25,
      dailyMah,
      1.6,
      54,
      JSON.stringify(supportedParams),
      JSON.stringify(unsupportedParams),
      JSON.stringify(sampleApps),
      'SIMULATED',
      t.toISOString()
    );
  }
}

export function getAllDevices(): SmartphoneDevice[] {
  const rows = db.prepare('SELECT * FROM devices ORDER BY is_active DESC, updated_at DESC').all() as Record<string, unknown>[];
  return rows.map(mapDeviceRow);
}

export function getActiveDevice(): SmartphoneDevice {
  const row = db.prepare('SELECT * FROM devices WHERE is_active = 1 LIMIT 1').get() as Record<string, unknown> | undefined;
  if (row) return mapDeviceRow(row);
  const first = db.prepare('SELECT * FROM devices LIMIT 1').get() as Record<string, unknown> | undefined;
  if (!first) {
    seedDatabaseIfEmpty();
    return getActiveDevice();
  }
  return mapDeviceRow(first);
}

export function setActiveDevice(deviceId: string): SmartphoneDevice | null {
  const existing = db.prepare('SELECT id FROM devices WHERE id = ?').get(deviceId) as { id: string } | undefined;
  if (!existing) return null;
  db.prepare('UPDATE devices SET is_active = 0').run();
  db.prepare('UPDATE devices SET is_active = 1, updated_at = ? WHERE id = ?').run(new Date().toISOString(), deviceId);
  return getActiveDevice();
}

export function registerOrUpdateDevice(input: {
  id?: string;
  brand: string;
  model: string;
  purchaseDate: string | null;
  firstUseDate: string | null;
  datesVerified: boolean;
  originalCapacityMah: number;
  currentCapacityMah: number | null;
  cycleCount: number | null;
  dailyUsageHours: number | null;
  storageUsedPct: number;
  osSecurityPatchMonths: number;
  performanceScore: number;
  physicalCondition: SmartphoneDevice['physicalCondition'];
  dataSourceType?: 'LIVE' | 'SIMULATED';
}): SmartphoneDevice {
  const nowIso = new Date().toISOString();
  const id = input.id || `dev-${Date.now().toString(36)}`;
  const cls = classifyDeviceUsage({
    purchaseDate: input.purchaseDate,
    firstUseDate: input.firstUseDate,
    datesVerified: input.datesVerified,
    originalCapacityMah: input.originalCapacityMah,
    currentCapacityMah: input.currentCapacityMah,
    cycleCount: input.cycleCount,
    dailyUsageHours: input.dailyUsageHours,
  });

  db.prepare('UPDATE devices SET is_active = 0').run();

  const existing = db.prepare('SELECT id FROM devices WHERE id = ?').get(id);
  if (existing) {
    db.prepare(`
      UPDATE devices SET
        brand = ?, model = ?, purchase_date = ?, first_use_date = ?, dates_verified = ?,
        original_capacity_mah = ?, current_capacity_mah = ?, cycle_count = ?, daily_usage_hours = ?,
        storage_used_pct = ?, os_security_patch_months = ?, performance_score = ?, physical_condition = ?,
        usage_classification = ?, classification_reason = ?, classification_factors_json = ?,
        data_source_type = ?, is_active = 1, updated_at = ?
      WHERE id = ?
    `).run(
      input.brand,
      input.model,
      input.purchaseDate,
      input.firstUseDate,
      input.datesVerified ? 1 : 0,
      input.originalCapacityMah,
      input.currentCapacityMah,
      input.cycleCount,
      input.dailyUsageHours,
      input.storageUsedPct,
      input.osSecurityPatchMonths,
      input.performanceScore,
      input.physicalCondition,
      cls.classification,
      cls.reason,
      JSON.stringify(cls.factors),
      input.dataSourceType ?? 'LIVE',
      nowIso,
      id
    );
  } else {
    db.prepare(`
      INSERT INTO devices (
        id, brand, model, purchase_date, first_use_date, dates_verified,
        original_capacity_mah, current_capacity_mah, cycle_count, daily_usage_hours,
        storage_used_pct, os_security_patch_months, performance_score, physical_condition,
        usage_classification, classification_reason, classification_factors_json,
        data_source_type, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)
    `).run(
      id,
      input.brand,
      input.model,
      input.purchaseDate,
      input.firstUseDate,
      input.datesVerified ? 1 : 0,
      input.originalCapacityMah,
      input.currentCapacityMah,
      input.cycleCount,
      input.dailyUsageHours,
      input.storageUsedPct,
      input.osSecurityPatchMonths,
      input.performanceScore,
      input.physicalCondition,
      cls.classification,
      cls.reason,
      JSON.stringify(cls.factors),
      input.dataSourceType ?? 'LIVE',
      nowIso,
      nowIso
    );
  }

  return getActiveDevice();
}

export function insertIotReading(reading: Omit<IotSensorReading, 'id'>): IotSensorReading {
  const res = db
    .prepare(`
      INSERT INTO iot_readings (
        device_id, esp32_node_id, ina219_voltage_v, ina219_current_ma,
        ina219_power_mw, ds18b20_surface_temp_c, wifi_rssi_dbm, sensor_status,
        fault_message, source_mode, recorded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      reading.deviceId,
      reading.esp32NodeId,
      reading.ina219VoltageV,
      reading.ina219CurrentMa,
      reading.ina219PowerMw,
      reading.ds18b20SurfaceTempC,
      reading.wifiRssiDbm,
      reading.sensorStatus,
      reading.faultMessage,
      reading.sourceMode,
      reading.recordedAt
    );

  const row = db.prepare('SELECT * FROM iot_readings WHERE id = ?').get(Number(res.lastInsertRowid)) as Record<string, unknown>;
  return mapIotRow(row);
}

export function insertAndroidReading(reading: Omit<AndroidReading, 'id'>): AndroidReading {
  const res = db
    .prepare(`
      INSERT INTO android_readings (
        device_id, android_version, battery_pct, battery_voltage_mv, internal_temp_c,
        charging_status, charge_counter_uah, cycle_count_reported, screen_on_time_min,
        screen_off_drain_pct_hr, daily_consumption_mah, charging_frequency_per_day,
        avg_charge_duration_min, supported_params_json, unsupported_params_json,
        app_usage_json, source_mode, recorded_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `)
    .run(
      reading.deviceId,
      reading.androidVersion,
      reading.batteryPct,
      reading.batteryVoltageMv,
      reading.internalTempC,
      reading.chargingStatus,
      reading.chargeCounterUah,
      reading.cycleCountReported,
      reading.screenOnTimeMin,
      reading.screenOffDrainPctHr,
      reading.dailyConsumptionMah,
      reading.chargingFrequencyPerDay,
      reading.avgChargeDurationMin,
      JSON.stringify(reading.supportedParams),
      JSON.stringify(reading.unsupportedParams),
      JSON.stringify(reading.appUsage),
      reading.sourceMode,
      reading.recordedAt
    );

  const row = db.prepare('SELECT * FROM android_readings WHERE id = ?').get(Number(res.lastInsertRowid)) as Record<string, unknown>;
  return mapAndroidRow(row);
}

export function getIotHistory(deviceId: string, limit = 60): IotSensorReading[] {
  const rows = db
    .prepare('SELECT * FROM iot_readings WHERE device_id = ? ORDER BY id DESC LIMIT ?')
    .all(deviceId, limit) as Record<string, unknown>[];
  return rows.map(mapIotRow).reverse();
}

export function getAndroidHistory(deviceId: string, limit = 60): AndroidReading[] {
  const rows = db
    .prepare('SELECT * FROM android_readings WHERE device_id = ? ORDER BY id DESC LIMIT ?')
    .all(deviceId, limit) as Record<string, unknown>[];
  return rows.map(mapAndroidRow).reverse();
}

export function getLatestIotReading(deviceId: string): IotSensorReading | null {
  const row = db.prepare('SELECT * FROM iot_readings WHERE device_id = ? ORDER BY id DESC LIMIT 1').get(deviceId) as
    | Record<string, unknown>
    | undefined;
  return row ? mapIotRow(row) : null;
}

export function getLatestAndroidReading(deviceId: string): AndroidReading | null {
  const row = db.prepare('SELECT * FROM android_readings WHERE device_id = ? ORDER BY id DESC LIMIT 1').get(deviceId) as
    | Record<string, unknown>
    | undefined;
  return row ? mapAndroidRow(row) : null;
}

export function getTelemetryCounts(): { totalIotRecords: number; totalAndroidRecords: number } {
  const iot = db.prepare('SELECT COUNT(*) as cnt FROM iot_readings').get() as { cnt: number };
  const andr = db.prepare('SELECT COUNT(*) as cnt FROM android_readings').get() as { cnt: number };
  return { totalIotRecords: iot.cnt, totalAndroidRecords: andr.cnt };
}

export function getUsageSummary(deviceId: string, range: 'daily' | 'weekly' | 'monthly'): UsageAnalyticsSummary {
  const latest = getLatestAndroidReading(deviceId) ?? getLatestAndroidReading('dev-pixel7a-lab01');
  const baseSot = latest?.screenOnTimeMin ?? 275;
  const baseMah = latest?.dailyConsumptionMah ?? 2420;
  const baseFreq = latest?.chargingFrequencyPerDay ?? 1.5;
  const baseDur = latest?.avgChargeDurationMin ?? 52;

  const multiplier = range === 'daily' ? 1 : range === 'weekly' ? 7 : 30;
  const topApps = (latest?.appUsage ?? []).map((app) => ({
    ...app,
    minutes: Math.round(app.minutes * (range === 'daily' ? 1 : range === 'weekly' ? 6.8 : 28.4)),
  }));

  let timeline: UsageAnalyticsSummary['timeline'] = [];
  if (range === 'daily') {
    const blocks = ['00:00', '04:00', '08:00', '12:00', '16:00', '20:00'];
    const weights = [0.04, 0.03, 0.19, 0.27, 0.24, 0.23];
    timeline = blocks.map((label, idx) => ({
      label,
      screenOnMin: Math.round(baseSot * weights[idx]),
      consumptionMah: Math.round(baseMah * weights[idx]),
      chargingSessions: idx === 0 || idx === 4 ? 1 : 0,
      avgSurfaceTempC: Number((27.8 + weights[idx] * 24).toFixed(1)),
    }));
  } else if (range === 'weekly') {
    const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    const weights = [0.92, 1.04, 0.88, 1.12, 1.18, 1.24, 0.96];
    timeline = days.map((label, idx) => ({
      label,
      screenOnMin: Math.round(baseSot * weights[idx]),
      consumptionMah: Math.round(baseMah * weights[idx]),
      chargingSessions: Number((baseFreq * weights[idx]).toFixed(1)),
      avgSurfaceTempC: Number((30.2 + weights[idx] * 2.1).toFixed(1)),
    }));
  } else {
    const weeks = ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
    const weights = [0.95, 1.02, 1.07, 0.98];
    timeline = weeks.map((label, idx) => ({
      label,
      screenOnMin: Math.round(baseSot * 7 * weights[idx]),
      consumptionMah: Math.round(baseMah * 7 * weights[idx]),
      chargingSessions: Math.round(baseFreq * 7 * weights[idx]),
      avgSurfaceTempC: Number((31.0 + weights[idx] * 1.4).toFixed(1)),
    }));
  }

  return {
    range,
    avgScreenOnMinutes: Math.round(baseSot * (range === 'daily' ? 1 : 1.02)),
    avgTotalUsageHours: Number(((baseSot / 60) * 1.18).toFixed(1)),
    avgChargingFrequency: Number((baseFreq * (range === 'daily' ? 1 : multiplier)).toFixed(1)),
    avgChargingDurationMin: baseDur,
    screenOnDrainPctHr: Number((8.4 + (baseMah / 2500) * 1.6).toFixed(2)),
    screenOffDrainPctHr: latest?.screenOffDrainPctHr ?? 1.2,
    topApps,
    timeline,
  };
}
