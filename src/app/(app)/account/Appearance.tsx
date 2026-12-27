'use client';

import { Check, Monitor, Moon, Sun } from 'lucide-react';
import { useThemeChoice } from '@/components/ThemeSwitch';
import type { ThemeChoice } from '@/lib/theme';

/** A tiny drawing of the app in light or dark colours. */
function Preview({ dark }: { dark: boolean }) {
  const c = dark
    ? { bg: '#0B1220', side: '#0D1525', card: '#111A2C', line: '#22314D', ink: '#E7ECF5', soft: '#3A4B6C' }
    : { bg: '#F7F6F5', side: '#FFFFFF', card: '#FFFFFF', line: '#E9E6E3', ink: '#211B17', soft: '#D6D2CE' };
  return (
    <div className="flex h-full w-full" style={{ background: c.bg }}>
      <div className="w-[28%] border-r p-1.5" style={{ background: c.side, borderColor: c.line }}>
        <div className="mb-1.5 h-1.5 w-6 rounded-sm bg-brand" />
        {[0, 1, 2].map((i) => <div key={i} className="mb-1 h-1 rounded-sm" style={{ background: i === 0 ? c.ink : c.soft, width: `${70 - i * 12}%` }} />)}
      </div>
      <div className="flex-1 space-y-1.5 p-1.5">
        <div className="h-1.5 w-1/2 rounded-sm" style={{ background: c.ink }} />
        <div className="grid grid-cols-3 gap-1">
          {[0, 1, 2].map((i) => <div key={i} className="h-4 rounded-sm border" style={{ background: c.card, borderColor: c.line }} />)}
        </div>
        <div className="h-6 rounded-sm border" style={{ background: c.card, borderColor: c.line }} />
      </div>
    </div>
  );
}

const OPTIONS: { v: ThemeChoice; title: string; note: string; Icon: typeof Sun }[] = [
  { v: 'auto', title: 'Auto', note: 'Dark from 7 pm to 7 am', Icon: Monitor },
  { v: 'light', title: 'Light', note: 'Always light', Icon: Sun },
  { v: 'dark', title: 'Dark', note: 'Always the blue night theme', Icon: Moon },
];

export function Appearance() {
  const [choice, pick] = useThemeChoice();
  return (
    <div role="radiogroup" aria-label="Theme" className="grid gap-3 sm:grid-cols-3">
      {OPTIONS.map(({ v, title, note, Icon }) => {
        const on = choice === v;
        return (
          <button key={v} type="button" role="radio" aria-checked={on} onClick={() => pick(v)}
            className={`lift group overflow-hidden rounded-lg border bg-white text-left ${on ? 'border-ink shadow-[0_0_0_1px_rgb(var(--c-ink))]' : 'border-line'}`}>
            <div className="relative aspect-[16/9] overflow-hidden border-b border-line">
              {v === 'auto' ? (
                <div className="absolute inset-0 flex">
                  <div className="w-1/2 overflow-hidden"><div className="h-full w-[200%]"><Preview dark={false} /></div></div>
                  <div className="w-1/2 overflow-hidden"><div className="h-full w-[200%] -translate-x-1/2"><Preview dark /></div></div>
                </div>
              ) : <Preview dark={v === 'dark'} />}
              {on && (
                <span className="absolute right-2 top-2 grid h-5 w-5 animate-pop-in place-items-center rounded-full bg-ink text-white">
                  <Check className="h-3 w-3" aria-hidden />
                </span>
              )}
            </div>
            <div className="flex items-start gap-2.5 px-3.5 py-3">
              <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${on ? 'text-brand-700' : 'text-ink-500'}`} aria-hidden />
              <div>
                <p className="text-sm font-medium text-ink">{title}</p>
                <p className="text-xs text-ink-500">{note}</p>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
