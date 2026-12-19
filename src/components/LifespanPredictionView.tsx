import { useEffect, useState } from 'react';
import { Line } from 'react-chartjs-2';
import { Check, Code2, Copy } from 'lucide-react';
import type { DashboardPayload } from '../types/telemetry';
import { BASE_LINE_OPTIONS } from '../utils/chartSetup';
import { ProvenanceText } from './ProvenanceText';

interface LifespanPredictionViewProps {
  data: DashboardPayload;
}

interface CompanionFile {
  path: string;
  content: string;
}

export function LifespanPredictionView({ data }: LifespanPredictionViewProps) {
  const { lifespanPrediction } = data;
  const { overallDeviceAssessment } = lifespanPrediction;
  const [companionFiles, setCompanionFiles] = useState<CompanionFile[]>([]);
  const [selectedFilePath, setSelectedFilePath] = useState<string>('backend/app.py');
  const [copiedCode, setCopiedCode] = useState(false);

  useEffect(() => {
    fetch('/api/companion-files')
      .then((r) => r.json())
      .then((json) => {
        if (Array.isArray(json.files)) {
          setCompanionFiles(json.files);
        }
      })
      .catch(() => {});
  }, []);

  const forecastChartData = {
    labels: lifespanPrediction.forecastSeries.map((f) => f.label),
    datasets: [
      {
        label: 'Gradient-Boosted Degradation Forecast (%)',
        data: lifespanPrediction.forecastSeries.map((f) => f.gradientBoostedPct),
        borderColor: '#06b6d4',
        backgroundColor: 'rgba(6, 182, 212, 0.14)',
        fill: true,
        tension: 0.3,
        pointRadius: 3,
      },
      {
        label: 'Linear Regression Baseline (%)',
        data: lifespanPrediction.forecastSeries.map((f) => f.linearPct),
        borderColor: '#6366f1',
        borderDash: [5, 5],
        tension: 0.25,
        pointRadius: 2,
      },
      {
        label: '80% Replacement Threshold',
        data: lifespanPrediction.forecastSeries.map(() => lifespanPrediction.replacementThresholdPct),
        borderColor: '#ef4444',
        borderDash: [3, 3],
        pointRadius: 0,
      },
    ],
  };

  const activeFile = companionFiles.find((f) => f.path === selectedFilePath) || companionFiles[0];

  const handleCopyCode = () => {
    if (!activeFile) return;
    navigator.clipboard.writeText(activeFile.content);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  return (
    <div className="space-y-6">
      {/* 3 / 6 / 12 Month Battery Health Forecast Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <p className="text-xs text-slate-400">Predicted Health (+3 Months)</p>
          <p className="text-3xl font-mono font-bold text-emerald-300 tabular-nums mt-1">
            {lifespanPrediction.health3MonthsPct.toFixed(1)}%
          </p>
        </div>
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <p className="text-xs text-slate-400">Predicted Health (+6 Months)</p>
          <p className="text-3xl font-mono font-bold text-cyan-300 tabular-nums mt-1">
            {lifespanPrediction.health6MonthsPct.toFixed(1)}%
          </p>
        </div>
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <p className="text-xs text-slate-400">Predicted Health (+12 Months)</p>
          <p className="text-3xl font-mono font-bold text-amber-300 tabular-nums mt-1">
            {lifespanPrediction.health12MonthsPct.toFixed(1)}%
          </p>
        </div>
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <p className="text-xs text-slate-400">Time to 80% Replacement Threshold</p>
          <p className="text-3xl font-mono font-bold text-slate-50 tabular-nums mt-1">
            {lifespanPrediction.remainingBatteryUsefulLifeMonths} <span className="text-sm text-slate-400">months</span>
          </p>
        </div>
      </div>

      {/* Interactive Degradation Forecast Graph */}
      <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
        <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
          <div>
            <h2 className="text-base font-display font-semibold text-slate-100">
              Long-Term Battery Degradation Forecast (24-Month Horizon)
            </h2>
            <p className="text-xs text-slate-400">
              Models cumulative cycle cadence, thermal stress history, and usage intensity against the 80% service threshold
            </p>
          </div>
          <ProvenanceText source="ML_PREDICTION" extra={lifespanPrediction.calibrationLabel} />
        </div>
        <div className="h-64">
          <Line data={forecastChartData} options={BASE_LINE_OPTIONS} />
        </div>
      </div>

      {/* Separate Whole-Device Useful Life Assessment */}
      <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h3 className="text-base font-display font-semibold text-slate-50">
              Overall Smartphone Useful-Life Assessment (Multi-Factor)
            </h3>
            <p className="text-xs text-slate-400 mt-1 max-w-3xl">
              Battery wear alone does not determine smartphone lifespan. A degraded cell can be serviced while storage, SoC performance, and software updates continue supporting the device.
            </p>
          </div>
          <div className="text-right">
            <p className="text-xs text-slate-400">Composite Device Condition</p>
            <p className="text-2xl font-display font-bold text-cyan-300 mt-0.5">
              {overallDeviceAssessment.overallCondition} · ~{overallDeviceAssessment.estimatedRemainingDeviceYears} yrs
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 pt-3 border-t border-slate-800/80">
          <div className="border border-slate-800 rounded-lg p-3.5 bg-[#080d1a]">
            <p className="text-xs text-slate-400">Battery Cell Factor</p>
            <p className="text-xl font-mono font-bold text-slate-100 tabular-nums mt-1">
              {overallDeviceAssessment.batteryFactorScore}/100
            </p>
          </div>
          <div className="border border-slate-800 rounded-lg p-3.5 bg-[#080d1a]">
            <p className="text-xs text-slate-400">Flash Storage Headroom</p>
            <p className="text-xl font-mono font-bold text-slate-100 tabular-nums mt-1">
              {overallDeviceAssessment.storageHealthScore}/100
            </p>
          </div>
          <div className="border border-slate-800 rounded-lg p-3.5 bg-[#080d1a]">
            <p className="text-xs text-slate-400">SoC Performance</p>
            <p className="text-xl font-mono font-bold text-slate-100 tabular-nums mt-1">
              {overallDeviceAssessment.performanceScore}/100
            </p>
          </div>
          <div className="border border-slate-800 rounded-lg p-3.5 bg-[#080d1a]">
            <p className="text-xs text-slate-400">OS Security Lifecycle</p>
            <p className="text-xl font-mono font-bold text-slate-100 tabular-nums mt-1">
              {overallDeviceAssessment.softwareSupportScore}/100
            </p>
          </div>
        </div>

        <p className="text-xs text-slate-300 leading-relaxed">{overallDeviceAssessment.summaryNote}</p>
      </div>

      {/* Companion Engineering Code & Dataset Explorer */}
      <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Code2 className="w-5 h-5 text-cyan-400 shrink-0" />
            <div>
              <h3 className="text-sm font-display font-semibold text-slate-100">
                Engineering Codebase: Flask, Scikit-Learn, ESP32 C++, Android Java &amp; Dataset
              </h3>
              <p className="text-xs text-slate-400">
                Inspect or copy any companion hardware, Python ML, or Android Studio source module directly
              </p>
            </div>
          </div>
          <button
            onClick={handleCopyCode}
            disabled={!activeFile}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            {copiedCode ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copiedCode ? 'Copied File' : 'Copy Source'}
          </button>
        </div>

        <div className="flex flex-wrap gap-1.5 border-b border-slate-800 pb-3">
          {companionFiles.map((file) => (
            <button
              key={file.path}
              onClick={() => setSelectedFilePath(file.path)}
              className={`px-3 py-1.5 text-[11px] font-mono rounded-md transition-colors whitespace-nowrap shrink-0 ${
                selectedFilePath === file.path
                  ? 'bg-cyan-600 text-white'
                  : 'bg-[#060913] text-slate-400 hover:text-slate-100 border border-slate-800'
              }`}
            >
              {file.path}
            </button>
          ))}
        </div>

        {activeFile && (
          <pre className="bg-[#060913] border border-slate-800 rounded-lg p-4 text-[11px] font-mono text-slate-300 overflow-x-auto max-h-80 leading-relaxed">
            {activeFile.content}
          </pre>
        )}
      </div>
    </div>
  );
}
