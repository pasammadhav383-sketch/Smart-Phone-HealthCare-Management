import { useState } from 'react';
import { Line } from 'react-chartjs-2';
import { Activity, AlertTriangle, Cpu, RefreshCw, Square, Thermometer, Zap } from 'lucide-react';
import type { DashboardPayload } from '../types/telemetry';
import { BASE_LINE_OPTIONS } from '../utils/chartSetup';
import { ProvenanceText } from './ProvenanceText';

interface IotHardwareViewProps {
  data: DashboardPayload;
  onControl: (action: string, extra?: Record<string, unknown>) => Promise<void>;
}

const ARCHITECTURE_NODES = [
  {
    id: 'ina219',
    title: 'INA219 Current & Voltage Sensor',
    role: 'I2C Bus (0x40) · GPIO 21/22',
    detail:
      'Measures external USB-C VBUS charging voltage (V), current (mA), and power (mW) in series on a fuse-protected external path. Never connected directly to internal battery leads.',
  },
  {
    id: 'ds18b20',
    title: 'DS18B20 Surface Temperature Probe',
    role: '1-Wire Bus · GPIO 4 + 4.7 kΩ Pull-Up',
    detail:
      'Placed externally on the rear chassis near the battery zone with non-conductive thermal tape. Distinguishes external surface heat from Android internal cell temperature.',
  },
  {
    id: 'esp32',
    title: 'ESP32 DevKit V1 Controller',
    role: 'Wi-Fi STA · HTTP REST / MQTT Client',
    detail:
      'Samples INA219 and DS18B20 at 2.5s intervals, validates sensor bounds (-127°C fault check), and transmits JSON telemetry over Wi-Fi to the backend.',
  },
  {
    id: 'android',
    title: 'Android Java Telemetry Client',
    role: 'BatteryManager & UsageStatsManager',
    detail:
      'Collects internal battery %, voltage, temperature, charge counter, cycle count (where supported), and app screen-on statistics via Wi-Fi REST API.',
  },
  {
    id: 'backend',
    title: 'Backend + SQLite + ML Engine',
    role: 'REST Ingestion · SSE Live Stream · Scikit-Learn',
    detail:
      'Fuses ESP32 physical sensor readings with Android OS diagnostics into SQLite, executes regression/classification models, and updates the React dashboard.',
  },
];

export function IotHardwareView({ data, onControl }: IotHardwareViewProps) {
  const { latestIot, iotHistory, systemState } = data;
  const [selectedNode, setSelectedNode] = useState<string>('esp32');
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [imgFailed, setImgFailed] = useState(false);

  const runAction = async (action: string, extra?: Record<string, unknown>) => {
    setBusyAction(action);
    try {
      await onControl(action, extra);
    } finally {
      setBusyAction(null);
    }
  };

  const labels = iotHistory.map((r) =>
    new Date(r.recordedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })
  );

  const powerHistoryData = {
    labels,
    datasets: [
      {
        label: 'External Charging Power (mW)',
        data: iotHistory.map((r) => r.ina219PowerMw),
        borderColor: '#06b6d4',
        backgroundColor: 'rgba(6, 182, 212, 0.14)',
        fill: true,
        tension: 0.25,
        pointRadius: 2,
      },
    ],
  };

  const tempHistoryData = {
    labels,
    datasets: [
      {
        label: 'DS18B20 Surface Temperature (°C)',
        data: iotHistory.map((r) => (r.ds18b20SurfaceTempC > -50 ? r.ds18b20SurfaceTempC : null)),
        borderColor: '#10b981',
        backgroundColor: 'rgba(16, 185, 129, 0.12)',
        fill: true,
        tension: 0.25,
        pointRadius: 2,
      },
    ],
  };

  const activeArchNode = ARCHITECTURE_NODES.find((n) => n.id === selectedNode) || ARCHITECTURE_NODES[2];
  const isSimulated = latestIot?.sourceMode !== 'LIVE_HARDWARE';

  return (
    <div className="space-y-6">
      {/* Hardware Control Toolbar */}
      <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <button
            onClick={() => runAction('start')}
            disabled={busyAction !== null || systemState.monitoringActive}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-emerald-600 hover:bg-emerald-500 disabled:opacity-45 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <Activity className="w-3.5 h-3.5" />
            Start Monitoring
          </button>
          <button
            onClick={() => runAction('stop')}
            disabled={busyAction !== null || !systemState.monitoringActive}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-slate-800 hover:bg-slate-700 disabled:opacity-45 text-slate-100 border border-slate-700 transition-colors whitespace-nowrap shrink-0"
          >
            <Square className="w-3.5 h-3.5" />
            Stop Monitoring
          </button>
          <button
            onClick={() => runAction('refresh')}
            disabled={busyAction !== null}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium rounded-lg bg-cyan-600 hover:bg-cyan-500 text-white transition-colors whitespace-nowrap shrink-0"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${busyAction === 'refresh' ? 'animate-spin' : ''}`} />
            Refresh Sensor Readings
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-[#060913] border border-slate-800 rounded-lg">
            <button
              onClick={() => runAction('toggle_simulation', { enabled: true })}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                systemState.simulationMode ? 'bg-amber-500/20 text-amber-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Simulated IoT Mode
            </button>
            <button
              onClick={() => runAction('toggle_simulation', { enabled: false })}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 ${
                !systemState.simulationMode ? 'bg-cyan-500/20 text-cyan-300' : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              Live Hardware Wait
            </button>
          </div>
        </div>
      </div>

      {/* Sensor Fault & Error Alert Banner */}
      {latestIot && latestIot.sensorStatus !== 'NOMINAL' ? (
        <div className="bg-rose-950/50 border border-rose-500/50 rounded-xl p-4 flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-rose-400 shrink-0 mt-0.5" />
            <div>
              <p className="text-sm font-semibold text-rose-200">
                Sensor Alert: {latestIot.sensorStatus}
              </p>
              <p className="text-xs text-rose-300/90 mt-0.5">{latestIot.faultMessage}</p>
            </div>
          </div>
          <button
            onClick={() => runAction('refresh')}
            className="px-3.5 py-1.5 text-xs font-medium bg-rose-500/20 hover:bg-rose-500/30 text-rose-200 border border-rose-500/40 rounded-lg whitespace-nowrap shrink-0"
          >
            Re-Poll Probe
          </button>
        </div>
      ) : null}

      {/* Three Dedicated Physical Hardware Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
        {/* Card A: ESP32 Controller */}
        <section className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-mono text-cyan-400">Central IoT Controller</p>
              <h2 className="text-base font-display font-semibold text-slate-50 mt-0.5">ESP32 DevKit V1</h2>
            </div>
            <Cpu className="w-5 h-5 text-cyan-400 shrink-0" />
          </div>

          <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-800/70">
            <div>
              <p className="text-slate-400">Connection Status</p>
              <p className={`font-mono font-semibold mt-0.5 ${systemState.monitoringActive ? 'text-emerald-400' : 'text-amber-400'}`}>
                {systemState.monitoringActive ? '● Connected' : '▲ Paused'}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Wi-Fi Signal</p>
              <p className="font-mono font-semibold text-slate-100 mt-0.5 tabular-nums">
                {latestIot ? `${latestIot.wifiRssiDbm} dBm` : '--'}
              </p>
            </div>
            <div>
              <p className="text-slate-400">Bridge Protocol</p>
              <p className="font-mono text-slate-200 mt-0.5 truncate">HTTP / MQTT</p>
            </div>
            <div>
              <p className="text-slate-400">Last Communication</p>
              <p className="font-mono text-slate-200 mt-0.5 tabular-nums">
                {latestIot ? new Date(latestIot.recordedAt).toLocaleTimeString() : '--'}
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-slate-800/70 flex items-center justify-between">
            <ProvenanceText source={isSimulated ? 'SIMULATED_DEMO' : 'ACTUAL_IOT_SENSOR'} extra={latestIot?.esp32NodeId} />
          </div>
        </section>

        {/* Card B: INA219 Current & Voltage Sensor */}
        <section className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-mono text-blue-400">External Charging Path Only</p>
              <h2 className="text-base font-display font-semibold text-slate-50 mt-0.5">INA219 I2C Sensor</h2>
            </div>
            <Zap className="w-5 h-5 text-blue-400 shrink-0" />
          </div>

          <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-800/70">
            <div>
              <p className="text-[11px] text-slate-400">Ext. Voltage</p>
              <p className="text-lg font-mono font-bold text-slate-50 tabular-nums mt-0.5">
                {latestIot ? latestIot.ina219VoltageV.toFixed(2) : '--'}
                <span className="text-[11px] text-slate-400 ml-1">V</span>
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Ext. Current</p>
              <p className="text-lg font-mono font-bold text-cyan-300 tabular-nums mt-0.5">
                {latestIot ? latestIot.ina219CurrentMa.toFixed(0) : '--'}
                <span className="text-[11px] text-slate-400 ml-1">mA</span>
              </p>
            </div>
            <div>
              <p className="text-[11px] text-slate-400">Ext. Power</p>
              <p className="text-lg font-mono font-bold text-slate-50 tabular-nums mt-0.5">
                {latestIot ? latestIot.ina219PowerMw.toFixed(0) : '--'}
                <span className="text-[11px] text-slate-400 ml-1">mW</span>
              </p>
            </div>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Safety note: wired in series on an external USB-C VBUS breakout; does not tap internal battery terminals.
          </p>

          <div className="pt-2 border-t border-slate-800/70 flex items-center justify-between">
            <ProvenanceText source={isSimulated ? 'SIMULATED_DEMO' : 'ACTUAL_IOT_SENSOR'} extra="I2C 0x40" />
            <button
              onClick={() => runAction('inject_fault', { faultType: 'OVERCURRENT' })}
              className="text-[11px] font-mono text-amber-400 hover:text-amber-300 whitespace-nowrap shrink-0"
            >
              Test Overcurrent Alert
            </button>
          </div>
        </section>

        {/* Card C: DS18B20 Surface Temperature Probe */}
        <section className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <p className="text-xs font-mono text-emerald-400">External Rear Chassis Probe</p>
              <h2 className="text-base font-display font-semibold text-slate-50 mt-0.5">DS18B20 Temperature</h2>
            </div>
            <Thermometer className="w-5 h-5 text-emerald-400 shrink-0" />
          </div>

          <div className="flex items-baseline justify-between pt-2 border-t border-slate-800/70">
            <div>
              <p className="text-[11px] text-slate-400">Surface Temperature</p>
              <p className="text-2xl font-mono font-bold text-slate-50 tabular-nums mt-0.5">
                {latestIot && latestIot.ds18b20SurfaceTempC > -50
                  ? latestIot.ds18b20SurfaceTempC.toFixed(2)
                  : 'FAULT'}
                <span className="text-xs text-slate-400 ml-1">°C</span>
              </p>
            </div>
            <div className="text-right">
              <p className="text-[11px] text-slate-400">Thermal Check</p>
              <p
                className={`text-xs font-mono font-semibold mt-1 ${
                  latestIot?.sensorStatus === 'NOMINAL' ? 'text-emerald-400' : 'text-rose-400'
                }`}
              >
                {latestIot?.sensorStatus === 'NOMINAL' ? '● Normal (<43°C)' : `▲ ${latestIot?.sensorStatus}`}
              </p>
            </div>
          </div>

          <p className="text-[11px] text-slate-400 leading-relaxed">
            Includes 4.7 kΩ pull-up resistor on GPIO 4. Distinct from Android internal battery thermistor.
          </p>

          <div className="pt-2 border-t border-slate-800/70 flex items-center justify-between gap-2">
            <button
              onClick={() => runAction('inject_fault', { faultType: 'THERMAL_SPIKE' })}
              className="text-[11px] font-mono text-amber-400 hover:text-amber-300 whitespace-nowrap shrink-0"
            >
              Test Heat Alert
            </button>
            <button
              onClick={() => runAction('inject_fault', { faultType: 'DS18B20_DISCONNECTED' })}
              className="text-[11px] font-mono text-rose-400 hover:text-rose-300 whitespace-nowrap shrink-0"
            >
              Test -127°C Fault
            </button>
          </div>
        </section>
      </div>

      {/* Interactive Hardware Architecture Diagram + Studio Bench Prototype */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-5">
        <div className="xl:col-span-7 bg-[#0c1222] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between">
          <div className="flex items-center justify-between gap-2 mb-3">
            <div>
              <h3 className="text-sm font-display font-semibold text-slate-100">
                Interactive IoT &amp; Android System Architecture
              </h3>
              <p className="text-xs text-slate-400">
                Click any hardware or software node below to inspect wiring, interfaces, and safety isolation
              </p>
            </div>
          </div>

          {/* Interactive SVG Block Diagram */}
          <div className="bg-[#060913] border border-slate-800 rounded-lg p-3 overflow-x-auto">
            <svg viewBox="0 0 720 260" className="w-full min-w-[560px] h-auto select-none">
              {/* Connection Lines */}
              <line x1="180" y1="62" x2="275" y2="115" stroke="#06b6d4" strokeWidth="2" strokeDasharray="4 3" />
              <line x1="180" y1="195" x2="275" y2="140" stroke="#10b981" strokeWidth="2" strokeDasharray="4 3" />
              <line x1="435" y1="128" x2="525" y2="128" stroke="#3b82f6" strokeWidth="2.5" />
              <line x1="620" y1="205" x2="620" y2="165" stroke="#6366f1" strokeWidth="2.5" />

              {/* INA219 Node */}
              <g onClick={() => setSelectedNode('ina219')} className="cursor-pointer">
                <rect
                  x="16"
                  y="24"
                  width="168"
                  height="72"
                  rx="8"
                  fill={selectedNode === 'ina219' ? '#0f2942' : '#0c1222'}
                  stroke={selectedNode === 'ina219' ? '#06b6d4' : '#334155'}
                  strokeWidth="1.5"
                />
                <text x="30" y="48" fill="#38bdf8" fontSize="11" fontFamily="JetBrains Mono">
                  INA219 Sensor
                </text>
                <text x="30" y="66" fill="#cbd5e1" fontSize="10" fontFamily="DM Sans">
                  Ext. USB-C VBUS (I2C)
                </text>
                <text x="30" y="83" fill="#94a3b8" fontSize="10" fontFamily="JetBrains Mono">
                  {latestIot ? `${latestIot.ina219VoltageV.toFixed(2)}V · ${latestIot.ina219CurrentMa.toFixed(0)}mA` : '--'}
                </text>
              </g>

              {/* DS18B20 Node */}
              <g onClick={() => setSelectedNode('ds18b20')} className="cursor-pointer">
                <rect
                  x="16"
                  y="162"
                  width="168"
                  height="72"
                  rx="8"
                  fill={selectedNode === 'ds18b20' ? '#0b2b26' : '#0c1222'}
                  stroke={selectedNode === 'ds18b20' ? '#10b981' : '#334155'}
                  strokeWidth="1.5"
                />
                <text x="30" y="186" fill="#34d399" fontSize="11" fontFamily="JetBrains Mono">
                  DS18B20 Probe
                </text>
                <text x="30" y="204" fill="#cbd5e1" fontSize="10" fontFamily="DM Sans">
                  Rear Surface (4.7kΩ 1-Wire)
                </text>
                <text x="30" y="221" fill="#94a3b8" fontSize="10" fontFamily="JetBrains Mono">
                  {latestIot && latestIot.ds18b20SurfaceTempC > -50 ? `${latestIot.ds18b20SurfaceTempC.toFixed(1)} °C` : 'FAULT'}
                </text>
              </g>

              {/* ESP32 Center Node */}
              <g onClick={() => setSelectedNode('esp32')} className="cursor-pointer">
                <rect
                  x="275"
                  y="88"
                  width="160"
                  height="80"
                  rx="8"
                  fill={selectedNode === 'esp32' ? '#10223d' : '#0c1222'}
                  stroke={selectedNode === 'esp32' ? '#2563eb' : '#334155'}
                  strokeWidth="1.5"
                />
                <text x="290" y="114" fill="#60a5fa" fontSize="12" fontWeight="bold" fontFamily="Plus Jakarta Sans">
                  ESP32 Controller
                </text>
                <text x="290" y="133" fill="#cbd5e1" fontSize="10" fontFamily="DM Sans">
                  Wi-Fi Telemetry Node
                </text>
                <text x="290" y="152" fill="#94a3b8" fontSize="10" fontFamily="JetBrains Mono">
                  HTTP / MQTT Bridge
                </text>
              </g>

              {/* Backend + SQLite + ML */}
              <g onClick={() => setSelectedNode('backend')} className="cursor-pointer">
                <rect
                  x="525"
                  y="82"
                  width="178"
                  height="84"
                  rx="8"
                  fill={selectedNode === 'backend' ? '#171f3b' : '#0c1222'}
                  stroke={selectedNode === 'backend' ? '#06b6d4' : '#334155'}
                  strokeWidth="1.5"
                />
                <text x="539" y="108" fill="#22d3ee" fontSize="12" fontWeight="bold" fontFamily="Plus Jakarta Sans">
                  Backend &amp; ML Engine
                </text>
                <text x="539" y="127" fill="#cbd5e1" fontSize="10" fontFamily="DM Sans">
                  Flask / Node + SQLite
                </text>
                <text x="539" y="146" fill="#94a3b8" fontSize="10" fontFamily="JetBrains Mono">
                  Regression &amp; Classifier
                </text>
              </g>

              {/* Android Java App */}
              <g onClick={() => setSelectedNode('android')} className="cursor-pointer">
                <rect
                  x="525"
                  y="196"
                  width="178"
                  height="54"
                  rx="8"
                  fill={selectedNode === 'android' ? '#162040' : '#0c1222'}
                  stroke={selectedNode === 'android' ? '#6366f1' : '#334155'}
                  strokeWidth="1.5"
                />
                <text x="539" y="218" fill="#818cf8" fontSize="11" fontFamily="JetBrains Mono">
                  Android Java App
                </text>
                <text x="539" y="236" fill="#cbd5e1" fontSize="10" fontFamily="DM Sans">
                  BatteryManager · UsageStats
                </text>
              </g>
            </svg>
          </div>

          {/* Selected Node Detail Box */}
          <div className="mt-4 pt-3 border-t border-slate-800/80">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-sm font-semibold text-cyan-300">{activeArchNode.title}</p>
              <span className="text-xs font-mono text-slate-400">{activeArchNode.role}</span>
            </div>
            <p className="text-xs text-slate-300 mt-1.5 leading-relaxed">{activeArchNode.detail}</p>
          </div>
        </div>

        {/* Physical Prototype Reference Card */}
        <div className="xl:col-span-5 bg-[#0c1222] border border-slate-800/90 rounded-xl p-5 flex flex-col justify-between">
          <div>
            <h3 className="text-sm font-display font-semibold text-slate-100">
              Physical Testbench Prototype
            </h3>
            <p className="text-xs text-slate-400 mt-0.5 mb-3">
              ESP32 + INA219 + DS18B20 + 4.7 kΩ pull-up resistor wired on solderless breadboard
            </p>
            <div className="relative rounded-lg overflow-hidden border border-slate-800 bg-[#060913] aspect-video">
              {!imgFailed ? (
                <img
                  src="/src/assets/images/hardware_iot_bench_1795353973501.jpg"
                  alt="ESP32 breadboard prototype with INA219 sensor, DS18B20 thermal probe, and connected Android test smartphone"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex flex-col items-center justify-center p-6 text-center bg-gradient-to-br from-slate-900 to-slate-950">
                  <Cpu className="w-8 h-8 text-cyan-400 mb-2" />
                  <p className="text-xs font-mono text-slate-300">ESP32 + INA219 + DS18B20 Bench Prototype</p>
                </div>
              )}
            </div>
          </div>
          <div className="mt-4 pt-3 border-t border-slate-800/80 text-xs text-slate-400 space-y-1">
            <p>• Breadboard rails: 3.3V &amp; GND common reference between ESP32, INA219, and DS18B20.</p>
            <p>• Non-invasive USB-C breakout ensures full electrical protection for the smartphone.</p>
          </div>
        </div>
      </div>

      {/* Historical Power & Temperature Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-display font-semibold text-slate-100">
              INA219 External Charging Power History (mW)
            </h3>
            <ProvenanceText source={isSimulated ? 'SIMULATED_DEMO' : 'ACTUAL_IOT_SENSOR'} />
          </div>
          <div className="h-56">
            <Line data={powerHistoryData} options={BASE_LINE_OPTIONS} />
          </div>
        </div>

        <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-sm font-display font-semibold text-slate-100">
              DS18B20 Surface Temperature History (°C)
            </h3>
            <ProvenanceText source={isSimulated ? 'SIMULATED_DEMO' : 'ACTUAL_IOT_SENSOR'} />
          </div>
          <div className="h-56">
            <Line data={tempHistoryData} options={BASE_LINE_OPTIONS} />
          </div>
        </div>
      </div>
    </div>
  );
}
