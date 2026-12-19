import { useEffect, useState } from 'react';
import { Bar, Line } from 'react-chartjs-2';
import type { UsageAnalyticsSummary } from '../types/telemetry';
import { BASE_BAR_OPTIONS, BASE_LINE_OPTIONS } from '../utils/chartSetup';
import { ProvenanceText } from './ProvenanceText';

interface UsageAnalyticsViewProps {
  deviceId: string;
}

export function UsageAnalyticsView({ deviceId }: UsageAnalyticsViewProps) {
  const [range, setRange] = useState<'daily' | 'weekly' | 'monthly'>('daily');
  const [summary, setSummary] = useState<UsageAnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/usage?range=${range}&deviceId=${encodeURIComponent(deviceId)}`)
      .then((r) => r.json())
      .then((json: UsageAnalyticsSummary) => setSummary(json))
      .finally(() => setLoading(false));
  }, [range, deviceId]);

  if (loading && !summary) {
    return (
      <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-8 text-center text-xs font-mono text-slate-400">
        Loading smartphone usage telemetry...
      </div>
    );
  }

  if (!summary) return null;

  const timelineChartData = {
    labels: summary.timeline.map((t) => t.label),
    datasets: [
      {
        label: 'Consumption (mAh)',
        data: summary.timeline.map((t) => t.consumptionMah),
        borderColor: '#06b6d4',
        backgroundColor: 'rgba(6, 182, 212, 0.16)',
        fill: true,
        tension: 0.3,
      },
      {
        label: 'Screen-On Time (min)',
        data: summary.timeline.map((t) => t.screenOnMin),
        borderColor: '#2563eb',
        borderDash: [4, 4],
        tension: 0.3,
      },
    ],
  };

  const appBarData = {
    labels: summary.topApps.map((a) => a.appName),
    datasets: [
      {
        label: `Foreground Duration (${range}) [min]`,
        data: summary.topApps.map((a) => a.minutes),
        backgroundColor: 'rgba(6, 182, 212, 0.72)',
        borderColor: '#06b6d4',
        borderWidth: 1,
        borderRadius: 4,
      },
    ],
  };

  return (
    <div className="space-y-6">
      {/* Segmented Range Filter Header */}
      <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-base font-display font-semibold text-slate-50">
            Smartphone Usage &amp; Discharge Behaviour
          </h2>
          <p className="text-xs text-slate-400 mt-0.5">
            Aggregated foreground app duration via Android `UsageStatsManager` (no private app content collected)
          </p>
        </div>

        <div className="flex items-center gap-1 p-1 bg-[#060913] border border-slate-800 rounded-lg">
          {(['daily', 'weekly', 'monthly'] as const).map((r) => (
            <button
              key={r}
              onClick={() => setRange(r)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md capitalize transition-colors whitespace-nowrap shrink-0 ${
                range === r ? 'bg-cyan-600 text-white' : 'text-slate-400 hover:text-slate-100'
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Key Usage KPI Row */}
      <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-4">
          <p className="text-xs text-slate-400">Daily Screen-On Time</p>
          <p className="text-2xl font-mono font-bold text-slate-50 tabular-nums mt-1">
            {(summary.avgScreenOnMinutes / 60).toFixed(1)} <span className="text-xs text-slate-400">hrs</span>
          </p>
        </div>
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-4">
          <p className="text-xs text-slate-400">Avg Daily Active Use</p>
          <p className="text-2xl font-mono font-bold text-slate-50 tabular-nums mt-1">
            {summary.avgTotalUsageHours} <span className="text-xs text-slate-400">hrs</span>
          </p>
        </div>
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-4">
          <p className="text-xs text-slate-400">Charging Frequency</p>
          <p className="text-2xl font-mono font-bold text-cyan-300 tabular-nums mt-1">
            {summary.avgChargingFrequency} <span className="text-xs text-slate-400">/{range === 'daily' ? 'day' : range === 'weekly' ? 'wk' : 'mo'}</span>
          </p>
        </div>
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-4">
          <p className="text-xs text-slate-400">Avg Charge Duration</p>
          <p className="text-2xl font-mono font-bold text-slate-50 tabular-nums mt-1">
            {summary.avgChargingDurationMin} <span className="text-xs text-slate-400">min</span>
          </p>
        </div>
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-4">
          <p className="text-xs text-slate-400">Screen-On Drain</p>
          <p className="text-2xl font-mono font-bold text-amber-300 tabular-nums mt-1">
            {summary.screenOnDrainPctHr} <span className="text-xs text-slate-400">%/hr</span>
          </p>
        </div>
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-4">
          <p className="text-xs text-slate-400">Screen-Off Standby</p>
          <p className="text-2xl font-mono font-bold text-emerald-300 tabular-nums mt-1">
            {summary.screenOffDrainPctHr} <span className="text-xs text-slate-400">%/hr</span>
          </p>
        </div>
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Energy Consumption &amp; Screen-On Pattern ({range})
            </h3>
            <ProvenanceText source="ANDROID_REPORTED" extra="UsageStatsManager" />
          </div>
          <div className="h-64">
            <Line data={timelineChartData} options={BASE_LINE_OPTIONS} />
          </div>
        </div>

        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Application Foreground Usage Breakdown
            </h3>
            <ProvenanceText source="ANDROID_REPORTED" />
          </div>
          <div className="h-64">
            <Bar data={appBarData} options={BASE_BAR_OPTIONS} />
          </div>
        </div>
      </div>

      {/* App Usage Table */}
      <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
        <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
          Top Applications by Foreground Time &amp; Estimated Battery Share
        </h3>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-800 text-slate-400 font-mono">
                <th className="py-2.5 pr-4">Application</th>
                <th className="py-2.5 pr-4">Package</th>
                <th className="py-2.5 pr-4">Category</th>
                <th className="py-2.5 pr-4 text-right">Foreground Time</th>
                <th className="py-2.5 text-right">Est. Battery Share</th>
              </tr>
            </thead>
            <tbody>
              {summary.topApps.map((app) => (
                <tr key={app.packageName} className="border-b border-slate-800/50 hover:bg-slate-800/25">
                  <td className="py-2.5 pr-4 font-medium text-slate-100">{app.appName}</td>
                  <td className="py-2.5 pr-4 font-mono text-slate-400">{app.packageName}</td>
                  <td className="py-2.5 pr-4 text-slate-300">{app.category}</td>
                  <td className="py-2.5 pr-4 text-right font-mono tabular-nums text-slate-200">{app.minutes} min</td>
                  <td className="py-2.5 text-right font-mono tabular-nums text-cyan-300">
                    {app.estimatedBatteryPct.toFixed(1)}%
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
