import Link from 'next/link';
import { CalendarDays, ChevronLeft, ChevronRight, PartyPopper, Sofa, Sun } from 'lucide-react';
import { CountUp } from '@/components/motion';
import { EmptyState } from '@/components/ui/EmptyState';
import { CardHeader } from '@/components/ui/Card';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { todayIST } from '@/lib/leave-utils';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { AddHolidayForm, DeleteHolidayButton, TemplateHolidays, WeekendForm } from './HolidayForms';
import { holidayTemplate } from '@/lib/holiday-templates';

export const metadata = { title: 'Holidays' };

const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export default async function HolidaysPage({ searchParams }: { searchParams: Promise<{ year?: string }> }) {
  const me = await requireProfile();
  const sp = await searchParams;
  const thisYear = Number(todayIST().slice(0, 4));
  const year = Number(sp.year) >= 2000 && Number(sp.year) <= 2100 ? Number(sp.year) : thisYear;

  const supabase = await createClient();
  const [{ data: hols }, { data: settings }] = await Promise.all([
    supabase.from('holidays').select('id, holiday_date, name')
      .gte('holiday_date', `${year}-01-01`).lte('holiday_date', `${year}-12-31`).order('holiday_date'),
    supabase.from('app_settings').select('weekend_days').eq('id', 1).single(),
  ]);
  const weekend = ((settings?.weekend_days as number[]) ?? [0, 6]);
  const isSuper = me.role === 'superadmin';
  const tpl = holidayTemplate(year);

  const today = todayIST();
  const list = (hols ?? []) as { id: string; holiday_date: string; name: string }[];
  const dt = (iso: string) => new Date(`${iso}T00:00:00Z`);
  const dow = (iso: string) => dt(iso).getUTCDay();
  const shift = (iso: string, n: number) => { const x = dt(iso); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
  const dates = new Set(list.map((h) => h.holiday_date));
  const off = (iso: string) => weekend.includes(dow(iso)) || dates.has(iso);
  // A holiday on a working day that touches a weekend (or another holiday) makes a long weekend.
  const longRun = (iso: string) => {
    if (weekend.includes(dow(iso))) return 0;
    let a = iso, b = iso;
    while (off(shift(a, -1))) a = shift(a, -1);
    while (off(shift(b, 1))) b = shift(b, 1);
    const len = Math.round((dt(b).getTime() - dt(a).getTime()) / 86_400_000) + 1;
    return len >= 3 ? len : 0;
  };
  const upcoming = list.filter((h) => h.holiday_date >= today);
  const next = upcoming[0];
  const inDays = next ? Math.round((dt(next.holiday_date).getTime() - dt(today).getTime()) / 86_400_000) : 0;
  const longs = list.filter((h) => longRun(h.holiday_date) && h.holiday_date >= (year === thisYear ? today : `${year}-01-01`));
  const onWeekend = list.filter((h) => weekend.includes(dow(h.holiday_date))).length;
  const months = Array.from({ length: 12 }, (_, m) => list.filter((h) => Number(h.holiday_date.slice(5, 7)) === m + 1));
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => dt(iso).toLocaleDateString('en-IN', { timeZone: 'UTC', ...o });
  const curMonth = year === thisYear ? Number(today.slice(5, 7)) - 1 : -1;

  return (
    <>
      <PageHeader
        eyebrow={<><span className="h-1.5 w-1.5 rounded-full bg-brand-600" aria-hidden />Company calendar</>}
        title="Holidays"
        description={`Non-working days: ${weekend.map((d) => DAY_NAMES[d]).join(', ') || 'none'}, plus the holidays below.`}
        actions={
          <div className="inline-flex items-center rounded-xl border border-line bg-white p-1 shadow-xs">
            <Link href={`/holidays?year=${year - 1}`} scroll={false} className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 transition-colors hover:bg-subtle hover:text-ink" aria-label={`${year - 1}`}><ChevronLeft className="h-4 w-4" /></Link>
            <span className="num min-w-[64px] text-center text-sm font-semibold text-ink">{year}</span>
            <Link href={`/holidays?year=${year + 1}`} scroll={false} className="grid h-8 w-8 place-items-center rounded-lg text-ink-500 transition-colors hover:bg-subtle hover:text-ink" aria-label={`${year + 1}`}><ChevronRight className="h-4 w-4" /></Link>
          </div>
        }
      />

      <div className="stagger mb-6 grid gap-4 lg:grid-cols-3">
        <div className="hol-hero relative overflow-hidden rounded-xl border border-line bg-white p-5 shadow-card lg:col-span-2">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink-500"><PartyPopper className="h-3.5 w-3.5 text-brand-600" aria-hidden />{next ? 'Next holiday' : year < thisYear ? `${year} is over` : 'No more holidays'}</p>
          {next ? (
            <div className="mt-3 flex flex-wrap items-center gap-5">
              <div className="w-[74px] shrink-0 overflow-hidden rounded-2xl bg-white text-center shadow-[0_10px_24px_-12px_rgb(var(--c-brand)/.6)] ring-1 ring-line">
                <div className="bg-gradient-to-br from-brand-500 to-brand-700 py-1 text-[11px] font-semibold uppercase tracking-wider text-white">{fmt(next.holiday_date, { month: 'short' })}</div>
                <div className="num py-1.5 text-[28px] font-semibold leading-none text-ink">{dt(next.holiday_date).getUTCDate()}</div>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-xl font-semibold tracking-tight text-ink">{next.name}</p>
                <p className="mt-0.5 text-[13.5px] text-ink-600">
                  {fmt(next.holiday_date, { weekday: 'long' })} · {inDays === 0 ? <strong className="font-semibold text-brand-700">today</strong> : inDays === 1 ? 'tomorrow' : <>in <strong className="num font-semibold text-ink"><CountUp value={inDays} /></strong> days</>}
                </p>
                {longRun(next.holiday_date) > 0 && <p className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-800"><Sofa className="h-3.5 w-3.5" aria-hidden />{longRun(next.holiday_date)}-day long weekend</p>}
              </div>
            </div>
          ) : (
            <p className="mt-3 text-[13.5px] text-ink-600">{list.length ? 'Every holiday this year has passed.' : `No holidays added for ${year} yet.`}{year <= thisYear && <> See <Link href={`/holidays?year=${year + 1}`} className="font-medium text-brand-700 hover:underline">{year + 1}</Link>.</>}</p>
          )}
          {/* year strip */}
          <div className="mt-5 grid grid-cols-12 gap-1" aria-label={`Holidays per month in ${year}`}>
            {months.map((m, i) => (
              <a key={i} href={m.length ? `#m-${i + 1}` : undefined} title={m.map((h) => h.name).join(', ') || undefined}
                className={`group flex flex-col items-center gap-1 rounded-md py-1 ${m.length ? 'hover:bg-subtle' : 'pointer-events-none'}`}>
                <span className="flex h-4 items-end gap-0.5" aria-hidden>
                  {m.length ? m.map((h) => <span key={h.id} className={`h-1.5 w-1.5 rounded-full ${h.holiday_date < today ? 'bg-ink-300' : 'bg-brand-600'}`} />) : <span className="h-1 w-1 rounded-full bg-line" />}
                </span>
                <span className={`text-[10.5px] font-medium ${i === curMonth ? 'text-brand-700' : 'text-ink-500'}`}>{new Date(Date.UTC(year, i, 1)).toLocaleString('en-IN', { month: 'narrow', timeZone: 'UTC' })}</span>
              </a>
            ))}
          </div>
        </div>
        <div className="rounded-xl border border-line bg-white p-5 shadow-card">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-500">{year} at a glance</p>
          <dl className="mt-3 space-y-3">
            <div className="flex items-center justify-between"><dt className="flex items-center gap-2 text-[13px] text-ink-600"><CalendarDays className="h-4 w-4 text-brand-600" aria-hidden />Holidays</dt><dd className="num text-[15px] font-semibold text-ink"><CountUp value={list.length} /></dd></div>
            <div className="flex items-center justify-between"><dt className="flex items-center gap-2 text-[13px] text-ink-600"><PartyPopper className="h-4 w-4 text-violet-700" aria-hidden />Still to come</dt><dd className="num text-[15px] font-semibold text-ink"><CountUp value={upcoming.length} /></dd></div>
            <div className="flex items-center justify-between"><dt className="flex items-center gap-2 text-[13px] text-ink-600"><Sofa className="h-4 w-4 text-emerald-600" aria-hidden />Long weekends ahead</dt><dd className="num text-[15px] font-semibold text-ink"><CountUp value={longs.length} /></dd></div>
            <div className="flex items-center justify-between"><dt className="flex items-center gap-2 text-[13px] text-ink-600"><Sun className="h-4 w-4 text-amber-600" aria-hidden />Fall on a weekend</dt><dd className="num text-[15px] font-semibold text-ink"><CountUp value={onWeekend} /></dd></div>
          </dl>
        </div>
      </div>

      <div className="grid gap-6 lg:grid-cols-5">
        <Card className={`min-w-0 overflow-hidden ${isSuper ? 'lg:col-span-3' : 'lg:col-span-5'}`}>
          <CardHeader title={`${year} holidays`} description={`${list.length} day${list.length === 1 ? '' : 's'} · tap a month above to jump`} />
          {list.length === 0 ? (
            <EmptyState icon={CalendarDays} title={`No holidays added for ${year}`} description={isSuper ? 'Use Quick add to pick from the official list.' : undefined} />
          ) : (
            <div>
              {months.map((m, i) => m.length > 0 && (
                <section key={i} id={`m-${i + 1}`} className="scroll-mt-6" aria-label={new Date(Date.UTC(year, i, 1)).toLocaleString('en-IN', { month: 'long', timeZone: 'UTC' })}>
                  <h3 className="border-b border-line-soft bg-subtle/80 px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-500">
                    {new Date(Date.UTC(year, i, 1)).toLocaleString('en-IN', { month: 'long', timeZone: 'UTC' })}
                  </h3>
                  <ul className="rows divide-y divide-line-soft">
                    {m.map((h) => {
                      const past = h.holiday_date < today;
                      const isNext = next?.id === h.id;
                      const run = longRun(h.holiday_date);
                      const wknd = weekend.includes(dow(h.holiday_date));
                      return (
                        <li key={h.id} className={`group relative flex items-center justify-between gap-4 px-5 py-3 text-sm transition-colors hover:bg-subtle/60 ${past ? 'hol-past' : ''} ${isNext ? 'bg-brand-50/50' : ''}`}>
                          {isNext && <span className="absolute inset-y-2 left-0 w-[3px] rounded-r bg-brand-600" aria-hidden />}
                          <div className="flex min-w-0 items-center gap-3.5">
                            <div className="w-11 shrink-0 overflow-hidden rounded-lg bg-white text-center leading-none shadow-xs ring-1 ring-line">
                              <span className={`block py-0.5 text-[9.5px] font-semibold uppercase tracking-wider ${past ? 'bg-line-soft text-ink-600' : 'bg-gradient-to-br from-brand-500 to-brand-700 text-white'}`}>{fmt(h.holiday_date, { weekday: 'short' })}</span>
                              <span className="num block py-1.5 text-base font-semibold text-ink">{dt(h.holiday_date).getUTCDate()}</span>
                            </div>
                            <div className="min-w-0">
                              <p className={`truncate font-medium ${past ? 'text-ink-600' : 'text-ink'}`}>{h.name}</p>
                              <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-500">
                                {fmt(h.holiday_date, { weekday: 'long', day: 'numeric', month: 'short' })}
                                {isNext && <span className="rounded-full bg-brand-600 px-1.5 py-px text-[10.5px] font-semibold text-white">Next</span>}
                                {run > 0 && !past && <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-1.5 py-px text-[10.5px] font-medium text-emerald-800"><Sofa className="h-3 w-3" aria-hidden />{run}-day weekend</span>}
                                {wknd && <span className="rounded-full bg-line-soft px-1.5 py-px text-[10.5px] font-medium text-ink-600">On a weekend</span>}
                              </p>
                            </div>
                          </div>
                          {isSuper && <DeleteHolidayButton id={h.id} />}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </Card>
        {isSuper && (
          <div className="min-w-0 space-y-6 lg:sticky lg:top-6 lg:col-span-2">
            <Card className="overflow-hidden">
              <CardHeader title={`Quick add · ${year}`} description="Pick from the ready-made list" />
              <div className="p-5"><TemplateHolidays year={year} list={tpl.list} full={tpl.full} taken={(hols ?? []).map((h) => h.holiday_date as string)} weekend={weekend} /></div>
            </Card>
            <Card className="overflow-hidden">
              <CardHeader title="Add holiday" />
              <div className="p-5"><AddHolidayForm /></div>
            </Card>
            <Card className="overflow-hidden">
              <CardHeader title="Weekend days" description="Not counted as leave. Doesn’t change approved requests." />
              <div className="p-5"><WeekendForm current={weekend} /></div>
            </Card>
          </div>
        )}
      </div>
    </>
  );
}
