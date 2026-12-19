import { useCallback, useEffect, useState } from 'react';
import {
  Activity,
  BarChart3,
  BatteryCharging,
  ClipboardCheck,
  Clock,
  Cpu,
  Download,
  Menu,
  Smartphone,
  TrendingDown,
  X,
} from 'lucide-react';
import { AndroidIntegrationView } from './components/AndroidIntegrationView';
import { BatteryHealthView } from './components/BatteryHealthView';
import { DeviceInspectionView } from './components/DeviceInspectionView';
import { IotHardwareView } from './components/IotHardwareView';
import { LifespanPredictionView } from './components/LifespanPredictionView';
import { OverviewView } from './components/OverviewView';
import { RuntimePredictionView } from './components/RuntimePredictionView';
import { UsageAnalyticsView } from './components/UsageAnalyticsView';
import type { DashboardPayload, UsageAnalyticsSummary } from './types/telemetry';
import { generateDiagnosticPdfReport } from './utils/pdfReport';

type NavTab =
  | 'overview'
  | 'iot-hardware'
  | 'android'
  | 'inspection'
  | 'battery-health'
  | 'usage'
  | 'runtime'
  | 'lifespan';

const NAV_ITEMS: Array<{ id: NavTab; label: string; icon: typeof Activity }> = [
  { id: 'overview', label: 'Overview', icon: Activity },
  { id: 'iot-hardware', label: 'IoT Hardware', icon: Cpu },
  { id: 'android', label: 'Android Link', icon: Smartphone },
  { id: 'inspection', label: 'Device Inspection', icon: ClipboardCheck },
  { id: 'battery-health', label: 'Battery Health', icon: BatteryCharging },
  { id: 'usage', label: 'Usage Analytics', icon: BarChart3 },
  { id: 'runtime', label: 'Runtime AI', icon: Clock },
  { id: 'lifespan', label: 'Lifespan & Code', icon: TrendingDown },
];

export default function App() {
  const [activeTab, setActiveTab] = useState<NavTab>('overview');
  const [data, setData] = useState<DashboardPayload | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [streamConnected, setStreamConnected] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);

  const fetchDashboard = useCallback(async () => {
    try {
      const res = await fetch('/api/dashboard');
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      const json: DashboardPayload = await res.json();
      setData(json);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load telemetry');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();

    const eventSource = new EventSource('/api/stream');
    eventSource.addEventListener('telemetry', (evt) => {
      try {
        const parsed: DashboardPayload = JSON.parse((evt as MessageEvent).data);
        setData(parsed);
        setStreamConnected(true);
        setLoading(false);
      } catch {
        // Ignore malformed SSE packet
      }
    });
    eventSource.onerror = () => {
      setStreamConnected(false);
    };

    return () => {
      eventSource.close();
    };
  }, [fetchDashboard]);

  const handleControl = async (action: string, extra?: Record<string, unknown>) => {
    const res = await fetch('/api/iot/control', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action, ...extra }),
    });
    if (res.ok) {
      const json = await res.json();
      if (json.dashboard) setData(json.dashboard);
    }
  };

  const handleRegisterDevice = async (payload: Record<string, unknown>) => {
    const res = await fetch('/api/devices', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const json = await res.json();
    if (!res.ok) {
      throw new Error(json.error || 'Failed to register device');
    }
    if (json.dashboard) setData(json.dashboard);
  };

  const handleSelectDevice = async (deviceId: string) => {
    const res = await fetch(`/api/devices/${encodeURIComponent(deviceId)}/select`, {
      method: 'PUT',
    });
    if (res.ok) {
      const json = await res.json();
      if (json.dashboard) setData(json.dashboard);
    }
  };

  const handleDownloadPdf = async () => {
    if (!data) return;
    setExportingPdf(true);
    try {
      const usageRes = await fetch(`/api/usage?range=daily&deviceId=${encodeURIComponent(data.activeDevice.id)}`);
      const usageJson: UsageAnalyticsSummary | null = usageRes.ok ? await usageRes.json() : null;
      generateDiagnosticPdfReport(data, usageJson);
    } finally {
      setExportingPdf(false);
    }
  };

  const activeNavMeta = NAV_ITEMS.find((i) => i.id === activeTab) || NAV_ITEMS[0];

  return (
    <div className="min-h-screen bg-[#060913] text-slate-100 flex">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex w-64 shrink-0 flex-col justify-between bg-[#090e1c] border-r border-slate-800/90 sticky top-0 h-screen">
        <div>
          <div className="px-5 py-5 border-b border-slate-800/80">
            <p className="text-lg font-display font-bold tracking-tight text-slate-50">SmartPhoneX</p>
            <p className="text-[11px] text-slate-400 mt-1 leading-snug">
              Intelligent Smartphone Health Monitoring and Predictive Analytics
            </p>
          </div>

          <nav className="p-3 space-y-1" aria-label="Primary sections">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const isActive = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400 ${
                    isActive
                      ? 'bg-cyan-500/12 text-cyan-300 border border-cyan-500/30'
                      : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40 border border-transparent'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Bottom Hardware Stream Status Summary */}
        <div className="p-4 border-t border-slate-800/80 text-xs space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-slate-400">Telemetry Stream</span>
            <span className={`font-mono ${streamConnected ? 'text-emerald-400' : 'text-amber-400'}`}>
              {streamConnected ? '● Live' : '▲ Polling'}
            </span>
          </div>
          {data && (
            <div className="flex items-center justify-between">
              <span className="text-slate-400">Data Mode</span>
              <span className={`font-mono ${data.systemState.simulationMode ? 'text-amber-300' : 'text-cyan-300'}`}>
                {data.systemState.simulationMode ? 'Simulated IoT' : 'Hardware Live'}
              </span>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-black/70" onClick={() => setMobileMenuOpen(false)} />
          <aside className="relative z-10 w-64 bg-[#090e1c] border-r border-slate-800 flex flex-col justify-between h-full">
            <div>
              <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between">
                <span className="text-base font-display font-bold text-slate-50">SmartPhoneX</span>
                <button
                  onClick={() => setMobileMenuOpen(false)}
                  className="p-1.5 text-slate-400 hover:text-slate-100"
                  aria-label="Close navigation menu"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="p-3 space-y-1">
                {NAV_ITEMS.map((item) => {
                  const Icon = item.icon;
                  const isActive = activeTab === item.id;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 text-xs font-medium rounded-lg transition-colors whitespace-nowrap ${
                        isActive
                          ? 'bg-cyan-500/12 text-cyan-300 border border-cyan-500/30'
                          : 'text-slate-400 hover:text-slate-100 hover:bg-slate-800/40'
                      }`}
                    >
                      <Icon className="w-4 h-4 shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Top Bar Contract: Breadcrumb on left, 1 primary action on right */}
        <header className="sticky top-0 z-30 bg-[#060913]/95 backdrop-blur-sm border-b border-slate-800/90 px-4 sm:px-6 py-3.5 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileMenuOpen(true)}
              className="lg:hidden p-2 rounded-lg border border-slate-800 text-slate-300 hover:text-white"
              aria-label="Open navigation menu"
            >
              <Menu className="w-4 h-4" />
            </button>
            <div className="flex items-center gap-2 text-sm min-w-0">
              <span className="font-display font-semibold text-slate-300 hidden sm:inline whitespace-nowrap">
                SmartPhoneX
              </span>
              <span className="text-slate-600 hidden sm:inline">/</span>
              <h1 className="font-display font-semibold text-slate-50 truncate">{activeNavMeta.label}</h1>
              {data && (
                <>
                  <span className="text-slate-600 hidden md:inline">·</span>
                  <span className="text-xs font-mono text-slate-400 hidden md:inline truncate">
                    {data.activeDevice.brand} {data.activeDevice.model}
                  </span>
                </>
              )}
            </div>
          </div>

          <button
            onClick={handleDownloadPdf}
            disabled={!data || exportingPdf}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white transition-colors whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan-400"
          >
            <Download className="w-3.5 h-3.5" />
            <span>{exportingPdf ? 'Generating PDF...' : 'Download PDF Report'}</span>
          </button>
        </header>

        <main className="flex-1 p-4 sm:p-6 max-w-[1440px] w-full mx-auto">
          {loading && !data ? (
            <div className="bg-[#0c1222] border border-slate-800 rounded-xl p-10 text-center text-sm font-mono text-slate-400">
              Initializing SmartPhoneX IoT &amp; SQLite telemetry engine...
            </div>
          ) : error && !data ? (
            <div className="bg-rose-950/40 border border-rose-500/40 rounded-xl p-6 text-sm text-rose-200 flex items-center justify-between gap-4">
              <span>Telemetry connection error: {error}</span>
              <button
                onClick={fetchDashboard}
                className="px-4 py-2 text-xs font-medium bg-rose-500/20 rounded-lg border border-rose-500/40"
              >
                Retry
              </button>
            </div>
          ) : data ? (
            <>
              {activeTab === 'overview' && (
                <OverviewView data={data} onNavigate={(tab) => setActiveTab(tab as NavTab)} />
              )}
              {activeTab === 'iot-hardware' && (
                <IotHardwareView data={data} onControl={handleControl} />
              )}
              {activeTab === 'android' && (
                <AndroidIntegrationView
                  data={data}
                  onSyncDemo={() => handleControl('android_sync_demo')}
                />
              )}
              {activeTab === 'inspection' && (
                <DeviceInspectionView
                  data={data}
                  onRegisterDevice={handleRegisterDevice}
                  onSelectDevice={handleSelectDevice}
                />
              )}
              {activeTab === 'battery-health' && <BatteryHealthView data={data} />}
              {activeTab === 'usage' && <UsageAnalyticsView deviceId={data.activeDevice.id} />}
              {activeTab === 'runtime' && <RuntimePredictionView data={data} />}
              {activeTab === 'lifespan' && <LifespanPredictionView data={data} />}
            </>
          ) : null}
        </main>
      </div>
    </div>
  );
}
