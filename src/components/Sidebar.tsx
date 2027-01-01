'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import {
  CalendarCheck2, CalendarDays, CalendarRange, ClipboardCheck, Gift, LayoutDashboard, LogOut, Menu, Scale, Settings2,
  ShieldCheck, Sparkles, Users, X, Mail, type LucideIcon, } from 'lucide-react';
import type { NavGroup, NavIcon } from '@/lib/nav';
import { ROLE_LABEL, type Role } from '@/lib/types';
import { Avatar } from '@/components/ui/Avatar';
import { signOut } from '@/app/login/actions';
import { Logo } from '@/components/Logo';

const ICONS: Record<NavIcon, LucideIcon> = {
  dashboard: LayoutDashboard, leave: CalendarCheck2, requests: ClipboardCheck, calendar: CalendarRange, employees: Users,
  balances: Scale, grants: Gift, holidays: CalendarDays, users: ShieldCheck, account: Settings2, assistant: Sparkles, emails: Mail,
};

type Props = {
  groups: NavGroup[];
  user: { name: string; email: string; role: Role };
  pendingCount: number;
};

export function Sidebar({ groups, user, pendingCount }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(false), [pathname]);

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));

  // Items slide in once per session; afterwards the menu just sits still.
  const [intro, setIntro] = useState(false);
  useEffect(() => {
    try { if (!sessionStorage.getItem('es-nav')) { setIntro(true); sessionStorage.setItem('es-nav', '1'); } } catch { /* storage blocked */ }
  }, []);

  // A single highlight that glides to the current page.
  const listRef = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState<{ y: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    setMark(el ? { y: el.offsetTop, h: el.offsetHeight } : null);
  }, [pathname, groups]);
  let k = 0;

  const nav = (
    <nav className={`flex-1 overflow-y-auto px-3 py-2 ${intro ? 'nav-intro' : ''}`} aria-label="Main">
      <div ref={listRef} className="relative space-y-5">
      {mark && (
        <span aria-hidden className="nav-mark pointer-events-none absolute inset-x-0 rounded-md bg-muted"
          style={{ transform: `translateY(${mark.y}px)`, height: mark.h }}>
          <span className="absolute left-0 top-2 bottom-2 w-[3px] rounded-r bg-brand" />
        </span>
      )}
      {groups.map((g, gi) => (
        <div key={gi}>
          {g.label && <p className="nav-in mb-1.5 px-3 text-2xs font-medium uppercase tracking-[0.06em] text-ink-500" style={{ '--k': k++ } as CSSProperties}>{g.label}</p>}
          <ul className="space-y-0.5">
            {g.items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = isActive(item.href);
              return (
                <li key={item.href} className="nav-in" style={{ '--k': k++ } as CSSProperties}>
                  <Link
                    href={item.href}
                    prefetch
                    aria-current={active ? 'page' : undefined}
                    className={`group relative flex h-[34px] items-center gap-2.5 rounded-md px-3 text-sm transition-colors ${
                      active ? 'font-medium text-ink' : 'text-ink-600 hover:bg-canvas hover:text-ink'
                    }`}
                  >
                    <Icon className={`nav-icon h-4 w-4 ${active ? 'text-brand-700' : 'text-ink-500 group-hover:text-ink'}`} strokeWidth={1.75} aria-hidden />
                    <span className="flex-1">{item.label}</span>
                    {item.href === '/requests' && pendingCount > 0 && (
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700">
                        <span className="ping h-1.5 w-1.5 rounded-full bg-brand" aria-hidden />{pendingCount}
                      </span>
                    )}
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
      </div>
    </nav>
  );

  const userBlock = (
    <div className="border-t border-line p-3">
      <div className={`flex items-center gap-1 rounded-lg p-1.5 transition-colors ${isActive('/account') ? 'bg-muted' : ''}`}>
        <Link href="/account" className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md p-0.5 hover:opacity-90" title="My account">
          <Avatar name={user.name} size="sm" />
          <span className="min-w-0 flex-1 leading-tight">
            <span className="block truncate text-[13px] font-medium text-ink">{user.name}</span>
            <span className="block truncate text-2xs text-ink-500">{ROLE_LABEL[user.role]}</span>
          </span>
        </Link>
        <Link href="/account" className="grid h-8 w-8 shrink-0 place-items-center rounded-md text-ink-500 transition-colors hover:bg-muted hover:text-ink" aria-label="My account" title="My account">
          <Settings2 className="h-4 w-4" />
        </Link>
        <form action={signOut}>
          <button type="submit" className="grid h-8 w-8 place-items-center rounded-md text-ink-500 transition-colors hover:bg-red-50 hover:text-red-700" aria-label="Sign out" title="Sign out">
            <LogOut className="h-4 w-4" />
          </button>
        </form>
      </div>
    </div>
  );

  const brand = (
    <Link href="/" className="flex h-[60px] shrink-0 items-center px-5" aria-label="EditSimple HR — home">
      <Logo width={66} priority />
      <span aria-hidden className="mx-3 h-6 w-px bg-line" />
      <span className="text-[13px] font-medium leading-tight text-ink-600">HR Portal</span>
    </Link>
  );

  return (
    <>
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-sidebar/95 px-4 backdrop-blur lg:hidden">
        <Logo width={60} />
        <button type="button" onClick={() => setOpen(true)} className="grid h-9 w-9 place-items-center rounded-lg text-ink-600 hover:bg-muted" aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="drawer-fade absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <aside className="drawer-in absolute inset-y-0 left-0 flex w-72 flex-col bg-sidebar shadow-pop">
            <div className="flex items-center justify-between pr-3">
              {brand}
              <button type="button" onClick={() => setOpen(false)} className="grid h-9 w-9 place-items-center rounded-lg text-ink-500 hover:bg-muted" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            {nav}
            {userBlock}
          </aside>
        </div>
      )}

      {/* Desktop */}
      <aside aria-label="Sidebar" className="sticky top-0 hidden h-screen w-60 shrink-0 flex-col border-r border-line bg-sidebar lg:flex">
        {brand}
        {nav}
        {userBlock}
      </aside>
    </>
  );
}
