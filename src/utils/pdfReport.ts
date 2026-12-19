import { jsPDF } from 'jspdf';
import type { DashboardPayload, UsageAnalyticsSummary } from '../types/telemetry';

export function generateDiagnosticPdfReport(
  data: DashboardPayload,
  usage: UsageAnalyticsSummary | null
): void {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = 48;

  const addSectionHeader = (title: string) => {
    if (y > 730) {
      doc.addPage();
      y = 48;
    }
    doc.setFillColor(12, 18, 34);
    doc.rect(40, y - 14, pageWidth - 80, 22, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(6, 182, 212);
    doc.text(title.toUpperCase(), 48, y + 1);
    y += 22;
    doc.setTextColor(30, 41, 59);
  };

  const addKeyValue = (label: string, value: string) => {
    if (y > 770) {
      doc.addPage();
      y = 48;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(51, 65, 85);
    doc.text(label, 48, y);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(15, 23, 42);
    const wrapped = doc.splitTextToSize(value, pageWidth - 230);
    doc.text(wrapped, 200, y);
    y += Math.max(15, wrapped.length * 13);
  };

  // Document Banner
  doc.setFillColor(6, 9, 19);
  doc.rect(0, 0, pageWidth, 86, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(18);
  doc.setTextColor(248, 250, 252);
  doc.text('SmartPhoneX Diagnostic Report', 40, 38);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9.5);
  doc.setTextColor(148, 163, 184);
  doc.text(
    `Intelligent Smartphone Health Monitoring & Predictive Analytics  |  Generated: ${new Date().toLocaleString()}`,
    40,
    58
  );
  doc.text(
    `Telemetry Mode: ${
      data.systemState.simulationMode ? 'Simulated IoT Demonstration Mode' : 'Live Hardware & Android API'
    }`,
    40,
    73
  );
  y = 112;

  // 1. Smartphone Information & Usage Classification
  addSectionHeader('1. Smartphone Information & Usage Classification');
  addKeyValue('Device Model', `${data.activeDevice.brand} ${data.activeDevice.model}`);
  addKeyValue(
    'Purchase / First Use',
    `${data.activeDevice.purchaseDate || 'Not provided'} / ${data.activeDevice.firstUseDate || 'Not provided'} (${
      data.activeDevice.datesVerified ? 'Verified' : 'User Estimate'
    })`
  );
  addKeyValue('Usage Classification', data.activeDevice.usageClassification);
  addKeyValue('Classification Rationale', data.activeDevice.classificationReason);
  y += 6;

  // 2. IoT Hardware Telemetry (ESP32 + INA219 + DS18B20)
  addSectionHeader('2. IoT Hardware Readings (ESP32 + INA219 + DS18B20)');
  if (data.latestIot) {
    addKeyValue('ESP32 Node / RSSI', `${data.latestIot.esp32NodeId} (${data.latestIot.wifiRssiDbm} dBm)`);
    addKeyValue(
      'INA219 External Supply',
      `${data.latestIot.ina219VoltageV.toFixed(3)} V  |  ${data.latestIot.ina219CurrentMa.toFixed(
        0
      )} mA  |  ${data.latestIot.ina219PowerMw.toFixed(1)} mW (External charging path only)`
    );
    addKeyValue(
      'DS18B20 Surface Temp',
      `${data.latestIot.ds18b20SurfaceTempC.toFixed(2)} °C (External rear surface near battery)`
    );
    addKeyValue('Sensor Status', `${data.latestIot.sensorStatus} (${data.latestIot.sourceMode})`);
  } else {
    addKeyValue('IoT Telemetry', 'No hardware readings recorded yet.');
  }
  y += 6;

  // 3. Battery Health & Thermal Analysis
  addSectionHeader('3. Battery Health & Temperature Analysis');
  addKeyValue(
    'Capacity Retention',
    `${data.batteryHealth.currentFullChargeCapacityMah} mAh / ${data.batteryHealth.originalCapacityMah} mAh`
  );
  addKeyValue(
    'Battery Health / Wear',
    `${data.batteryHealth.healthPct.toFixed(2)}% Health  (${data.batteryHealth.degradationPct.toFixed(
      2
    )}% Degradation) — Status: ${data.batteryHealth.statusLabel}`
  );
  addKeyValue(
    'Thermal Comparison',
    `Android Internal: ${data.batteryHealth.internalTempC.toFixed(
      1
    )} °C  |  DS18B20 Surface: ${data.batteryHealth.externalSurfaceTempC.toFixed(
      1
    )} °C  (Delta: ${data.batteryHealth.thermalDeltaC.toFixed(2)} °C)`
  );
  addKeyValue('Charging Behaviour', data.batteryHealth.chargingBehaviorLabel);
  y += 6;

  // 4. Usage Statistics
  addSectionHeader('4. Smartphone Usage Statistics');
  if (usage) {
    addKeyValue('Avg Screen-On Time', `${usage.avgScreenOnMinutes} min/day (${usage.avgTotalUsageHours} hrs active)`);
    addKeyValue(
      'Drain Rates',
      `Screen-On: ${usage.screenOnDrainPctHr}%/hr  |  Screen-Off Standby: ${usage.screenOffDrainPctHr}%/hr`
    );
    addKeyValue(
      'Charging Frequency',
      `${usage.avgChargingFrequency} sessions/day (Avg duration ${usage.avgChargingDurationMin} min)`
    );
  }
  y += 6;

  // 5. Runtime & Long-Term Lifespan Predictions
  addSectionHeader('5. AI Runtime & Long-Term Lifespan Predictions');
  addKeyValue('Calibration Status', data.runtimePrediction.calibrationLabel);
  addKeyValue(
    'Estimated Remaining Runtime',
    `${data.runtimePrediction.estimatedRemainingFormatted} (±${data.runtimePrediction.uncertaintyRangeMin} min confidence interval)`
  );
  addKeyValue(
    'Projected Depletion Time',
    new Date(data.runtimePrediction.expectedDepletionIso).toLocaleTimeString()
  );
  addKeyValue(
    'Degradation Forecast',
    `3 Mo: ${data.lifespanPrediction.health3MonthsPct}%  |  6 Mo: ${data.lifespanPrediction.health6MonthsPct}%  |  12 Mo: ${data.lifespanPrediction.health12MonthsPct}%`
  );
  addKeyValue(
    '80% Replacement Horizon',
    `${data.lifespanPrediction.remainingBatteryUsefulLifeMonths} months remaining`
  );
  addKeyValue(
    'Overall Device Condition',
    `${data.lifespanPrediction.overallDeviceAssessment.overallCondition} (~${data.lifespanPrediction.overallDeviceAssessment.estimatedRemainingDeviceYears} years total device utility)`
  );
  addKeyValue('Whole-Device Note', data.lifespanPrediction.overallDeviceAssessment.summaryNote);
  y += 6;

  // 6. Engineering Recommendations
  addSectionHeader('6. Diagnostic Recommendations');
  for (const rec of data.batteryHealth.recommendations) {
    addKeyValue('Action Item', rec);
  }

  const safeModel = `${data.activeDevice.brand}_${data.activeDevice.model}`.replace(/[^a-zA-Z0-9_-]/g, '_');
  doc.save(`SmartPhoneX_Report_${safeModel}.pdf`);
}
