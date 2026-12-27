'use client';

import { useEffect, useRef } from 'react';
import { ChevronDown, FileDown } from 'lucide-react';

/** "Leave history PDF" — one button, or a small menu of years when there is more than one. */
export function LeaveHistoryMenu({ years, employeeId, size = 'md' }: { years: number[]; employeeId?: string; size?: 'sm' | 'md' }) {
  const href = (y: number) => `/api/leave-history?year=${y}${employeeId ? `&employee=${employeeId}` : ''}`;
  const btn = size === 'sm'
    ? 'inline-flex h-7 items-center gap-1.5 rounded-md border border-line-strong bg-white px-2.5 text-xs font-medium text-ink transition-colors hover:bg-subtle'
    : 'inline-flex h-9 items-center gap-2 rounded-md border border-line-strong bg-white px-3.5 text-sm font-medium text-ink transition-colors hover:bg-subtle';
  const icon = size === 'sm' ? 'h-3.5 w-3.5' : 'h-4 w-4';
  const ref = useRef<HTMLDetailsElement>(null);
  const now = new Date().getFullYear();
  useEffect(() => {
    const close = (e: Event) => { const d = ref.current; if (d?.open && !d.contains(e.target as Node)) d.open = false; };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape' && ref.current) ref.current.open = false; };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, []);
  if (years.length <= 1) {
    const y = years[0];
    return <a href={href(y)} download className={btn}><FileDown className={icon} aria-hidden /> Leave history {y} (PDF)</a>;
  }
  return (
    <details ref={ref} className="relative">
      <summary className={`${btn} list-none [&::-webkit-details-marker]:hidden`}>
        <FileDown className={icon} aria-hidden /> Leave history PDF <ChevronDown className="h-3.5 w-3.5 text-ink-500" aria-hidden />
      </summary>
      <ul className="absolute right-0 z-30 mt-1.5 min-w-[180px] overflow-hidden rounded-lg border border-line bg-white py-1 shadow-pop">
        {years.map((y) => (
          <li key={y}>
            <a href={href(y)} download className="flex items-center justify-between gap-3 px-3.5 py-2 text-sm text-ink transition-colors hover:bg-subtle">
              <span className="num font-medium">{y}</span>
              <span className="text-xs text-ink-500">{y > now ? 'booked ahead' : y === now ? 'to date' : 'full year'}</span>
            </a>
          </li>
        ))}
      </ul>
    </details>
  );
}
