import { useEffect, useState } from 'react';
import { Check, Copy, RefreshCw, Smartphone } from 'lucide-react';
import type { DashboardPayload } from '../types/telemetry';
import { ProvenanceText } from './ProvenanceText';

interface AndroidIntegrationViewProps {
  data: DashboardPayload;
  onSyncDemo: () => Promise<void>;
}

export function AndroidIntegrationView({ data, onSyncDemo }: AndroidIntegrationViewProps) {
  const { activeDevice, latestAndroid, systemState } = data;
  const [pairing, setPairing] = useState<{ iotEndpoint: string; androidEndpoint: string; deviceKeyPreview: string; keySource: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [syncing, setSyncing] = useState(false);

  useEffect(() => {
    fetch('/api/pairing-info')
      .then((r) => r.json())
      .then((json) => setPairing(json))
      .catch(() => {});
  }, []);

  const handleSync = async () => {
    setSyncing(true);
    try {
      await onSyncDemo();
    } finally {
      setSyncing(false);
    }
  };

  const handleCopyCurl = () => {
    if (!pairing) return;
    const cmd = `curl -X POST "${window.location.origin}${pairing.androidEndpoint}" \\\n  -H "Content-Type: application/json" \\\n  -H "X-Device-Key: ${pairing.deviceKeyPreview}" \\\n  -d '{"deviceId":"${activeDevice.id}","androidVersion":"Android 14 (API 34)","batteryPct":78.5,"batteryVoltageMv":4115,"internalTempC":32.4,"chargingStatus":"DISCHARGING","screenOnTimeMin":215,"dailyConsumptionMah":2190}'`;
    navigator.clipboard.writeText(cmd);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const isAndroidLive = latestAndroid?.sourceMode === 'ANDROID_API';

  return (
    <div className="space-y-6">
      {/* Top Android Device Connection Summary */}
      <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-4">
          <div className="w-11 h-11 rounded-lg bg-blue-500/10 border border-blue-500/30 flex items-center justify-center shrink-0">
            <Smartphone className="w-5 h-5 text-blue-400" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-base font-display font-semibold text-slate-50">
                {activeDevice.brand} {activeDevice.model}
              </h2>
              <span className={`text-xs font-mono ${systemState.androidConnected ? 'text-emerald-400' : 'text-amber-400'}`}>
                {systemState.androidConnected ? '● Connected via Wi-Fi REST API' : '▲ Awaiting Sync'}
              </span>
            </div>
            <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400 mt-1 font-mono">
              <span>OS: {latestAndroid?.androidVersion || 'Android 13+'}</span>
              <span aria-hidden="true">·</span>
              <span>
                Last Packet:{' '}
                {latestAndroid ? new Date(latestAndroid.recordedAt).toLocaleString() : 'Never'}
              </span>
              <span aria-hidden="true">·</span>
              <ProvenanceText source={isAndroidLive ? 'ANDROID_REPORTED' : 'SIMULATED_DEMO'} />
            </div>
          </div>
        </div>

        <button
          onClick={handleSync}
          disabled={syncing}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-blue-600 hover:bg-blue-500 text-white transition-colors whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
          Simulate Android App Sync
        </button>
      </div>

      {/* Live Reported Parameters */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-4">
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-4">
          <p className="text-xs text-slate-400">Battery Level</p>
          <p className="text-2xl font-mono font-bold text-slate-50 tabular-nums mt-1">
            {latestAndroid ? `${latestAndroid.batteryPct.toFixed(1)}%` : '--'}
          </p>
        </div>
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-4">
          <p className="text-xs text-slate-400">Cell Voltage</p>
          <p className="text-2xl font-mono font-bold text-slate-50 tabular-nums mt-1">
            {latestAndroid ? `${latestAndroid.batteryVoltageMv} mV` : '--'}
          </p>
        </div>
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-4">
          <p className="text-xs text-slate-400">Internal Temp</p>
          <p className="text-2xl font-mono font-bold text-amber-300 tabular-nums mt-1">
            {latestAndroid ? `${latestAndroid.internalTempC.toFixed(1)} °C` : '--'}
          </p>
        </div>
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-4">
          <p className="text-xs text-slate-400">Charge Counter</p>
          <p className="text-2xl font-mono font-bold text-cyan-300 tabular-nums mt-1">
            {latestAndroid?.chargeCounterUah
              ? `${(latestAndroid.chargeCounterUah / 1000).toFixed(0)} mAh`
              : 'Unsupported'}
          </p>
        </div>
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-4">
          <p className="text-xs text-slate-400">OEM Cycle Count</p>
          <p className="text-2xl font-mono font-bold text-slate-50 tabular-nums mt-1">
            {latestAndroid?.cycleCountReported !== null && latestAndroid?.cycleCountReported !== undefined
              ? latestAndroid.cycleCountReported
              : 'Not Exposed'}
          </p>
        </div>
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-4">
          <p className="text-xs text-slate-400">Screen-On Time</p>
          <p className="text-2xl font-mono font-bold text-slate-50 tabular-nums mt-1">
            {latestAndroid ? `${latestAndroid.screenOnTimeMin} min` : '--'}
          </p>
        </div>
      </div>

      {/* Supported vs Missing / Unsupported Android API Parameters */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <h3 className="text-sm font-display font-semibold text-emerald-400 mb-3">
            ● Available Android API Parameters
          </h3>
          <ul className="space-y-2.5 text-xs">
            {(latestAndroid?.supportedParams || []).map((param) => (
              <li key={param} className="flex items-start justify-between gap-2 pb-2 border-b border-slate-800/60">
                <span className="font-mono text-slate-200">{param}</span>
                <span className="text-emerald-400 font-mono shrink-0">Active</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <h3 className="text-sm font-display font-semibold text-amber-400 mb-3">
            ▲ Missing or OEM-Restricted Parameters
          </h3>
          <p className="text-xs text-slate-400 mb-3">
            SmartPhoneX never fabricates unavailable hardware counters. Android HAL restrictions vary by chipset and API level:
          </p>
          <ul className="space-y-2.5 text-xs">
            {(latestAndroid?.unsupportedParams || []).map((param) => (
              <li key={param} className="flex items-start justify-between gap-2 pb-2 border-b border-slate-800/60">
                <span className="font-mono text-slate-300">{param}</span>
                <span className="text-amber-400 font-mono shrink-0">Fallback Used</span>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {/* Java Android Studio Integration & Pairing Endpoint */}
      <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Java Android Studio Client Pairing &amp; Permissions
            </h3>
            <p className="text-xs text-slate-400 mt-0.5">
              Connect the companion Java service (`SmartPhoneXTelemetryService.java`) to stream live device telemetry
            </p>
          </div>
          <button
            onClick={handleCopyCurl}
            className="inline-flex items-center gap-2 px-3.5 py-1.5 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
            {copied ? 'Copied Test cURL' : 'Copy Test POST Request'}
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="border border-slate-800 rounded-lg p-3.5 bg-[#060913]">
            <p className="text-slate-400 mb-1">REST Ingestion Endpoint</p>
            <p className="font-mono text-cyan-300 break-all">POST /api/android/readings</p>
          </div>
          <div className="border border-slate-800 rounded-lg p-3.5 bg-[#060913]">
            <p className="text-slate-400 mb-1">Auth Header (`X-Device-Key`)</p>
            <p className="font-mono text-slate-200 break-all">{pairing?.deviceKeyPreview || 'Loading...'}</p>
          </div>
          <div className="border border-slate-800 rounded-lg p-3.5 bg-[#060913]">
            <p className="text-slate-400 mb-1">Privacy &amp; Permission Scope</p>
            <p className="text-slate-300">
              Only `PACKAGE_USAGE_STATS` foreground durations are read—zero private app content or messages.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
