import Link from 'next/link';

export type Segment = { key: string; label: string; href: string; count?: number; dot?: boolean };

/** Pill tabs that are plain links (work without JS, keep URL state). */
export function Segmented({ items, active, label, size = 'md' }: { items: Segment[]; active: string; label: string; size?: 'sm' | 'md' }) {
  const pad = size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3 py-1.5 text-[13px]';
  return (
    <nav aria-label={label} className="seg inline-flex max-w-full flex-wrap items-center gap-0.5 rounded-xl border border-line bg-white p-1 shadow-xs">
      {items.map((it) => {
        const on = it.key === active;
        return (
          <Link key={it.key} href={it.href} scroll={false} aria-current={on ? 'page' : undefined}
            className={`seg-item inline-flex items-center gap-1.5 rounded-lg font-medium transition-all ${pad} ${on ? 'is-on' : 'text-ink-500 hover:bg-subtle hover:text-ink'}`}>
            {it.dot && <span className="h-1.5 w-1.5 rounded-full bg-brand-600" aria-hidden />}
            {it.label}
            {it.count !== undefined && (
              <span className={`num rounded-full px-1.5 py-px text-[10.5px] font-semibold ${on ? 'bg-white/20 text-current' : 'bg-line-soft text-ink-500'}`}>{it.count}</span>
            )}
          </Link>
        );
      })}
    </nav>
  );
}
