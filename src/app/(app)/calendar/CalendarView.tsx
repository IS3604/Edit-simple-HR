'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, type CSSProperties } from 'react';
import { CalendarDays, ChevronLeft, ChevronRight, Home, LayoutGrid, List, PartyPopper, Plane, Sun, Users } from 'lucide-react';
import { CountUp, Words } from '@/components/motion';
import { Avatar } from '@/components/ui/Avatar';

export type Kind = 'casual' | 'earned' | 'wfh' | 'leave' | 'unpaid';
export type Entry = { employee_id: string | null; full_name: string; leave_type: Kind; start_date: string; end_date: string; half_day: boolean; half_day_session: string | null };

const KIND: Record<Kind, { label: string; badge: string; ring: string; dot: string }> = {
  casual: { label: 'Casual leave', badge: 'bg-brand-50 text-brand-700', ring: 'ring-brand', dot: 'bg-brand' },
  earned: { label: 'Earned leave', badge: 'bg-violet-50 text-violet-700', ring: 'ring-violet-500', dot: 'bg-violet-500' },
  leave: { label: 'On leave', badge: 'bg-brand-50 text-brand-700', ring: 'ring-brand', dot: 'bg-brand' },
  unpaid: { label: 'Unpaid leave', badge: 'bg-rose-50 text-rose-700', ring: 'ring-rose-500', dot: 'bg-rose-500' },
  wfh: { label: 'Working from home', badge: 'bg-sky-50 text-sky-800', ring: 'ring-sky-500', dot: 'bg-sky-500' },
};
const SHORT: Record<Kind, string> = { casual: 'CL', earned: 'EL', leave: 'Leave', wfh: 'WFH', unpaid: 'Unpaid' };
const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const parse = (iso: string) => new Date(`${iso}T00:00:00Z`);
const dm = (iso: string) => `${parse(iso).getUTCDate()} ${parse(iso).toLocaleString('en-IN', { month: 'short', timeZone: 'UTC' })}`;
type Filter = 'all' | 'leave' | 'wfh';

/** Small segmented control with a sliding highlight. */
function Segmented<T extends string>({ value, onChange, options, label }: {
  value: T; onChange: (v: T) => void; options: { v: T; label: string; icon?: typeof List }[]; label: string;
}) {
  const i = Math.max(0, options.findIndex((o) => o.v === value));
  return (
    <div role="radiogroup" aria-label={label} className="relative inline-grid rounded-lg bg-muted p-0.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
      <span aria-hidden className="absolute inset-y-0.5 left-0.5 rounded-md bg-white shadow-xs transition-transform duration-300 ease-[cubic-bezier(.16,1,.3,1)]"
        style={{ width: `calc((100% - 4px) / ${options.length})`, transform: `translateX(${i * 100}%)` }} />
      {options.map((o) => (
        <button key={o.v} type="button" role="radio" aria-checked={o.v === value} onClick={() => onChange(o.v)}
          className={`relative z-10 inline-flex h-8 items-center justify-center gap-1.5 rounded-md px-3 text-[13px] font-medium transition-colors ${o.v === value ? 'text-ink' : 'text-ink-500 hover:text-ink'}`}>
          {o.icon && <o.icon className="h-3.5 w-3.5" aria-hidden />}{o.label}
        </button>
      ))}
    </div>
  );
}

export function CalendarView({
  month, today, days, entries, holidays, weekend, staff, prevHref, nextHref, isCurrentMonth,
}: {
  month: string; today: string; days: string[]; entries: Entry[]; holidays: Record<string, string>; weekend: number[];
  staff: boolean; prevHref: string; nextHref: string; isCurrentMonth: boolean;
}) {
  const [filter, setFilter] = useState<Filter>('all');
  const [view, setView] = useState<'month' | 'list'>('month');
  const [dir, setDir] = useState<'next' | 'prev' | ''>('');
  useEffect(() => {
    // Slide the month in from the side you moved towards.
    try {
      const last = sessionStorage.getItem('es-cal-month');
      setDir(last && last !== month ? (last < month ? 'next' : 'prev') : '');
      sessionStorage.setItem('es-cal-month', month);
    } catch { /* storage blocked */ }
  }, [month]);

  const inMonth = (d: string) => d.slice(0, 7) === month;
  const isOff = (d: string) => weekend.includes(parse(d).getUTCDay()) || !!holidays[d];
  const keep = (e: Entry) => filter === 'all' || (filter === 'wfh' ? e.leave_type === 'wfh' : e.leave_type !== 'wfh');
  const onDay = useMemo(() => {
    const map: Record<string, Entry[]> = {};
    for (const d of days) {
      map[d] = isOff(d) ? [] : entries.filter((e) => e.start_date <= d && e.end_date >= d)
        .sort((a, b) => (a.leave_type === 'wfh' ? 1 : 0) - (b.leave_type === 'wfh' ? 1 : 0) || a.full_name.localeCompare(b.full_name));
    }
    return map;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [days, entries, holidays, weekend]);
  const shown = (d: string) => (onDay[d] ?? []).filter(keep);

  const [selected, setSelected] = useState<string>(isCurrentMonth ? today : days.find((d) => inMonth(d) && !isOff(d)) ?? days[0]);

  // Month numbers (working days in this month only)
  const monthDays = days.filter(inMonth);
  const personDays = (k: (e: Entry) => boolean) => monthDays.reduce((n, d) => n + onDay[d].filter(k).reduce((s, e) => s + (e.half_day ? 0.5 : 1), 0), 0);
  const leaveDays = personDays((e) => e.leave_type !== 'wfh');
  const wfhDays = personDays((e) => e.leave_type === 'wfh');
  const peopleAway = new Set(monthDays.flatMap((d) => onDay[d].filter((e) => e.leave_type !== 'wfh').map((e) => e.employee_id ?? e.full_name))).size;
  const busiest = monthDays.reduce<{ d: string; n: number } | null>((best, d) => {
    const n = onDay[d].filter((e) => e.leave_type !== 'wfh').length;
    return n > (best?.n ?? 0) ? { d, n } : best;
  }, null);
  const peak = Math.max(1, ...monthDays.map((d) => shown(d).length));
  const monthHolidays = Object.entries(holidays).filter(([d]) => inMonth(d)).sort();
  const fmtN = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const title = parse(`${month}-01`).toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });

  const sel = shown(selected);
  const selDate = parse(selected);
  const listDays = monthDays.filter((d) => (!isCurrentMonth || d >= today) && (shown(d).length > 0 || holidays[d]));

  const navBtn = 'grid h-9 w-9 place-items-center rounded-md border border-line bg-white text-ink-600 transition-colors hover:bg-subtle hover:text-ink';
  const stats = [
    { icon: Users, label: 'People away', value: String(peopleAway), sub: 'at least one day this month' },
    { icon: Plane, label: 'Leave days', value: fmtN(leaveDays), sub: 'all types, working days' },
    { icon: Home, label: 'WFH days', value: fmtN(wfhDays), sub: 'approved' },
    busiest
      ? { icon: CalendarDays, label: 'Busiest day', value: dm(busiest.d), sub: `${busiest.n} on leave` }
      : { icon: PartyPopper, label: 'Holidays', value: String(monthHolidays.length), sub: 'this month' },
  ];

  return (
    <>
      {/* Header */}
      <section className="mb-5">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <p className="eyebrow">Team calendar</p>
            <h1 className="mt-1 text-[22px] font-semibold leading-tight tracking-[-0.015em] text-ink"><Words text={title} /></h1>
            <p className="mt-1 text-[13px] text-ink-500">
              {staff ? 'Approved leave and WFH across the team.' : 'Who’s away or working from home — plan around your team.'}
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            <Link href={prevHref} scroll={false} className={navBtn} aria-label="Previous month"><ChevronLeft className="h-4 w-4" /></Link>
            {!isCurrentMonth && <Link href="/calendar" scroll={false} className="h-9 rounded-md border border-line bg-white px-3 text-[13px] font-medium leading-9 transition-colors hover:bg-subtle">Today</Link>}
            <Link href={nextHref} scroll={false} className={navBtn} aria-label="Next month"><ChevronRight className="h-4 w-4" /></Link>
          </div>
        </div>
      </section>

      <section className="mb-5 grid grid-cols-2 overflow-hidden rounded-lg border border-line bg-line sm:grid-cols-4" style={{ gap: 1 }}>
        {stats.map((s, i) => (
          <div key={s.label} className="flex items-start gap-3 bg-white px-4 py-3.5 sm:px-5">
            <span className="mt-0.5 grid h-7 w-7 shrink-0 place-items-center rounded-md bg-muted text-ink-600"><s.icon className="h-3.5 w-3.5" aria-hidden /></span>
            <div className="min-w-0">
              <p className="text-xs text-ink-500">{s.label}</p>
              <p className="num mt-0.5 text-lg font-semibold text-ink"><CountUp value={s.value} delay={250 + i * 80} /></p>
              <p className="truncate text-2xs text-ink-500">{s.sub}</p>
            </div>
          </div>
        ))}
      </section>

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented label="View" value={view} onChange={setView} options={[{ v: 'month', label: 'Month', icon: LayoutGrid }, { v: 'list', label: 'List', icon: List }]} />
        <Segmented label="Show" value={filter} onChange={setFilter} options={[{ v: 'all', label: 'Everyone' }, { v: 'leave', label: 'On leave' }, { v: 'wfh', label: 'WFH' }]} />
      </div>

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        {view === 'month' ? (
          <div className="overflow-hidden rounded-lg border border-line bg-white shadow-card">
            <div className="grid grid-cols-7 border-b border-line bg-subtle">
              {WEEKDAYS.map((w) => (
                <div key={w} className="px-2 py-2 text-center text-xs font-medium text-ink-500 sm:px-3 sm:text-left">{w}</div>
              ))}
            </div>
            <div key={month} className={`grid grid-cols-7 ${dir === 'next' ? 'cal-next' : dir === 'prev' ? 'cal-prev' : ''}`}>
              {days.map((d, idx) => {
                const date = parse(d);
                const holiday = holidays[d];
                const off = isOff(d);
                const people = shown(d);
                const away = people.filter((e) => e.leave_type !== 'wfh');
                const wfh = people.filter((e) => e.leave_type === 'wfh');
                const isToday = d === today;
                const isSel = d === selected;
                const heat = !off && inMonth(d) && people.length ? 0.05 + 0.16 * (people.length / peak) : 0;
                return (
                  <button
                    key={d}
                    type="button"
                    onClick={() => setSelected(d)}
                    aria-pressed={isSel}
                    aria-label={`${date.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' })}: ${holiday ?? (off ? 'weekend' : `${away.length} on leave, ${wfh.length} working from home`)}`}
                    style={{ '--k': Math.floor(idx / 7) + (idx % 7), ...(heat ? { backgroundColor: `rgb(var(--c-brand) / ${heat.toFixed(3)})` } : {}) } as CSSProperties}
                    className={`cal-cell group relative flex min-h-[64px] flex-col border-line p-1.5 text-left transition-[background-color,box-shadow] duration-200 sm:min-h-[112px] sm:p-2.5
                      ${idx % 7 !== 6 ? 'border-r' : ''} ${idx < days.length - 7 ? 'border-b' : ''}
                      ${holiday ? 'bg-amber-50' : off ? 'hatch' : heat ? '' : 'bg-white hover:bg-subtle'}
                      ${!inMonth(d) ? 'text-ink-500 [&_*]:!text-ink-500' : ''}
                      ${isSel ? 'z-10 shadow-[inset_0_0_0_2px_rgb(var(--c-ink))]' : 'hover:shadow-[inset_0_0_0_1px_rgb(var(--c-line-strong))]'}`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className={`grid h-6 min-w-6 place-items-center rounded-full px-1 text-xs tabular-nums transition-transform group-hover:scale-105 ${isToday ? 'bg-brand-600 font-semibold text-white' : 'font-medium text-ink'}`}>{date.getUTCDate()}</span>
                      {!off && people.length > 0 && (
                        <span className="hidden text-2xs font-semibold text-ink-700 sm:inline" title={`${away.length} on leave, ${wfh.length} WFH`}>{people.length}</span>
                      )}
                    </div>
                    {holiday && (
                      <span className="mt-1 flex items-center gap-1 truncate text-2xs font-medium text-amber-800"><PartyPopper className="h-3 w-3 shrink-0" /><span className="hidden truncate sm:inline">{holiday}</span></span>
                    )}
                    {!off && people.length > 0 && (
                      <>
                        <div className="mt-auto hidden items-center pt-2 sm:flex">
                          {people.slice(0, 3).map((e, i) => (
                            <span key={e.full_name + e.leave_type + i} style={{ '--k': i } as CSSProperties}
                              className={`cal-avatar -ml-1.5 rounded-full ring-2 first:ml-0 ${KIND[e.leave_type].ring} ${e.half_day ? 'opacity-70' : ''}`} title={`${e.full_name} · ${SHORT[e.leave_type]}${e.half_day ? ' ½' : ''}`}>
                              <Avatar name={e.full_name} size="sm" />
                            </span>
                          ))}
                          {people.length > 3 && <span className="-ml-1.5 grid h-7 w-7 place-items-center rounded-full bg-zinc-100 text-2xs font-semibold text-ink-600 ring-2 ring-white">+{people.length - 3}</span>}
                        </div>
                        <div className="mt-auto flex flex-wrap gap-0.5 pt-1 sm:hidden">
                          {people.slice(0, 6).map((e, i) => <span key={i} className={`h-1.5 w-1.5 rounded-full ${KIND[e.leave_type].dot}`} />)}
                        </div>
                      </>
                    )}
                  </button>
                );
              })}
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 border-t border-line px-4 py-2.5 text-xs text-ink-500">
              {(staff ? (['casual', 'earned', 'unpaid', 'wfh'] as Kind[]) : (['leave', 'wfh'] as Kind[])).map((k) => (
                <span key={k} className="inline-flex items-center gap-1.5"><span className={`dot ${KIND[k].dot}`} />{KIND[k].label}</span>
              ))}
              <span className="inline-flex items-center gap-1.5"><PartyPopper className="h-3 w-3 text-amber-700" />Holiday</span>
              <span className="inline-flex items-center gap-1.5"><span className="h-2.5 w-4 rounded-sm bg-brand/20" />Darker = more people away</span>
            </div>
          </div>
        ) : (
          <div key={`list-${month}-${filter}`} className="panel-in overflow-hidden rounded-lg border border-line bg-white shadow-card">
            {listDays.length === 0 ? (
              <p className="px-5 py-10 text-center text-sm text-ink-500">Nothing booked {isCurrentMonth ? 'for the rest of this month' : 'this month'}.</p>
            ) : (
              <ol className="stagger divide-y divide-line">
                {listDays.map((d) => (
                  <li key={d} className="grid gap-3 px-5 py-3.5 sm:grid-cols-[120px_1fr]">
                    <button type="button" onClick={() => { setSelected(d); }} className="text-left">
                      <p className={`text-sm font-semibold ${d === today ? 'text-brand-700' : 'text-ink'}`}>{d === today ? 'Today' : dm(d)}</p>
                      <p className="text-xs text-ink-500">{parse(d).toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' })}</p>
                    </button>
                    <div className="flex flex-wrap gap-2">
                      {holidays[d] && <span className="inline-flex items-center gap-1.5 rounded-md bg-amber-50 px-2 py-1 text-xs font-medium text-amber-900"><PartyPopper className="h-3 w-3" />{holidays[d]}</span>}
                      {shown(d).map((e, i) => (
                        <span key={e.full_name + i} className="inline-flex items-center gap-2 rounded-md border border-line bg-white py-1 pl-1 pr-2 text-xs text-ink-700">
                          <Avatar name={e.full_name} size="sm" />{e.full_name}
                          <span className={`rounded px-1.5 py-px text-2xs font-medium ${KIND[e.leave_type].badge}`}>{SHORT[e.leave_type]}{e.half_day ? ' ½' : ''}</span>
                        </span>
                      ))}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </div>
        )}

        {/* Day panel */}
        <aside className="overflow-hidden rounded-lg border border-line bg-white shadow-card lg:sticky lg:top-6">
          <div key={selected} className="panel-in">
            <div className="flex items-center justify-between border-b border-line px-5 py-4">
              <div>
                <p className="text-xs text-ink-500">{selected === today ? 'Today' : selDate.toLocaleDateString('en-IN', { weekday: 'long', timeZone: 'UTC' })}</p>
                <p className="text-lg font-semibold text-ink">{selDate.toLocaleDateString('en-IN', { day: 'numeric', month: 'long', timeZone: 'UTC' })}</p>
              </div>
              {!isOff(selected) && (
                <div className="text-right">
                  <p className="num text-lg font-semibold text-ink">{sel.length}</p>
                  <p className="text-2xs text-ink-500">{filter === 'wfh' ? 'WFH' : filter === 'leave' ? 'on leave' : 'away or WFH'}</p>
                </div>
              )}
            </div>
            {holidays[selected] ? (
              <div className="flex items-center gap-3 px-5 py-6 text-sm text-amber-900"><PartyPopper className="h-5 w-5 text-amber-600" /> {holidays[selected]} — office closed.</div>
            ) : weekend.includes(selDate.getUTCDay()) ? (
              <div className="flex items-center gap-3 px-5 py-6 text-sm text-ink-500"><Sun className="h-5 w-5 text-ink-500" /> Weekend.</div>
            ) : sel.length === 0 ? (
              <div className="px-5 py-6 text-sm text-ink-500">Everyone’s in.</div>
            ) : (
              <ul className="stagger divide-y divide-line">
                {sel.map((e, i) => {
                  const range = e.start_date === e.end_date ? null : `${dm(e.start_date)} – ${dm(e.end_date)}`;
                  const body = (
                    <div className="flex items-center gap-3 px-5 py-3">
                      <Avatar name={e.full_name} size="sm" />
                      <div className="min-w-0 flex-1 leading-tight">
                        <p className="truncate text-sm font-medium text-ink">{e.full_name}</p>
                        <p className="truncate text-xs text-ink-500">{e.half_day ? `${e.half_day_session === 'first' ? 'First' : 'Second'} half` : range ?? 'All day'}</p>
                      </div>
                      <span className={`rounded px-1.5 py-px text-xs font-medium ${KIND[e.leave_type].badge}`}>{SHORT[e.leave_type]}</span>
                    </div>
                  );
                  return <li key={e.full_name + i}>{e.employee_id ? <Link href={`/employees/${e.employee_id}`} className="block transition-colors hover:bg-subtle">{body}</Link> : body}</li>;
                })}
              </ul>
            )}
          </div>
          {monthHolidays.length > 0 && (
            <div className="border-t border-line px-5 py-4">
              <p className="eyebrow mb-2">Holidays this month</p>
              <ul className="space-y-1.5">
                {monthHolidays.map(([d, n]) => (
                  <li key={d}>
                    <button type="button" onClick={() => setSelected(d)} className="flex w-full items-center justify-between gap-2 text-left text-sm transition-colors hover:text-brand-700">
                      <span className="truncate">{n}</span><span className="shrink-0 text-xs text-ink-500">{dm(d)}</span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </aside>
      </div>
    </>
  );
}
