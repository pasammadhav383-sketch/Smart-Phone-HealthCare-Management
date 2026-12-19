export type DataProvenance =
  | 'ACTUAL_IOT_SENSOR'
  | 'ANDROID_REPORTED'
  | 'CALCULATED'
  | 'ML_PREDICTION'
  | 'SIMULATED_DEMO';

export type UsageClassification =
  | 'New / Very Lightly Used'
  | 'Lightly Used'
  | 'Moderately Used'
  | 'Heavily Used'
  | 'Insufficient Data';

export interface SmartphoneDevice {
  id: string;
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
  physicalCondition: 'Mint' | 'Good' | 'Fair' | 'Worn';
  usageClassification: UsageClassification;
  classificationReason: string;
  classificationFactors: string[];
  dataSourceType: 'LIVE' | 'SIMULATED';
  isActive: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface IotSensorReading {
  id: number;
  deviceId: string;
  esp32NodeId: string;
  ina219VoltageV: number;
  ina219CurrentMa: number;
  ina219PowerMw: number;
  ds18b20SurfaceTempC: number;
  wifiRssiDbm: number;
  sensorStatus: 'NOMINAL' | 'THERMAL_WARNING' | 'OVERCURRENT_WARNING' | 'SENSOR_FAULT' | 'DISCONNECTED';
  faultMessage: string | null;
  sourceMode: 'LIVE_HARDWARE' | 'SIMULATED';
  recordedAt: string;
}

export interface AppUsageEntry {
  packageName: string;
  appName: string;
  category: string;
  minutes: number;
  estimatedBatteryPct: number;
}

export interface AndroidReading {
  id: number;
  deviceId: string;
  androidVersion: string;
  batteryPct: number;
  batteryVoltageMv: number;
  internalTempC: number;
  chargingStatus: 'CHARGING_AC' | 'CHARGING_USB' | 'CHARGING_PD' | 'DISCHARGING' | 'FULL';
  chargeCounterUah: number | null;
  cycleCountReported: number | null;
  screenOnTimeMin: number;
  screenOffDrainPctHr: number;
  dailyConsumptionMah: number;
  chargingFrequencyPerDay: number;
  avgChargeDurationMin: number;
  supportedParams: string[];
  unsupportedParams: string[];
  appUsage: AppUsageEntry[];
  sourceMode: 'ANDROID_API' | 'SIMULATED';
  recordedAt: string;
}

export interface BatteryHealthMetrics {
  originalCapacityMah: number;
  currentFullChargeCapacityMah: number;
  healthPct: number;
  degradationPct: number;
  statusLabel: 'Optimal' | 'Good' | 'Degraded' | 'Replace Soon' | 'Insufficient Data';
  cycleCount: number | null;
  internalTempC: number;
  externalSurfaceTempC: number;
  thermalDeltaC: number;
  chargingEfficiencyPct: number | null;
  chargingBehaviorLabel: string;
  recommendations: string[];
  provenance: DataProvenance;
}

export interface ModelEvaluationMetric {
  modelName: string;
  task: 'Usage Classification' | 'Runtime Regression' | 'Degradation Forecast';
  mae: number;
  rmse: number;
  r2OrAccuracy: number;
  metricUnit: string;
  sampleCount: number;
  isBaselineDemo: boolean;
}

export interface RuntimePrediction {
  estimatedRemainingMinutes: number;
  estimatedRemainingFormatted: string;
  expectedDepletionIso: string;
  predictedHourlyDrainPct: number;
  confidenceLowMin: number;
  confidenceHighMin: number;
  uncertaintyRangeMin: number;
  calibrationLabel: 'Trained on Empirical History' | 'Baseline / Sample Demonstration Calibration';
  hourlyProjection: Array<{
    hourOffset: number;
    label: string;
    predictedPct: number;
    lowPct: number;
    highPct: number;
  }>;
  modelComparison: ModelEvaluationMetric[];
}

export interface LifespanPrediction {
  health3MonthsPct: number;
  health6MonthsPct: number;
  health12MonthsPct: number;
  replacementThresholdPct: number;
  monthsUntilReplacement: number | null;
  remainingBatteryUsefulLifeMonths: number;
  forecastSeries: Array<{
    monthOffset: number;
    label: string;
    linearPct: number;
    gradientBoostedPct: number;
    lowerBoundPct: number;
    upperBoundPct: number;
  }>;
  overallDeviceAssessment: {
    overallCondition: 'Excellent' | 'Good' | 'Moderate' | 'Aging';
    estimatedRemainingDeviceYears: number;
    batteryFactorScore: number;
    storageHealthScore: number;
    performanceScore: number;
    softwareSupportScore: number;
    summaryNote: string;
  };
  calibrationLabel: 'Trained on Empirical History' | 'Baseline / Sample Demonstration Calibration';
}

export interface UsageAnalyticsSummary {
  range: 'daily' | 'weekly' | 'monthly';
  avgScreenOnMinutes: number;
  avgTotalUsageHours: number;
  avgChargingFrequency: number;
  avgChargingDurationMin: number;
  screenOnDrainPctHr: number;
  screenOffDrainPctHr: number;
  topApps: AppUsageEntry[];
  timeline: Array<{
    label: string;
    screenOnMin: number;
    consumptionMah: number;
    chargingSessions: number;
    avgSurfaceTempC: number;
  }>;
}

export interface SystemTelemetryState {
  monitoringActive: boolean;
  simulationMode: boolean;
  esp32Connected: boolean;
  androidConnected: boolean;
  mqttBrokerStatus: 'CONNECTED (LOCAL SIM/HTTP BRIDGE)' | 'STANDBY';
  lastIotSyncAt: string | null;
  lastAndroidSyncAt: string | null;
  totalIotRecords: number;
  totalAndroidRecords: number;
}

export interface DashboardPayload {
  activeDevice: SmartphoneDevice;
  devices: SmartphoneDevice[];
  latestIot: IotSensorReading | null;
  latestAndroid: AndroidReading | null;
  iotHistory: IotSensorReading[];
  androidHistory: AndroidReading[];
  batteryHealth: BatteryHealthMetrics;
  runtimePrediction: RuntimePrediction;
  lifespanPrediction: LifespanPrediction;
  systemState: SystemTelemetryState;
}
