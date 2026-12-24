import Link from 'next/link';
import { CountUp } from '@/components/motion';

type Stat = { label: string; value: number | string; href?: string; tone?: 'default' | 'attention'; sub?: string };

/** One bordered strip of numbers (label · value · optional note), divided by thin lines. */
export function StatGroup({ title, stats }: { title?: string; stats: Stat[] }) {
  const cols = stats.length >= 4 ? 'sm:grid-cols-4' : stats.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-2';
  return (
    <section>
      {title && <h2 className="mb-2 text-[13px] font-medium text-ink-500">{title}</h2>}
      <div className={`grid grid-cols-2 overflow-hidden rounded-lg border border-line bg-line ${cols}`} style={{ gap: 1 }}>
        {stats.map((s, i) => {
          const body = (
            <>
              <p className="text-xs text-ink-500">{s.label}</p>
              <p className={`num mt-1.5 text-2xl font-semibold leading-none ${s.tone === 'attention' && Number(s.value) > 0 ? 'text-brand-700' : 'text-ink'}`}>
                <CountUp value={s.value} delay={300 + i * 80} />
              </p>
              {s.sub && <p className="mt-1.5 text-xs text-ink-500">{s.sub}</p>}
            </>
          );
          const cls = 'block bg-white px-4 py-3.5 sm:px-5 sm:py-4';
          return s.href ? (
            <Link key={s.label} href={s.href} className={`${cls} transition-colors hover:bg-[#FAF9F8]`}>{body}</Link>
          ) : (
            <div key={s.label} className={cls}>{body}</div>
          );
        })}
      </div>
    </section>
  );
}
