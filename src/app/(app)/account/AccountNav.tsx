'use client';

import { useEffect, useState } from 'react';

/** Section menu that highlights the section you're reading. */
export function AccountNav({ items }: { items: { id: string; label: string }[] }) {
  const [active, setActive] = useState(items[0]?.id);
  useEffect(() => {
    const els = items.map((i) => document.getElementById(i.id)).filter(Boolean) as HTMLElement[];
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top);
      if (vis[0]) setActive(vis[0].target.id);
    }, { rootMargin: '-20% 0px -65% 0px' });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);
  const idx = Math.max(0, items.findIndex((i) => i.id === active));
  return (
    <nav aria-label="Account sections" className="relative">
      <span aria-hidden className="nav-mark absolute left-0 h-8 w-full rounded-md bg-muted" style={{ transform: `translateY(${idx * 34}px)` }}>
        <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-brand" />
      </span>
      <ul className="relative space-y-0.5">
        {items.map((i) => (
          <li key={i.id}>
            <a href={`#${i.id}`} aria-current={active === i.id ? 'true' : undefined}
              className={`block h-8 rounded-md px-3 text-[13px] leading-8 transition-colors ${active === i.id ? 'font-medium text-ink' : 'text-ink-500 hover:text-ink'}`}>
              {i.label}
            </a>
          </li>
        ))}
      </ul>
    </nav>
  );
}
