import type { ReactNode } from 'react';
import { CountUp } from '@/components/motion';

export type Stat = {
  label: string;
  value: number | string | null;
  suffix?: string;
  note?: ReactNode;
  icon?: ReactNode;
  tone?: 'brand' | 'emerald' | 'amber' | 'red' | 'sky' | 'violet' | 'ink';
  /** 0–100: thin progress bar under the number */
  bar?: number;
};

const toneText = { brand: 'text-brand-600', emerald: 'text-emerald-600', amber: 'text-amber-600', red: 'text-red-600', sky: 'text-sky-600', violet: 'text-violet-700', ink: 'text-ink-500' } as const;
const toneBar = { brand: 'bg-brand-600', emerald: 'bg-emerald-500', amber: 'bg-amber-600', red: 'bg-red-500', sky: 'bg-sky-500', violet: 'bg-violet-500', ink: 'bg-ink-500' } as const;

/** A row of headline numbers in one card, split by hairlines. */
export function StatStrip({ stats, className = '' }: { stats: Stat[]; className?: string }) {
  const cols = stats.length >= 4 ? 'lg:grid-cols-4' : stats.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2';
  return (
    <div className={`stat-strip stagger mb-6 grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-white shadow-card ${cols} ${className}`}>
      {stats.map((s, i) => (
        <div key={s.label} className="stat-cell relative p-4 sm:p-5" data-i={i}>
          <p className="flex items-center gap-2 text-xs font-medium text-ink-500">
            {s.icon && <span className={toneText[s.tone ?? 'brand']} aria-hidden>{s.icon}</span>}
            {s.label}
          </p>
          <p className="num mt-2 text-[26px] font-semibold leading-none tracking-tight text-ink">
            {s.value === null ? '–' : typeof s.value === 'number' ? <><CountUp value={s.value} />{s.suffix}</> : <>{s.value}{s.suffix}</>}
          </p>
          {s.bar !== undefined && (
            <div className="mt-2.5 h-1 overflow-hidden rounded-full bg-line-soft">
              <div className={`bar-grow h-full rounded-full ${toneBar[s.tone ?? 'brand']}`} style={{ width: `${Math.max(0, Math.min(100, s.bar))}%` }} />
            </div>
          )}
          {s.note && <p className="mt-1.5 text-xs text-ink-500">{s.note}</p>}
        </div>
      ))}
    </div>
  );
}
