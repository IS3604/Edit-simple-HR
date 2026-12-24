'use client';

import { Fragment, createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';

/*
 * Page motion (same system as the CAS dashboard).
 * The first visit to a page in a session gets the full entrance — sections rise in one
 * after another, headings appear word by word, numbers count up. Coming back to the page
 * later in the session plays a quick, quiet version. Transform / opacity only, and
 * "reduce motion" turns it off (globals.css).
 */
type Mode = 'intro' | 'quick';
const ModeCtx = createContext<Mode>('quick');

function Stage({ id, children }: { id: string; children: ReactNode }) {
  const key = `es-seen-${id}`;
  const [mode, setMode] = useState<Mode>(() => {
    if (typeof window === 'undefined') return 'intro';
    try { return sessionStorage.getItem(key) ? 'quick' : 'intro'; } catch { return 'intro'; }
  });
  useEffect(() => {
    try { sessionStorage.setItem(key, '1'); } catch { /* storage blocked */ }
    const t = setTimeout(() => setMode('quick'), 2400); // later filters / paging: quick version only
    return () => clearTimeout(t);
  }, [key]);
  return (
    <ModeCtx.Provider value={mode}>
      <div className={`stage ${mode === 'quick' ? 'quick' : ''}`} suppressHydrationWarning>{children}</div>
    </ModeCtx.Provider>
  );
}

/** Wraps each page: its direct children rise in, in order, and replay when you open another page. */
export function PageStage({ children }: { children: ReactNode }) {
  const path = usePathname() || '/';
  const id = path.split('/').slice(0, 2).join('/') || '/';
  return <Stage key={path} id={id}>{children}</Stage>;
}

/** A heading, word by word (blur → sharp). */
export function Words({ text }: { text: string }) {
  const words = text.split(' ');
  return (
    <>
      <span className="sr-only">{text}</span>
      <span aria-hidden="true">
        {words.map((w, k) => (
          <Fragment key={k}>
            {k > 0 && ' '}
            <span className="word" style={{ '--w': k } as CSSProperties}>{w}</span>
          </Fragment>
        ))}
      </span>
    </>
  );
}

/** Counts up to the value once on the first visit ("12.5" keeps its decimal; text values are shown as-is). */
export function CountUp({ value, delay = 400 }: { value: number | string; delay?: number }) {
  const mode = useContext(ModeCtx);
  const m = String(value).match(/^(\D*)(\d[\d,]*(?:\.\d+)?)(.*)$/);
  const target = m ? Number(m[2].replace(/,/g, '')) : NaN;
  const decimals = m && m[2].includes('.') ? m[2].split('.')[1].length : 0;
  const [shown, setShown] = useState<number | null>(mode === 'intro' && Number.isFinite(target) && target !== 0 ? 0 : null);
  useEffect(() => {
    if (shown === null) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(null); return; }
    let raf = 0, start = 0;
    const t0 = setTimeout(() => {
      const step = (t: number) => {
        if (!start) start = t;
        const p = Math.min(1, (t - start) / 1000);
        setShown(target * (p === 1 ? 1 : 1 - Math.pow(2, -10 * p)));
        if (p < 1) raf = requestAnimationFrame(step); else setShown(null);
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => { clearTimeout(t0); cancelAnimationFrame(raf); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  if (shown === null || !m) return <>{value}</>;
  return <>{m[1]}{shown.toLocaleString('en-IN', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })}{m[3]}</>;
}

/** Small live clock in India time; digits roll in as they change. */
export function LiveClock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    let t: ReturnType<typeof setTimeout>;
    const tick = () => { setNow(new Date()); t = setTimeout(tick, 1000 - (Date.now() % 1000)); };
    t = setTimeout(tick, 1000 - (Date.now() % 1000));
    return () => clearTimeout(t);
  }, []);
  if (!now) return <span className="clock inline-block w-[7ch]" aria-hidden>&nbsp;</span>;
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true, timeZone: 'Asia/Kolkata' })
    .formatToParts(now).map((x) => [x.type, x.value]));
  const digits = (s: string, key: string) => s.split('').map((c, k) => <span key={`${key}${k}${c}`} className="digit">{c}</span>);
  return (
    <time className="clock inline-flex items-baseline" dateTime={now.toISOString()} aria-label={`${p.hour}:${p.minute} ${p.dayPeriod ?? ''} India time`}>
      <span className="inline-flex overflow-hidden">{digits(p.hour, 'h')}</span>
      <span className="colon">:</span>
      <span className="inline-flex overflow-hidden">{digits(p.minute, 'm')}</span>
      <span className="ml-1 uppercase">{(p.dayPeriod ?? '').toLowerCase()}</span>
    </time>
  );
}
