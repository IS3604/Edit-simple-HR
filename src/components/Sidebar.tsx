'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useLayoutEffect, useRef, useState, type CSSProperties } from 'react';
import {
  CalendarCheck2, CalendarDays, CalendarRange, ChevronsUpDown, ClipboardCheck, Gift, LayoutDashboard, LogOut, Menu, Scale, Settings2,
  ShieldCheck, Sparkles, Users, X, Mail, type LucideIcon,
} from 'lucide-react';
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

function useToday() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    setNow(new Date());
    const t = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(t);
  }, []);
  return now;
}

export function Sidebar({ groups, user, pendingCount }: Props) {
  const pathname = usePathname();
  const [open, setOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  useEffect(() => { setOpen(false); setMenu(false); }, [pathname]);
  const now = useToday();

  const isActive = (href: string) => (href === '/' ? pathname === '/' : pathname === href || pathname.startsWith(`${href}/`));
  const current = groups.flatMap((g) => g.items).find((i) => isActive(i.href));

  // Items slide in once per session; afterwards the menu just sits still.
  const [intro, setIntro] = useState(false);
  useEffect(() => {
    try { if (!sessionStorage.getItem('es-nav')) { setIntro(true); sessionStorage.setItem('es-nav', '1'); } } catch { /* storage blocked */ }
  }, []);

  useEffect(() => {
    if (!menu) return;
    const close = (e: Event) => { if (!(e.target as HTMLElement).closest('[data-user-menu]')) setMenu(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') setMenu(false); };
    document.addEventListener('pointerdown', close); document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('pointerdown', close); document.removeEventListener('keydown', esc); };
  }, [menu]);

  // A single raised highlight that glides to the current page.
  const listRef = useRef<HTMLDivElement>(null);
  const [mark, setMark] = useState<{ y: number; h: number } | null>(null);
  useLayoutEffect(() => {
    const el = listRef.current?.querySelector<HTMLElement>('[aria-current="page"]');
    setMark(el ? { y: el.offsetTop, h: el.offsetHeight } : null);
  }, [pathname, groups, open]);
  let k = 0;

  const nav = (
    <nav className={`side-scroll flex-1 overflow-y-auto px-3 pb-3 ${intro ? 'nav-intro' : ''}`} aria-label="Main">
      <div ref={listRef} className="relative space-y-5">
        {mark && (
          <span aria-hidden className="nav-mark side-mark pointer-events-none absolute inset-x-0 rounded-[10px]"
            style={{ transform: `translateY(${mark.y}px)`, height: mark.h }} />
        )}
        {groups.map((g, gi) => (
          <div key={gi}>
            {g.label && (
              <p className="nav-in mb-1.5 flex items-center gap-2 px-2.5 text-[10.5px] font-semibold uppercase tracking-[0.09em] text-ink-500" style={{ '--k': k++ } as CSSProperties}>
                {g.label}<span className="h-px flex-1 bg-line-soft" aria-hidden />
              </p>
            )}
            <ul className="space-y-0.5">
              {g.items.map((item) => {
                const Icon = ICONS[item.icon];
                const active = isActive(item.href);
                const badge = item.href === '/requests' && pendingCount > 0;
                return (
                  <li key={item.href} className="nav-in" style={{ '--k': k++ } as CSSProperties}>
                    <Link
                      href={item.href}
                      prefetch
                      aria-current={active ? 'page' : undefined}
                      className={`side-link group relative flex h-10 items-center gap-3 rounded-[10px] px-2 text-[13.5px] transition-colors ${
                        active ? 'font-semibold text-ink' : 'text-ink-600 hover:bg-white/60 hover:text-ink dark:hover:bg-white/[.04]'
                      }`}
                    >
                      <span className={`side-icon grid h-7 w-7 shrink-0 place-items-center rounded-lg transition-all ${active ? 'is-on' : ''}`}>
                        <Icon className="nav-icon h-[15px] w-[15px]" strokeWidth={active ? 2 : 1.75} aria-hidden />
                      </span>
                      <span className="flex-1 truncate">{item.label}</span>
                      {badge && (
                        <span className="num inline-flex h-5 min-w-5 items-center justify-center gap-1 rounded-full bg-brand-600 px-1.5 text-[11px] font-semibold text-white shadow-[0_2px_6px_-1px_rgb(var(--c-brand)/.5)]"
                          aria-label={`${pendingCount} waiting`}>
                          {pendingCount}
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

  const today = !now ? <div className="mx-3 mb-3 h-[58px] rounded-xl border border-line-soft" aria-hidden /> : (
    <div className="mx-3 mb-3 flex items-center gap-3 rounded-xl border border-line-soft bg-white/70 px-3 py-2.5 dark:bg-white/[.03]" suppressHydrationWarning>
      <div className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-canvas text-center leading-none ring-1 ring-line-soft">
        <span className="text-[8.5px] font-semibold uppercase tracking-wide text-brand-700">{now.toLocaleString('en-IN', { month: 'short', timeZone: 'Asia/Kolkata' })}</span>
        <span className="num -mt-1 text-[15px] font-semibold text-ink">{now.toLocaleString('en-IN', { day: 'numeric', timeZone: 'Asia/Kolkata' })}</span>
      </div>
      <div className="min-w-0 leading-tight">
        <p className="text-[12.5px] font-medium text-ink">{now.toLocaleString('en-IN', { weekday: 'long', timeZone: 'Asia/Kolkata' })}</p>
        <p className="num text-[11.5px] text-ink-500">{now.toLocaleString('en-IN', { hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' })} IST</p>
      </div>
    </div>
  );

  const userBlock = (
    <div className="relative border-t border-line-soft p-3" data-user-menu>
      {menu && (
        <div className="modal-in absolute inset-x-3 bottom-[calc(100%-4px)] z-20 overflow-hidden rounded-xl border border-line bg-white p-1 shadow-pop" role="menu">
          <div className="px-3 py-2">
            <p className="truncate text-[13px] font-medium text-ink">{user.name}</p>
            <p className="truncate text-xs text-ink-500">{user.email}</p>
          </div>
          <div className="my-1 h-px bg-line-soft" />
          <Link href="/account" role="menuitem" className="flex h-9 items-center gap-2.5 rounded-lg px-3 text-[13px] text-ink-700 transition-colors hover:bg-subtle hover:text-ink">
            <Settings2 className="h-4 w-4 text-ink-500" aria-hidden /> My account
          </Link>
          <form action={signOut}>
            <button type="submit" role="menuitem" className="flex h-9 w-full items-center gap-2.5 rounded-lg px-3 text-[13px] text-ink-700 transition-colors hover:bg-red-50 hover:text-red-700">
              <LogOut className="h-4 w-4" aria-hidden /> Sign out
            </button>
          </form>
        </div>
      )}
      <button type="button" onClick={() => setMenu((m) => !m)} aria-expanded={menu} aria-haspopup="menu"
        className={`flex w-full items-center gap-2.5 rounded-xl p-2 text-left transition-colors hover:bg-white/70 dark:hover:bg-white/[.04] ${menu || isActive('/account') ? 'bg-white/70 ring-1 ring-line-soft dark:bg-white/[.04]' : ''}`}>
        <span className="relative">
          <Avatar name={user.name} size="sm" />
          <span className="absolute -bottom-0.5 -right-0.5 h-2.5 w-2.5 rounded-full border-2 border-sidebar bg-emerald-500" aria-hidden />
        </span>
        <span className="min-w-0 flex-1 leading-tight">
          <span className="block truncate text-[13px] font-semibold text-ink">{user.name}</span>
          <span className="block truncate text-[11.5px] text-ink-500">{ROLE_LABEL[user.role]}</span>
        </span>
        <ChevronsUpDown className="h-4 w-4 shrink-0 text-ink-400" aria-hidden />
        <span className="sr-only">Account menu</span>
      </button>
    </div>
  );

  const brand = (
    <Link href="/" className="flex h-[68px] shrink-0 items-center gap-3 px-5" aria-label="EditSimple HR — home">
      <Logo width={64} priority />
      <span className="rounded-md border border-line bg-white/70 px-1.5 py-0.5 text-[10.5px] font-semibold uppercase tracking-[0.08em] text-ink-600 dark:bg-white/[.04]">HR Portal</span>
    </Link>
  );

  return (
    <>
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center gap-3 border-b border-line bg-sidebar/90 px-4 backdrop-blur-md lg:hidden">
        <button type="button" onClick={() => setOpen(true)} className="grid h-9 w-9 place-items-center rounded-lg text-ink-600 hover:bg-muted" aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
        <Logo width={56} />
        {current && <span className="ml-auto truncate text-[13px] font-medium text-ink-600">{current.label}</span>}
      </header>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true" aria-label="Menu">
          <div className="drawer-fade absolute inset-0 bg-black/40 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <aside className="side-shell drawer-in absolute inset-y-0 left-0 flex w-[280px] flex-col shadow-pop">
            <div className="flex items-center justify-between pr-3">
              {brand}
              <button type="button" onClick={() => setOpen(false)} className="grid h-9 w-9 place-items-center rounded-lg text-ink-500 hover:bg-muted" aria-label="Close menu">
                <X className="h-5 w-5" />
              </button>
            </div>
            {today}
            {nav}
            {userBlock}
          </aside>
        </div>
      )}

      {/* Desktop */}
      <aside aria-label="Sidebar" className="side-shell sticky top-0 hidden h-screen w-[248px] shrink-0 flex-col border-r border-line lg:flex">
        {brand}
        {today}
        {nav}
        {userBlock}
      </aside>
    </>
  );
}
