import type { DataProvenance } from '../types/telemetry';

const PROVENANCE_META: Record<DataProvenance, { label: string; colorClass: string }> = {
  ACTUAL_IOT_SENSOR: { label: 'IoT Sensor', colorClass: 'text-cyan-400' },
  ANDROID_REPORTED: { label: 'Android API', colorClass: 'text-blue-400' },
  CALCULATED: { label: 'Calculated', colorClass: 'text-emerald-400' },
  ML_PREDICTION: { label: 'ML Prediction', colorClass: 'text-indigo-400' },
  SIMULATED_DEMO: { label: 'Simulated Demo', colorClass: 'text-amber-400' },
};

export function ProvenanceText({
  source,
  extra,
}: {
  source: DataProvenance;
  extra?: string;
}) {
  const meta = PROVENANCE_META[source];
  return (
    <span className="inline-flex items-center gap-1.5 text-[11px] font-mono text-slate-400">
      <span className={meta.colorClass}>{meta.label}</span>
      {extra ? (
        <>
          <span aria-hidden="true" className="text-slate-600">
            ·
          </span>
          <span className="text-slate-400 truncate max-w-[180px]">{extra}</span>
        </>
      ) : null}
    </span>
  );
}
