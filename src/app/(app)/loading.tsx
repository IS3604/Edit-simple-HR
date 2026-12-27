'use client';

import { usePathname } from 'next/navigation';
import type { CSSProperties } from 'react';

/* One light wave runs across every block at once (shared, viewport-fixed gradient). */
const B = ({ className = '', style }: { className?: string; style?: CSSProperties }) => <div className={`sk ${/\brounded/.test(className) ? '' : 'rounded-md'} ${className}`} style={style} aria-hidden />;
const card = (i: number) => ({ className: 'sk-card overflow-hidden rounded-xl border border-line bg-white shadow-card', style: { '--i': i } as CSSProperties });

function CardHead({ w = 'w-36', action = true }: { w?: string; action?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4 border-b border-line px-5 py-4">
      <div className="space-y-2"><B className={`h-3.5 ${w}`} /><B className="h-2.5 w-52 max-w-[50vw] opacity-70" /></div>
      {action && <B className="h-3 w-16" />}
    </div>
  );
}

function Rows({ n, avatar = true }: { n: number; avatar?: boolean }) {
  return (
    <ul className="divide-y divide-line">
      {Array.from({ length: n }).map((_, i) => (
        <li key={i} className="flex items-center gap-3 px-5 py-3.5">
          {avatar && <B className="h-8 w-8 shrink-0 rounded-full" />}
          <div className="min-w-0 flex-1 space-y-2">
            <B className="h-3 w-[38%] min-w-[110px]" style={{ width: `${30 + ((i * 17) % 22)}%` }} />
            <B className="h-2.5 w-[55%] opacity-70" style={{ width: `${44 + ((i * 23) % 26)}%` }} />
          </div>
          <B className="hidden h-7 w-[132px] rounded-md sm:block" />
        </li>
      ))}
    </ul>
  );
}

function Dashboard() {
  const bars = [62, 78, 44, 90, 70, 30, 24];
  return (
    <>
      <section className="mb-6 space-y-5">
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <div className="min-w-0 space-y-3">
            <B className="h-3 w-56" />
            <B className="h-7 w-72 max-w-[80vw] rounded-lg" />
            <B className="h-3.5 w-[28rem] max-w-[85vw]" />
          </div>
          <div className="flex gap-2"><B className="h-9 w-32 rounded-md" /><B className="h-9 w-36 rounded-md" /></div>
        </div>
        <div className="grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-white shadow-card sm:grid-cols-4">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className={`sk-card space-y-3 p-4 sm:p-5 ${i ? 'border-line sm:border-l' : ''} ${i === 2 ? 'border-t sm:border-t-0' : ''} ${i === 3 ? 'border-l border-t sm:border-t-0' : ''} ${i === 1 ? 'border-l' : ''}`} style={{ '--i': i } as CSSProperties}>
              <B className="h-2.5 w-24" />
              <B className="h-7 w-14 rounded-lg" />
              <B className="h-2.5 w-20 opacity-70" />
            </div>
          ))}
        </div>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-8">
          <div {...card(4)}><CardHead /><Rows n={4} /></div>
          <div {...card(5)}>
            <CardHead w="w-40" />
            <div className="flex h-[168px] items-end gap-3 px-5 pb-5 pt-6 sm:gap-5">
              {bars.map((h, i) => (
                <div key={i} className="flex flex-1 flex-col items-center gap-2">
                  <div className="flex h-[112px] w-full items-end justify-center">
                    <B className="sk-bar w-full max-w-[44px] rounded-t-md rounded-b-sm" style={{ height: `${h}%`, '--i': i } as CSSProperties} />
                  </div>
                  <B className="h-2.5 w-7" />
                </div>
              ))}
            </div>
          </div>
        </div>
        <div className="min-w-0 space-y-6 lg:col-span-4">
          <div {...card(6)}><CardHead w="w-24" action={false} /><Rows n={3} /></div>
          <div {...card(7)}>
            <CardHead w="w-32" />
            <ul className="divide-y divide-line">
              {Array.from({ length: 4 }).map((_, i) => (
                <li key={i} className="flex items-center justify-between px-5 py-3"><B className="h-3 w-32" /><B className="h-3.5 w-6" /></li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </>
  );
}

function Page() {
  return (
    <>
      <div className="mb-6 space-y-3"><B className="h-7 w-52 rounded-lg" /><B className="h-3.5 w-80 max-w-[80vw]" /></div>
      <div {...card(1)}><CardHead w="w-40" /><Rows n={6} /></div>
    </>
  );
}

export default function Loading() {
  const path = usePathname();
  return (
    <div className="sk-in" aria-busy="true" aria-live="polite">
      <span className="sr-only">Loading…</span>
      <div className="sk-progress" aria-hidden />
      {path === '/' ? <Dashboard /> : <Page />}
    </div>
  );
}
