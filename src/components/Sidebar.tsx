'use client';

import Image from 'next/image';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';
import {
  CalendarCheck2, CalendarDays, CalendarRange, ClipboardCheck, Gift, LayoutDashboard, LogOut, Menu, Scale, Settings2,
  ShieldCheck, Sparkles, Users, X, Mail, type LucideIcon, } from 'lucide-react';
import type { NavGroup, NavIcon } from '@/lib/nav';
import { ROLE_LABEL, type Role } from '@/lib/types';
import { Avatar } from '@/components/ui/Avatar';
import { signOut } from '@/app/login/actions';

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

  const nav = (
    <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-2" aria-label="Main">
      {groups.map((g, gi) => (
        <div key={gi}>
          {g.label && <p className="mb-1.5 px-3 text-2xs font-medium uppercase tracking-[0.06em] text-ink-500">{g.label}</p>}
          <ul className="space-y-0.5">
            {g.items.map((item) => {
              const Icon = ICONS[item.icon];
              const active = isActive(item.href);
              return (
                <li key={item.href}>
                  <Link
                    href={item.href}
                    prefetch
                    aria-current={active ? 'page' : undefined}
                    className={`group relative flex h-9 items-center gap-2.5 rounded-md px-3 text-sm transition-colors ${
                      active ? 'bg-[#F2F0EE] font-medium text-ink' : 'text-ink-600 hover:bg-[#F7F6F5] hover:text-ink'
                    }`}
                  >
                    <Icon className={`h-4 w-4 ${active ? 'text-ink' : 'text-ink-500 group-hover:text-ink-600'}`} strokeWidth={1.75} aria-hidden />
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
    </nav>
  );

  const userBlock = (
    <div className="border-t border-line p-3">
      <Link href="/account" className={`flex items-center gap-2.5 rounded-lg p-2 transition-colors hover:bg-[#F2F0EE] ${isActive('/account') ? 'bg-[#F2F0EE]' : ''}`}>
        <Avatar name={user.name} size="sm" />
        <div className="min-w-0 flex-1 leading-tight">
          <p className="truncate text-[13px] font-medium text-ink">{user.name}</p>
          <p className="truncate text-2xs text-ink-500">{ROLE_LABEL[user.role]}</p>
        </div>
        <Settings2 className="h-4 w-4 text-ink-500" aria-label="Account settings" />
      </Link>
      <form action={signOut}>
        <button type="submit" className="mt-1 flex h-8 w-full items-center gap-2.5 rounded-lg px-2.5 text-[13px] text-ink-500 transition-colors hover:bg-[#F2F0EE] hover:text-ink">
          <LogOut className="h-4 w-4" aria-hidden /> Sign out
        </button>
      </form>
    </div>
  );

  const brand = (
    <Link href="/" className="flex h-16 items-center px-5" aria-label="EditSimple HR — home">
      <Image src="/logo.png" alt="EditSimple" width={66} height={40} priority className="h-auto w-[66px]" />
      <span aria-hidden className="mx-3 h-6 w-px bg-line" />
      <span className="text-[13px] font-medium leading-tight text-ink-600">HR Portal</span>
    </Link>
  );

  return (
    <>
      {/* Mobile top bar */}
      <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-line bg-sidebar/95 px-4 backdrop-blur lg:hidden">
        <Image src="/logo.png" alt="EditSimple" width={60} height={36} className="h-auto w-[60px]" />
        <button type="button" onClick={() => setOpen(true)} className="grid h-9 w-9 place-items-center rounded-lg text-ink-600 hover:bg-[#F2F0EE]" aria-label="Open menu">
          <Menu className="h-5 w-5" />
        </button>
      </header>

      {/* Mobile drawer */}
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" role="dialog" aria-modal="true">
          <div className="absolute inset-0 bg-ink/30 backdrop-blur-[2px]" onClick={() => setOpen(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-72 animate-pop-in flex-col bg-sidebar shadow-pop">
            <div className="flex items-center justify-between pr-3">
              {brand}
              <button type="button" onClick={() => setOpen(false)} className="grid h-9 w-9 place-items-center rounded-lg text-ink-500 hover:bg-[#F2F0EE]" aria-label="Close menu">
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
