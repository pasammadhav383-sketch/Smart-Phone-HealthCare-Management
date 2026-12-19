import { Line } from 'react-chartjs-2';
import type { DashboardPayload } from '../types/telemetry';
import { BASE_LINE_OPTIONS } from '../utils/chartSetup';
import { ProvenanceText } from './ProvenanceText';

interface RuntimePredictionViewProps {
  data: DashboardPayload;
}

export function RuntimePredictionView({ data }: RuntimePredictionViewProps) {
  const { runtimePrediction, latestAndroid } = data;

  const projectionChartData = {
    labels: runtimePrediction.hourlyProjection.map((p) => p.label),
    datasets: [
      {
        label: 'Upper Confidence Bound (%)',
        data: runtimePrediction.hourlyProjection.map((p) => p.highPct),
        borderColor: 'rgba(6, 182, 212, 0.35)',
        borderDash: [4, 4],
        pointRadius: 0,
        fill: false,
      },
      {
        label: 'Predicted Battery SoC (%)',
        data: runtimePrediction.hourlyProjection.map((p) => p.predictedPct),
        borderColor: '#06b6d4',
        backgroundColor: 'rgba(6, 182, 212, 0.14)',
        fill: true,
        tension: 0.2,
        pointRadius: 3,
      },
      {
        label: 'Lower Confidence Bound (%)',
        data: runtimePrediction.hourlyProjection.map((p) => p.lowPct),
        borderColor: 'rgba(245, 158, 11, 0.45)',
        borderDash: [4, 4],
        pointRadius: 0,
        fill: false,
      },
    ],
  };

  return (
    <div className="space-y-6">
      {/* Calibration Disclosure Strip */}
      <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <p className="text-xs font-mono text-amber-300">
            Calibration Status: {runtimePrediction.calibrationLabel}
          </p>
          <p className="text-xs text-slate-400 mt-0.5">
            Evaluation metrics below are computed directly on the stored SQLite telemetry window; no fabricated accuracies are displayed.
          </p>
        </div>
        <ProvenanceText source="ML_PREDICTION" extra="OLS + Residual Ensemble" />
      </div>

      {/* Primary Prediction KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <p className="text-xs text-slate-400">Estimated Remaining Runtime</p>
          <p className="text-3xl font-mono font-bold text-cyan-300 tabular-nums mt-1">
            {runtimePrediction.estimatedRemainingFormatted}
          </p>
          <p className="text-xs font-mono text-slate-400 mt-1.5">
            From current {latestAndroid ? latestAndroid.batteryPct.toFixed(1) : '--'}% SoC
          </p>
        </div>

        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <p className="text-xs text-slate-400">Expected Depletion Time</p>
          <p className="text-3xl font-mono font-bold text-slate-50 tabular-nums mt-1">
            {new Date(runtimePrediction.expectedDepletionIso).toLocaleTimeString([], {
              hour: '2-digit',
              minute: '2-digit',
            })}
          </p>
          <p className="text-xs font-mono text-slate-400 mt-1.5">Local projected 0% crossing</p>
        </div>

        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <p className="text-xs text-slate-400">Predicted Consumption Rate</p>
          <p className="text-3xl font-mono font-bold text-amber-300 tabular-nums mt-1">
            {runtimePrediction.predictedHourlyDrainPct}
            <span className="text-sm text-slate-400 ml-1">%/hr</span>
          </p>
          <p className="text-xs font-mono text-slate-400 mt-1.5">Blended active + standby rate</p>
        </div>

        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <p className="text-xs text-slate-400">95% Confidence Interval</p>
          <p className="text-3xl font-mono font-bold text-emerald-300 tabular-nums mt-1">
            ±{runtimePrediction.uncertaintyRangeMin}
            <span className="text-sm text-slate-400 ml-1">min</span>
          </p>
          <p className="text-xs font-mono text-slate-400 mt-1.5 tabular-nums">
            Range: {Math.floor(runtimePrediction.confidenceLowMin / 60)}h {runtimePrediction.confidenceLowMin % 60}m –{' '}
            {Math.floor(runtimePrediction.confidenceHighMin / 60)}h {runtimePrediction.confidenceHighMin % 60}m
          </p>
        </div>
      </div>

      {/* Discharge Forecast Curve */}
      <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Projected Battery Discharge Curve with Uncertainty Envelope
            </h3>
            <p className="text-xs text-slate-400">
              Combines screen-on load, standby drain, and thermal multiplier into hourly state-of-charge projections
            </p>
          </div>
          <ProvenanceText source="ML_PREDICTION" />
        </div>
        <div className="h-64">
          <Line data={projectionChartData} options={BASE_LINE_OPTIONS} />
        </div>
      </div>

      {/* Honest Model Comparison Matrix */}
      <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
        <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
          Regression Model Comparison (Evaluated on Stored Telemetry Samples)
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-mono">
                <th className="py-2.5 pr-4">Model Architecture</th>
                <th className="py-2.5 pr-4 text-right">Samples (n)</th>
                <th className="py-2.5 pr-4 text-right">MAE</th>
                <th className="py-2.5 pr-4 text-right">RMSE</th>
                <th className="py-2.5 pr-4 text-right">R² Score</th>
                <th className="py-2.5 text-right">Calibration Mode</th>
              </tr>
            </thead>
            <tbody>
              {runtimePrediction.modelComparison.map((m) => (
                <tr key={m.modelName} className="border-b border-slate-800/50 hover:bg-slate-800/25">
                  <td className="py-2.5 pr-4 font-medium text-slate-100">{m.modelName}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-300">{m.sampleCount}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-200">
                    {m.mae} {m.metricUnit}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-200">
                    {m.rmse} {m.metricUnit}
                  </td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-cyan-300">{m.r2OrAccuracy}</td>
                  <td className="py-2.5 text-right font-mono text-amber-300">
                    {m.isBaselineDemo ? 'Sample Baseline' : 'Empirical Fit'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
