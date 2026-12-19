interface PrecisionGaugeProps {
  label: string;
  value: number;
  min: number;
  max: number;
  unit: string;
  statusText: string;
  tone: 'cyan' | 'emerald' | 'amber' | 'rose';
  subLabel: string;
}

export function PrecisionGauge({
  label,
  value,
  min,
  max,
  unit,
  statusText,
  tone,
  subLabel,
}: PrecisionGaugeProps) {
  const clamped = Math.min(max, Math.max(min, value));
  const ratio = (clamped - min) / Math.max(1, max - min);
  const radius = 56;
  const circumference = Math.PI * radius; // semicircle arc
  const dashOffset = circumference * (1 - ratio);

  const strokeColor =
    tone === 'emerald'
      ? '#10b981'
      : tone === 'amber'
        ? '#f59e0b'
        : tone === 'rose'
          ? '#ef4444'
          : '#06b6d4';

  const statusColorClass =
    tone === 'emerald'
      ? 'text-emerald-400'
      : tone === 'amber'
        ? 'text-amber-400'
        : tone === 'rose'
          ? 'text-rose-400'
          : 'text-cyan-400';

  const glyph = tone === 'emerald' || tone === 'cyan' ? '●' : tone === 'amber' ? '▲' : '✖';

  return (
    <div className="bg-[#0c1222] border border-slate-800/90 rounded-xl p-5 flex flex-col items-center justify-between">
      <div className="w-full flex items-center justify-between text-xs text-slate-400 mb-2">
        <span className="font-medium text-slate-300">{label}</span>
        <span className={`font-mono ${statusColorClass}`}>
          {glyph} {statusText}
        </span>
      </div>

      <div className="relative w-40 h-24 flex items-end justify-center my-1">
        <svg viewBox="0 0 140 80" className="w-full h-full overflow-visible" aria-hidden="true">
          <path
            d="M 14 70 A 56 56 0 0 1 126 70"
            fill="none"
            stroke="#1e293b"
            strokeWidth="10"
            strokeLinecap="round"
          />
          <path
            d="M 14 70 A 56 56 0 0 1 126 70"
            fill="none"
            stroke={strokeColor}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 250ms cubic-bezier(0.16, 1, 0.3, 1)' }}
          />
        </svg>
        <div className="absolute bottom-1 text-center">
          <span className="text-2xl font-mono font-bold text-slate-50 tabular-nums">
            {value.toFixed(1)}
          </span>
          <span className="text-xs font-mono text-slate-400 ml-1">{unit}</span>
        </div>
      </div>

      <div className="w-full flex items-center justify-between text-[11px] font-mono text-slate-500 pt-2 border-t border-slate-800/70">
        <span>
          {min}
          {unit}
        </span>
        <span className="text-slate-400 truncate max-w-[140px]">{subLabel}</span>
        <span>
          {max}
          {unit}
        </span>
      </div>
    </div>
  );
}
