'use client';

import { useEffect, useState } from 'react';
import { Monitor, Moon, Sun } from 'lucide-react';
import { THEME_KEY, isNightNow, type ThemeChoice } from '@/lib/theme';

/** Switch theme now (with a soft colour transition) and tell other switches on the page. */
export function applyTheme(choice: ThemeChoice) {
  const dark = choice === 'dark' || (choice === 'auto' && isNightNow());
  const root = document.documentElement;
  root.classList.add('theme-switching');
  root.classList.toggle('dark', dark);
  root.dataset.theme = choice;
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0D1525' : '#FFFFFF');
  window.setTimeout(() => root.classList.remove('theme-switching'), 450);
  try { localStorage.setItem(THEME_KEY, choice); } catch { /* storage blocked */ }
  window.dispatchEvent(new CustomEvent('es-theme', { detail: choice }));
}

/** Current choice, kept in sync across every switch on the page. */
export function useThemeChoice(): [ThemeChoice, (c: ThemeChoice) => void] {
  const [choice, setChoice] = useState<ThemeChoice>('auto');
  useEffect(() => {
    try { setChoice((localStorage.getItem(THEME_KEY) as ThemeChoice) || 'auto'); } catch { /* storage blocked */ }
    const on = (e: Event) => setChoice((e as CustomEvent<ThemeChoice>).detail);
    window.addEventListener('es-theme', on);
    return () => window.removeEventListener('es-theme', on);
  }, []);
  return [choice, applyTheme];
}

/** Auto / Light / Dark. Auto turns the blue night theme on at 7 pm and off at 7 am (India time). */
export function ThemeSwitch() {
  const [choice, pick] = useThemeChoice();
  useEffect(() => {
    // In Auto, re-check every minute so the theme changes on its own at 7 pm / 7 am.
    const t = window.setInterval(() => {
      const c = (document.documentElement.dataset.theme as ThemeChoice) || 'auto';
      if (c === 'auto' && document.documentElement.classList.contains('dark') !== isNightNow()) applyTheme('auto');
    }, 60_000);
    return () => window.clearInterval(t);
  }, []);

  const opts: { v: ThemeChoice; label: string; Icon: typeof Sun }[] = [
    { v: 'auto', label: 'Auto: dark from 7 pm to 7 am', Icon: Monitor },
    { v: 'light', label: 'Light', Icon: Sun },
    { v: 'dark', label: 'Dark', Icon: Moon },
  ];
  const idx = opts.findIndex((o) => o.v === choice);
  return (
    <div role="radiogroup" aria-label="Theme" className="relative grid grid-cols-3 rounded-lg bg-muted p-0.5">
      <span aria-hidden className="absolute inset-y-0.5 left-0.5 w-[calc((100%-4px)/3)] rounded-md bg-white shadow-xs transition-transform duration-300 ease-[cubic-bezier(.16,1,.3,1)]"
        style={{ transform: `translateX(${idx * 100}%)` }} />
      {opts.map(({ v, label, Icon }) => (
        <button key={v} type="button" role="radio" aria-checked={choice === v} title={label} aria-label={label} onClick={() => pick(v)}
          className={`relative z-10 flex h-7 items-center justify-center gap-1 rounded-md text-2xs font-medium transition-colors ${choice === v ? 'text-ink' : 'text-ink-500 hover:text-ink'}`}>
          <Icon className="h-3.5 w-3.5" aria-hidden />{v === 'auto' ? 'Auto' : null}
        </button>
      ))}
    </div>
  );
}
