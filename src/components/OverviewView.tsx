import { Line } from 'react-chartjs-2';
import type { DashboardPayload, DataProvenance } from '../types/telemetry';
import { BASE_LINE_OPTIONS } from '../utils/chartSetup';
import { PrecisionGauge } from './PrecisionGauge';
import { ProvenanceText } from './ProvenanceText';

interface OverviewViewProps {
  data: DashboardPayload;
  onNavigate: (tab: string) => void;
}

export function OverviewView({ data, onNavigate }: OverviewViewProps) {
  const { activeDevice, latestIot, latestAndroid, iotHistory, androidHistory, batteryHealth, runtimePrediction, lifespanPrediction, systemState } =
    data;

  const isSim = systemState.simulationMode;
  const iotSource: DataProvenance = latestIot?.sourceMode === 'LIVE_HARDWARE' ? 'ACTUAL_IOT_SENSOR' : 'SIMULATED_DEMO';
  const androidSource: DataProvenance = latestAndroid?.sourceMode === 'ANDROID_API' ? 'ANDROID_REPORTED' : 'SIMULATED_DEMO';

  const timeLabels = iotHistory.map((item) =>
    new Date(item.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  const powerChartData = {
    labels: timeLabels,
    datasets: [
      {
        label: 'INA219 External Power (mW)',
        data: iotHistory.map((r) => r.ina219PowerMw),
        borderColor: '#06b6d4',
        backgroundColor: 'rgba(6, 182, 212, 0.14)',
        fill: true,
        tension: 0.3,
        pointRadius: 1.5,
      },
      {
        label: 'INA219 External Current (mA)',
        data: iotHistory.map((r) => r.ina219CurrentMa),
        borderColor: '#2563eb',
        backgroundColor: 'transparent',
        borderDash: [4, 4],
        tension: 0.3,
        pointRadius: 1.5,
      },
    ],
  };

  const thermalLabels = androidHistory.map((item) =>
    new Date(item.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  const thermalChartData = {
    labels: thermalLabels,
    datasets: [
      {
        label: 'Android Internal Battery Temp (°C)',
        data: androidHistory.map((r) => r.internalTempC),
        borderColor: '#f59e0b',
        backgroundColor: 'rgba(245, 158, 11, 0.1)',
        fill: false,
        tension: 0.3,
        pointRadius: 1.5,
      },
      {
        label: 'DS18B20 Surface Temp (°C)',
        data: iotHistory.slice(-androidHistory.length).map((r) => (r.ds18b20SurfaceTempC > -50 ? r.ds18b20SurfaceTempC : null)),
        borderColor: '#10b981',
        backgroundColor: 'rgba(16, 185, 129, 0.08)',
        fill: true,
        tension: 0.3,
        pointRadius: 1.5,
      },
    ],
  };

  const healthTone =
    batteryHealth.healthPct >= 90
      ? 'emerald'
      : batteryHealth.healthPct >= 82
        ? 'cyan'
        : batteryHealth.healthPct >= 78
          ? 'amber'
          : 'rose';

  const surfaceTemp = latestIot?.ds18b20SurfaceTempC ?? 29.8;
  const tempTone = surfaceTemp >= 42 || surfaceTemp < -50 ? 'rose' : surfaceTemp >= 37 ? 'amber' : 'cyan';

  return (
    <div className="space-y-6">
      {/* Operational Mode & Sensor Alert Strip */}
      {latestIot && latestIot.sensorStatus !== 'NOMINAL' && (
        <div className="bg-rose-950/40 border border-rose-500/40 rounded-xl px-5 py-3.5 flex flex-wrap items-center justify-between gap-4">
          <div className="text-sm text-rose-200">
            <span className="font-mono font-semibold text-rose-400 mr-2">✖ {latestIot.sensorStatus}</span>
            <span>{latestIot.faultMessage || 'Hardware anomaly detected on ESP32 sensor bus.'}</span>
          </div>
          <button
            onClick={() => onNavigate('iot-hardware')}
            className="px-3.5 py-1.5 text-xs font-medium bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Inspect Sensor Node
          </button>
        </div>
      )}

      {/* Primary 4-Domain Telemetry Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
        {/* 1. Device Information */}
        <section className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <h2 className="text-xs font-medium text-slate-400">Connected Smartphone</h2>
              <span className="text-xs font-mono text-emerald-400">● Linked</span>
            </div>
            <p className="text-lg font-display font-semibold text-slate-50 truncate">
              {activeDevice.brand} {activeDevice.model}
            </p>
            <p className="text-xs text-slate-400 mt-1">
              Classification: <span className="text-cyan-300 font-medium">{activeDevice.usageClassification}</span>
            </p>
          </div>
          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
            <ProvenanceText
              source={activeDevice.datesVerified ? 'CALCULATED' : 'SIMULATED_DEMO'}
              extra={activeDevice.datesVerified ? 'Verified dates' : 'Estimated dates'}
            />
            <button
              onClick={() => onNavigate('inspection')}
              className="text-cyan-400 hover:text-cyan-300 font-medium whitespace-nowrap shrink-0"
            >
              Inspect
            </button>
          </div>
        </section>

        {/* 2. Live Battery Information */}
        <section className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <h2 className="text-xs font-medium text-slate-400">Android Battery Telemetry</h2>
              <span className="text-xs font-mono text-blue-400">
                {latestAndroid?.chargingStatus || 'DISCHARGING'}
              </span>
            </div>
            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-mono font-bold text-slate-50 tabular-nums">
                {latestAndroid ? latestAndroid.batteryPct.toFixed(1) : '--'}
              </span>
              <span className="text-xs font-mono text-slate-400">% SoC</span>
              <span className="text-xs font-mono text-slate-400 ml-auto tabular-nums">
                {latestAndroid ? (latestAndroid.batteryVoltageMv / 1000).toFixed(2) : '--'} V
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
              <span>Int Temp: {latestAndroid ? latestAndroid.internalTempC.toFixed(1) : '--'} °C</span>
              <span>
                Cycles: {batteryHealth.cycleCount !== null ? batteryHealth.cycleCount : 'N/A (OEM)'}
              </span>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
            <ProvenanceText source={androidSource} extra="BatteryManager" />
            <button
              onClick={() => onNavigate('android')}
              className="text-cyan-400 hover:text-cyan-300 font-medium whitespace-nowrap shrink-0"
            >
              API Feed
            </button>
          </div>
        </section>

        {/* 3. Live IoT Sensor Information */}
        <section className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <h2 className="text-xs font-medium text-slate-400">ESP32 + INA219 + DS18B20</h2>
              <span className={`text-xs font-mono ${systemState.esp32Connected ? 'text-emerald-400' : 'text-amber-400'}`}>
                {systemState.esp32Connected ? '● Active' : '▲ Standby'}
              </span>
            </div>
            <div className="flex items-baseline gap-3">
              <span className="text-3xl font-mono font-bold text-cyan-300 tabular-nums">
                {latestIot ? (latestIot.ina219PowerMw / 1000).toFixed(2) : '--'}
              </span>
              <span className="text-xs font-mono text-slate-400">W Ext. Supply</span>
              <span className="text-xs font-mono text-slate-400 ml-auto tabular-nums">
                {latestIot ? `${latestIot.wifiRssiDbm} dBm` : '--'}
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
              <span>
                {latestIot ? `${latestIot.ina219VoltageV.toFixed(2)}V / ${latestIot.ina219CurrentMa.toFixed(0)}mA` : '--'}
              </span>
              <span>
                Surf: {latestIot && latestIot.ds18b20SurfaceTempC > -50 ? `${latestIot.ds18b20SurfaceTempC.toFixed(1)} °C` : 'FAULT'}
              </span>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
            <ProvenanceText
              source={iotSource}
              extra={latestIot ? new Date(latestIot.recordedAt).toLocaleTimeString() : 'Waiting'}
            />
            <button
              onClick={() => onNavigate('iot-hardware')}
              className="text-cyan-400 hover:text-cyan-300 font-medium whitespace-nowrap shrink-0"
            >
              Sensors
            </button>
          </div>
        </section>

        {/* 4. Prediction Information */}
        <section className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1">
              <h2 className="text-xs font-medium text-slate-400">AI Predictive Forecast</h2>
              <span className="text-xs font-mono text-indigo-400">
                {lifespanPrediction.overallDeviceAssessment.overallCondition}
              </span>
            </div>
            <div className="flex items-baseline gap-2">
              <span className="text-3xl font-mono font-bold text-slate-50 tabular-nums">
                {runtimePrediction.estimatedRemainingFormatted}
              </span>
              <span className="text-xs font-mono text-slate-400">
                ±{runtimePrediction.uncertaintyRangeMin}m
              </span>
            </div>
            <div className="mt-2 flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
              <span>Wear: {batteryHealth.degradationPct.toFixed(1)}%</span>
              <span>RUL: {lifespanPrediction.remainingBatteryUsefulLifeMonths} mo</span>
            </div>
          </div>
          <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between text-xs">
            <ProvenanceText
              source="ML_PREDICTION"
              extra={isSim ? 'Baseline Demo' : 'Empirical'}
            />
            <button
              onClick={() => onNavigate('runtime')}
              className="text-cyan-400 hover:text-cyan-300 font-medium whitespace-nowrap shrink-0"
            >
              Forecasts
            </button>
          </div>
        </section>
      </div>

      {/* Gauges + Live Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        {/* Left Column: Calibrated Gauges & Health Summary */}
        <div className="lg:col-span-4 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-4">
            <PrecisionGauge
              label="Battery Health (Capacity Retention)"
              value={batteryHealth.healthPct}
              min={50}
              max={100}
              unit="%"
              statusText={batteryHealth.statusLabel}
              tone={healthTone}
              subLabel={`${batteryHealth.currentFullChargeCapacityMah} / ${batteryHealth.originalCapacityMah} mAh`}
            />
            <PrecisionGauge
              label="DS18B20 Rear Surface Thermal Probe"
              value={surfaceTemp > -50 ? surfaceTemp : 0}
              min={15}
              max={55}
              unit="°C"
              statusText={latestIot?.sensorStatus === 'NOMINAL' ? 'Nominal' : latestIot?.sensorStatus || 'Standby'}
              tone={tempTone}
              subLabel={`Internal Δ ${batteryHealth.thermalDeltaC.toFixed(1)} °C`}
            />
          </div>
        </div>

        {/* Right Column: Live Monitoring Graphs */}
        <div className="lg:col-span-8 space-y-4">
          <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-display font-semibold text-slate-100">
                  External USB-C Charging Power &amp; Current (INA219)
                </h3>
                <p className="text-xs text-slate-400">
                  Measures external charging supply path only — isolated from internal lithium-ion cell leads
                </p>
              </div>
              <ProvenanceText source={iotSource} extra="Live 3.5s Telemetry" />
            </div>
            <div className="h-56">
              <Line data={powerChartData} options={BASE_LINE_OPTIONS} />
            </div>
          </div>

          <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <div>
                <h3 className="text-sm font-display font-semibold text-slate-100">
                  Internal Battery Temperature vs. External Surface Temperature
                </h3>
                <p className="text-xs text-slate-400">
                  Correlates Android BatteryManager sensor with external DS18B20 rear housing probe
                </p>
              </div>
              <ProvenanceText source="CALCULATED" extra={`Δ ${batteryHealth.thermalDeltaC} °C gradient`} />
            </div>
            <div className="h-48">
              <Line data={thermalChartData} options={BASE_LINE_OPTIONS} />
            </div>
          </div>
        </div>
      </div>

      {/* Bottom Data Provenance & Device Health Summary Matrix */}
      <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
          <div>
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Diagnostic Summary &amp; Telemetry Provenance Audit
            </h3>
            <p className="text-xs text-slate-400">
              Explicit separation between physical IoT sensors, Android OS APIs, derived formulas, ML predictions, and demonstration baselines
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400 tabular-nums">
            DB Records: {systemState.totalIotRecords} IoT · {systemState.totalAndroidRecords} Android
          </span>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
          <div className="border border-slate-800 rounded-lg p-3.5 bg-[#080d1a]">
            <p className="font-mono text-cyan-400 font-medium mb-1">1. Actual IoT Sensor</p>
            <p className="text-slate-300 leading-relaxed">
              INA219 external bus voltage/current &amp; DS18B20 rear surface probe via ESP32.
            </p>
          </div>
          <div className="border border-slate-800 rounded-lg p-3.5 bg-[#080d1a]">
            <p className="font-mono text-blue-400 font-medium mb-1">2. Android API</p>
            <p className="text-slate-300 leading-relaxed">
              Battery %, voltage, internal thermistor, charge counter, and UsageStats foreground time.
            </p>
          </div>
          <div className="border border-slate-800 rounded-lg p-3.5 bg-[#080d1a]">
            <p className="font-mono text-emerald-400 font-medium mb-1">3. Calculated Values</p>
            <p className="text-slate-300 leading-relaxed">
              Health % ({batteryHealth.healthPct}%), thermal delta ({batteryHealth.thermalDeltaC}°C), and charging efficiency.
            </p>
          </div>
          <div className="border border-slate-800 rounded-lg p-3.5 bg-[#080d1a]">
            <p className="font-mono text-indigo-400 font-medium mb-1">4. ML Predictions</p>
            <p className="text-slate-300 leading-relaxed">
              Runtime ({runtimePrediction.estimatedRemainingFormatted}) &amp; 12-mo degradation ({lifespanPrediction.health12MonthsPct}%).
            </p>
          </div>
          <div className="border border-slate-800 rounded-lg p-3.5 bg-[#080d1a]">
            <p className="font-mono text-amber-400 font-medium mb-1">5. Simulated Demo</p>
            <p className="text-slate-300 leading-relaxed">
              {systemState.simulationMode
                ? 'Active: synthetic hardware telemetry stream running while ESP32 bench is offline.'
                : 'Inactive: awaiting live ESP32/Android HTTP ingestion.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
