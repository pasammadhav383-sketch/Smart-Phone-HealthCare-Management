import { useState, type FormEvent } from 'react';
import { ClipboardCheck, PlusCircle } from 'lucide-react';
import type { DashboardPayload, SmartphoneDevice } from '../types/telemetry';
import { ProvenanceText } from './ProvenanceText';

interface DeviceInspectionViewProps {
  data: DashboardPayload;
  onRegisterDevice: (payload: Record<string, unknown>) => Promise<void>;
  onSelectDevice: (deviceId: string) => Promise<void>;
}

export function DeviceInspectionView({
  data,
  onRegisterDevice,
  onSelectDevice,
}: DeviceInspectionViewProps) {
  const { activeDevice, devices } = data;
  const [brand, setBrand] = useState('');
  const [model, setModel] = useState('');
  const [purchaseDate, setPurchaseDate] = useState('2025-02-15');
  const [firstUseDate, setFirstUseDate] = useState('2025-02-16');
  const [datesVerified, setDatesVerified] = useState(true);
  const [originalCapacityMah, setOriginalCapacityMah] = useState('4500');
  const [currentCapacityMah, setCurrentCapacityMah] = useState('4180');
  const [cycleCount, setCycleCount] = useState('165');
  const [dailyUsageHours, setDailyUsageHours] = useState('4.5');
  const [storageUsedPct, setStorageUsedPct] = useState('46');
  const [osSecurityPatchMonths, setOsSecurityPatchMonths] = useState('3');
  const [performanceScore, setPerformanceScore] = useState('86');
  const [physicalCondition, setPhysicalCondition] = useState<SmartphoneDevice['physicalCondition']>('Good');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    if (!brand.trim() || !model.trim()) {
      setErrorMsg('Please enter both smartphone brand and model.');
      return;
    }

    setSubmitting(true);
    try {
      await onRegisterDevice({
        brand: brand.trim(),
        model: model.trim(),
        purchaseDate: purchaseDate || null,
        firstUseDate: firstUseDate || null,
        datesVerified,
        originalCapacityMah: Number(originalCapacityMah),
        currentCapacityMah: currentCapacityMah ? Number(currentCapacityMah) : null,
        cycleCount: cycleCount !== '' ? Number(cycleCount) : null,
        dailyUsageHours: dailyUsageHours !== '' ? Number(dailyUsageHours) : null,
        storageUsedPct: Number(storageUsedPct) || 45,
        osSecurityPatchMonths: Number(osSecurityPatchMonths) || 4,
        performanceScore: Number(performanceScore) || 85,
        physicalCondition,
      });
      setBrand('');
      setModel('');
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to classify device.');
    } finally {
      setSubmitting(false);
    }
  };

  const classificationTone =
    activeDevice.usageClassification === 'New / Very Lightly Used' || activeDevice.usageClassification === 'Lightly Used'
      ? 'text-emerald-400'
      : activeDevice.usageClassification === 'Moderately Used'
        ? 'text-cyan-400'
        : activeDevice.usageClassification === 'Heavily Used'
          ? 'text-rose-400'
          : 'text-amber-400';

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Left: Active Classification Diagnostic Result */}
        <div className="xl:col-span-5 space-y-5">
          <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-mono text-slate-400">Active Inspection Target</p>
                <h2 className="text-lg font-display font-semibold text-slate-50 mt-0.5">
                  {activeDevice.brand} {activeDevice.model}
                </h2>
              </div>
              <ClipboardCheck className="w-5 h-5 text-cyan-400 shrink-0" />
            </div>

            <div className="pt-3 border-t border-slate-800/80">
              <p className="text-xs text-slate-400">Assigned Usage Classification</p>
              <p className={`text-2xl font-display font-bold mt-1 ${classificationTone}`}>
                {activeDevice.usageClassification}
              </p>
              <p className="text-xs text-slate-300 mt-2 leading-relaxed">{activeDevice.classificationReason}</p>
            </div>

            <div className="pt-3 border-t border-slate-800/80 space-y-2">
              <p className="text-xs font-medium text-slate-300">Historical Signals Evaluated</p>
              <ul className="space-y-1.5 text-xs text-slate-400">
                {activeDevice.classificationFactors.map((factor) => (
                  <li key={factor} className="font-mono text-[11px] text-slate-300">
                    • {factor}
                  </li>
                ))}
              </ul>
            </div>

            <div className="pt-3 border-t border-slate-800/80 flex flex-wrap items-center justify-between gap-2 text-xs">
              <ProvenanceText
                source={activeDevice.datesVerified ? 'CALCULATED' : 'SIMULATED_DEMO'}
                extra={activeDevice.datesVerified ? 'Verified Invoice / First Boot' : 'User-Provided Estimate'}
              />
            </div>
          </div>

          {/* Registered Devices Switcher */}
          <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5">
            <h3 className="text-sm font-display font-semibold text-slate-100 mb-3">
              Registered Smartphones ({devices.length})
            </h3>
            <div className="space-y-2">
              {devices.map((dev) => (
                <button
                  key={dev.id}
                  onClick={() => onSelectDevice(dev.id)}
                  className={`w-full text-left px-3.5 py-2.5 rounded-lg border transition-colors flex items-center justify-between gap-3 ${
                    dev.id === activeDevice.id
                      ? 'bg-cyan-500/10 border-cyan-500/40 text-slate-50'
                      : 'bg-[#080d1a] border-slate-800 hover:border-slate-700 text-slate-300'
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-semibold truncate">
                      {dev.brand} {dev.model}
                    </p>
                    <p className="text-[11px] font-mono text-slate-400 mt-0.5">
                      {dev.usageClassification} · {dev.cycleCount ?? '--'} cycles
                    </p>
                  </div>
                  <span className="text-[11px] font-mono text-cyan-400 shrink-0">
                    {dev.id === activeDevice.id ? 'Active' : 'Select'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Right: Device Registration & Inspection Form */}
        <form
          onSubmit={handleSubmit}
          className="xl:col-span-7 bg-[#0c1222] border border-slate-800/90 rounded-xl p-6 space-y-5"
        >
          <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-4">
            <div>
              <h3 className="text-base font-display font-semibold text-slate-50">
                Register &amp; Inspect Smartphone
              </h3>
              <p className="text-xs text-slate-400 mt-0.5">
                Classifies device wear using historical cycles, capacity retention, and date verification rather than battery % alone
              </p>
            </div>
          </div>

          {errorMsg && (
            <div className="bg-rose-950/50 border border-rose-500/40 text-rose-200 text-xs rounded-lg px-4 py-2.5">
              {errorMsg}
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Brand</label>
              <input
                type="text"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                placeholder="e.g. OnePlus, Samsung, Google"
                required
                className="w-full px-3 py-2 text-sm bg-[#060913] border border-slate-800 focus:border-cyan-500 rounded-lg text-slate-100 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Model</label>
              <input
                type="text"
                value={model}
                onChange={(e) => setModel(e.target.value)}
                placeholder="e.g. OnePlus 12R, Galaxy S24"
                required
                className="w-full px-3 py-2 text-sm bg-[#060913] border border-slate-800 focus:border-cyan-500 rounded-lg text-slate-100 outline-none"
              />
            </div>

            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Purchase Date</label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060913] border border-slate-800 focus:border-cyan-500 rounded-lg text-slate-100 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">First-Use Date (Optional)</label>
              <input
                type="date"
                value={firstUseDate}
                onChange={(e) => setFirstUseDate(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060913] border border-slate-800 focus:border-cyan-500 rounded-lg text-slate-100 outline-none"
              />
            </div>
          </div>

          <div className="flex items-center gap-3 py-1">
            <input
              id="datesVerified"
              type="checkbox"
              checked={datesVerified}
              onChange={(e) => setDatesVerified(e.target.checked)}
              className="w-4 h-4 accent-cyan-500 rounded"
            />
            <label htmlFor="datesVerified" className="text-xs text-slate-300">
              Purchase / first-use dates are verified via invoice or OEM boot telemetry (unchecked = user-provided estimate)
            </label>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Original Capacity (mAh)</label>
              <input
                type="number"
                min={500}
                max={15000}
                value={originalCapacityMah}
                onChange={(e) => setOriginalCapacityMah(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono bg-[#060913] border border-slate-800 focus:border-cyan-500 rounded-lg text-slate-100 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Est. Current Cap. (mAh)</label>
              <input
                type="number"
                min={200}
                max={15000}
                value={currentCapacityMah}
                onChange={(e) => setCurrentCapacityMah(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 text-sm font-mono bg-[#060913] border border-slate-800 focus:border-cyan-500 rounded-lg text-slate-100 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Charge Cycle Count</label>
              <input
                type="number"
                min={0}
                max={5000}
                value={cycleCount}
                onChange={(e) => setCycleCount(e.target.value)}
                placeholder="Optional"
                className="w-full px-3 py-2 text-sm font-mono bg-[#060913] border border-slate-800 focus:border-cyan-500 rounded-lg text-slate-100 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Daily Usage (hrs/day)</label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={24}
                value={dailyUsageHours}
                onChange={(e) => setDailyUsageHours(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060913] border border-slate-800 focus:border-cyan-500 rounded-lg text-slate-100 outline-none"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 pt-2 border-t border-slate-800/80">
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Storage Used (%)</label>
              <input
                type="number"
                min={5}
                max={99}
                value={storageUsedPct}
                onChange={(e) => setStorageUsedPct(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060913] border border-slate-800 focus:border-cyan-500 rounded-lg text-slate-100 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">OS Patch Age (mo)</label>
              <input
                type="number"
                min={0}
                max={72}
                value={osSecurityPatchMonths}
                onChange={(e) => setOsSecurityPatchMonths(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060913] border border-slate-800 focus:border-cyan-500 rounded-lg text-slate-100 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">SoC Perf. Score (0–100)</label>
              <input
                type="number"
                min={20}
                max={100}
                value={performanceScore}
                onChange={(e) => setPerformanceScore(e.target.value)}
                className="w-full px-3 py-2 text-sm font-mono bg-[#060913] border border-slate-800 focus:border-cyan-500 rounded-lg text-slate-100 outline-none"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-300 mb-1.5">Chassis Condition</label>
              <select
                value={physicalCondition}
                onChange={(e) => setPhysicalCondition(e.target.value as SmartphoneDevice['physicalCondition'])}
                className="w-full px-3 py-2 text-sm bg-[#060913] border border-slate-800 focus:border-cyan-500 rounded-lg text-slate-100 outline-none"
              >
                <option value="Mint">Mint</option>
                <option value="Good">Good</option>
                <option value="Fair">Fair</option>
                <option value="Worn">Worn</option>
              </select>
            </div>
          </div>

          <div className="pt-2 flex justify-end">
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-xs font-semibold rounded-lg bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white transition-colors whitespace-nowrap shrink-0"
            >
              <PlusCircle className="w-4 h-4" />
              {submitting ? 'Running Classification...' : 'Register & Classify Smartphone'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
