import { Line } from 'react-chartjs-2';
import type { DashboardPayload } from '../types/telemetry';
import { BASE_LINE_OPTIONS } from '../utils/chartSetup';
import { PrecisionGauge } from './PrecisionGauge';
import { ProvenanceText } from './ProvenanceText';

interface BatteryHealthViewProps {
  data: DashboardPayload;
}

export function BatteryHealthView({ data }: BatteryHealthViewProps) {
  const { batteryHealth, latestIot, latestAndroid, iotHistory, androidHistory } = data;

  const healthTone =
    batteryHealth.healthPct >= 92
      ? 'emerald'
      : batteryHealth.healthPct >= 84
        ? 'cyan'
        : batteryHealth.healthPct >= 78
          ? 'amber'
          : 'rose';

  // Historical capacity & degradation trajectory across cycle milestones
  const cyclePoints = [0, 100, 200, 300, 400, 500, 600, 700, 800];
  const currentCycles = batteryHealth.cycleCount ?? 250;
  const degradationChartData = {
    labels: cyclePoints.map((c) => `${c} cyc`),
    datasets: [
      {
        label: 'Expected Li-Ion Retention Curve (%)',
        data: cyclePoints.map((c) => Number(Math.max(72, 100 - c * 0.025).toFixed(1))),
        borderColor: '#334155',
        borderDash: [5, 5],
        tension: 0.25,
        pointRadius: 2,
      },
      {
        label: 'Active Device Health Trajectory (%)',
        data: cyclePoints.map((c) => {
          if (c > currentCycles + 120) return null;
          const ratio = currentCycles > 0 ? (100 - batteryHealth.healthPct) / currentCycles : 0.025;
          return Number(Math.max(65, 100 - c * ratio).toFixed(1));
        }),
        borderColor: '#06b6d4',
        backgroundColor: 'rgba(6, 182, 212, 0.14)',
        fill: true,
        tension: 0.25,
        pointRadius: 3,
      },
    ],
  };

  const voltageLabels = androidHistory.map((r) =>
    new Date(r.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
  );

  const chargingBehaviorChartData = {
    labels: voltageLabels,
    datasets: [
      {
        label: 'Android Cell Voltage (mV)',
        data: androidHistory.map((r) => r.batteryVoltageMv),
        borderColor: '#2563eb',
        backgroundColor: 'rgba(37, 99, 235, 0.12)',
        fill: true,
        tension: 0.3,
        pointRadius: 1.5,
      },
      {
        label: 'INA219 External Bus (mV)',
        data: iotHistory.slice(-androidHistory.length).map((r) => Math.round(r.ina219VoltageV * 1000)),
        borderColor: '#10b981',
        borderDash: [4, 4],
        tension: 0.3,
        pointRadius: 1.5,
      },
    ],
  };

  return (
    <div className="space-y-6">
      {/* Top Health Formula & Capacity Breakdown */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="lg:col-span-4">
          <PrecisionGauge
            label="Battery State of Health (SoH)"
            value={batteryHealth.healthPct}
            min={50}
            max={100}
            unit="%"
            statusText={batteryHealth.statusLabel}
            tone={healthTone}
            subLabel={`${batteryHealth.degradationPct.toFixed(2)}% degradation`}
          />
        </div>

        <div className="lg:col-span-8 bg-[#0c1222] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-base font-display font-semibold text-slate-50">
                Capacity Retention &amp; Diagnostic Formula
              </h2>
              <p className="text-xs font-mono text-cyan-300 mt-1">
                Battery Health (%) = (Current Full-Charge Capacity / Original Battery Capacity) × 100
              </p>
            </div>
            <ProvenanceText source={batteryHealth.provenance} />
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-3 border-t border-slate-800/80">
            <div>
              <p className="text-xs text-slate-400">Original Capacity</p>
              <p className="text-xl font-mono font-bold text-slate-100 tabular-nums mt-0.5">
                {batteryHealth.originalCapacityMah} <span className="text-xs text-slate-400">mAh</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Est. Full-Charge Cap.</p>
              <p className="text-xl font-mono font-bold text-cyan-300 tabular-nums mt-0.5">
                {batteryHealth.currentFullChargeCapacityMah} <span className="text-xs text-slate-400">mAh</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Degradation</p>
              <p className="text-xl font-mono font-bold text-amber-300 tabular-nums mt-0.5">
                {batteryHealth.degradationPct.toFixed(2)} <span className="text-xs text-slate-400">%</span>
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-400">Charging Cycles</p>
              <p className="text-xl font-mono font-bold text-slate-100 tabular-nums mt-0.5">
                {batteryHealth.cycleCount ?? 'N/A'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-3 border-t border-slate-800/80 text-xs">
            <div>
              <p className="text-slate-400">Android Internal Cell Temp</p>
              <p className="font-mono font-semibold text-amber-300 mt-0.5 tabular-nums">
                {batteryHealth.internalTempC.toFixed(1)} °C
              </p>
            </div>
            <div>
              <p className="text-slate-400">DS18B20 Surface Temp</p>
              <p className="font-mono font-semibold text-emerald-300 mt-0.5 tabular-nums">
                {batteryHealth.externalSurfaceTempC > -50 ? `${batteryHealth.externalSurfaceTempC.toFixed(1)} °C` : 'FAULT'}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Charging Behaviour</p>
              <p className="font-mono font-semibold text-slate-200 mt-0.5 truncate">
                {batteryHealth.chargingBehaviorLabel}
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Historical Degradation Curve vs. Typical Li-Ion Baseline
            </h3>
            <ProvenanceText source="CALCULATED" />
          </div>
          <div className="h-60">
            <Line data={degradationChartData} options={BASE_LINE_OPTIONS} />
          </div>
        </div>

        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Charging Pattern: External USB Bus vs. Internal Cell Voltage
            </h3>
            <ProvenanceText
              source={latestAndroid?.sourceMode === 'ANDROID_API' ? 'ANDROID_REPORTED' : 'SIMULATED_DEMO'}
              extra={latestIot ? `${latestIot.ina219CurrentMa.toFixed(0)} mA ext` : undefined}
            />
          </div>
          <div className="h-60">
            <Line data={chargingBehaviorChartData} options={BASE_LINE_OPTIONS} />
          </div>
        </div>
      </div>

      {/* Recommendations */}
      <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
        <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
          Battery Health &amp; Thermal Recommendations
        </h3>
        <ul className="space-y-2 text-xs text-slate-300">
          {batteryHealth.recommendations.map((rec) => (
            <li key={rec} className="pb-2 border-b border-slate-800/60 last:border-none last:pb-0">
              • {rec}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
