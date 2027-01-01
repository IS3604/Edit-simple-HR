import { CalendarCheck2, CalendarHeart, Home, Plane, Timer } from 'lucide-react';
import Link from 'next/link';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { buildApplyContext, fetchApplyBasics } from '@/lib/apply-context';
import { REQUEST_COLUMNS, type LeaveOverview, type LeaveRequest } from '@/lib/types';
import { Card, CardHeader } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { todayIST } from '@/lib/leave-utils';
import { LeaveHistoryMenu } from '@/components/LeaveHistoryMenu';
import { historyYears, nextYearStart } from '@/lib/history-years';
import { EmptyState } from '@/components/ui/EmptyState';
import { BalanceCards } from '@/components/BalanceCards';
import { RequestList, StatusPill } from '@/components/RequestList';
import { Segmented } from '@/components/ui/Segmented';
import { CountUp } from '@/components/motion';
import { days as fmtDays } from '@/lib/format';
import { LEAVE_LABEL, CATEGORY_LABEL } from '@/lib/types';
import { CancelButton } from '@/components/CancelButton';
import { ApplyDialog } from './ApplyDialog';

export const metadata = { title: 'My leave' };

export default async function MyLeavePage({ searchParams }: { searchParams: Promise<{ show?: string }> }) {
  const show = ((await searchParams).show ?? 'all') as 'all' | 'upcoming' | 'past';
  const me = await requireProfile(['employee', 'admin']);
  const emp = me.employee;

  if (!emp) {
    return (
      <>
        <PageHeader title="My leave" />
        <Card><EmptyState icon={CalendarCheck2} title="Your account isn’t set up yet" description="Ask HR to link your login to your employee record." /></Card>
      </>
    );
  }

  const supabase = await createClient();
  const [{ data: ov }, { data: reqs }, basics] = await Promise.all([
    supabase.from('leave_overview').select('*').eq('employee_id', emp.id).maybeSingle(),
    supabase.from('leave_requests').select(REQUEST_COLUMNS).eq('employee_id', emp.id).order('start_date', { ascending: false }).limit(100),
    fetchApplyBasics(),
  ]);
  const overview = ov as LeaveOverview | null;
  const requests = (reqs ?? []) as unknown as LeaveRequest[];
  const ctx = buildApplyContext(overview, basics);
  const today = ctx.today;

  const year = today.slice(0, 4);
  const thisYear = requests.filter((r) => r.status === 'approved' && r.start_date.startsWith(year));
  const leaveDays = thisYear.filter((r) => r.leave_type !== 'wfh').reduce((n, r) => n + Number(r.days), 0);
  const wfhDays = thisYear.filter((r) => r.leave_type === 'wfh').reduce((n, r) => n + Number(r.days), 0);
  const pendingN = requests.filter((r) => r.status === 'pending').length;
  const upcoming = requests.filter((r) => r.end_date >= today && (r.status === 'approved' || r.status === 'pending'))
    .sort((a, b) => a.start_date.localeCompare(b.start_date));
  const next = upcoming[0];
  const inDays = next ? Math.round((Date.parse(`${next.start_date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000) : 0;
  const shown = show === 'upcoming' ? upcoming : show === 'past' ? requests.filter((r) => r.end_date < today || r.status === 'rejected' || r.status === 'cancelled') : requests;
  const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { timeZone: 'UTC', ...o });
  const canCancel = (r: LeaveRequest) => r.status === 'pending' || (r.status === 'approved' && (r.start_date > today || (r.leave_type === 'wfh' && r.start_date === today)));

  return (
    <>
      <PageHeader
        eyebrow={<>{fmt(today, { weekday: 'long', day: 'numeric', month: 'long' })}<span className="text-ink-500" aria-hidden>·</span>{CATEGORY_LABEL[emp.category]}</>}
        title="My leave"
        description="Your balances, what’s coming up and every request you’ve made."
        actions={<>
          <LeaveHistoryMenu years={historyYears(emp.joining_date, todayIST(), requests.some((r) => r.end_date >= nextYearStart(todayIST()) && (r.status === 'approved' || r.status === 'pending')))} />
          <ApplyDialog ctx={ctx} disabled={emp.status !== 'active'} />
        </>}
      />

      <div className="stagger mb-6 grid gap-4 lg:grid-cols-3">
        {/* Up next */}
        <div className="upnext relative overflow-hidden rounded-xl border border-line bg-white p-5 shadow-card lg:col-span-2">
          <p className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.06em] text-ink-500"><Plane className="h-3.5 w-3.5 text-brand-600" aria-hidden />Up next</p>
          {next ? (
            <div className="mt-3 flex flex-wrap items-center gap-5">
              <div className="grid h-[74px] w-[74px] shrink-0 place-items-center rounded-2xl bg-gradient-to-br from-brand-500 to-brand-700 text-center text-white shadow-[0_10px_24px_-10px_rgb(var(--c-brand)/.7)]">
                <div className="leading-none">
                  <div className="num text-[28px] font-semibold">{inDays <= 0 ? <Timer className="mx-auto h-7 w-7" aria-hidden /> : <CountUp value={inDays} />}</div>
                  <div className="mt-1 text-[10px] font-semibold uppercase tracking-wider text-white/85">{inDays <= 0 ? 'now' : inDays === 1 ? 'day to go' : 'days to go'}</div>
                </div>
              </div>
              <div className="min-w-0 flex-1">
                <p className="text-lg font-semibold tracking-tight text-ink">{LEAVE_LABEL[next.leave_type]} · {fmtDays(next.days)} {Number(next.days) === 1 ? 'day' : 'days'}</p>
                <p className="mt-0.5 text-[13.5px] text-ink-600">
                  {fmt(next.start_date, { weekday: 'short', day: 'numeric', month: 'short' })}
                  {next.end_date !== next.start_date && <> → {fmt(next.end_date, { weekday: 'short', day: 'numeric', month: 'short' })}</>}
                  {next.reason && <span className="text-ink-500"> · {next.reason}</span>}
                </p>
                <div className="mt-2 flex items-center gap-2"><StatusPill status={next.status} />{upcoming.length > 1 && <Link href="/leave?show=upcoming" scroll={false} className="text-xs font-medium text-brand-700 hover:underline">+{upcoming.length - 1} more planned</Link>}</div>
              </div>
            </div>
          ) : (
            <div className="mt-3 flex flex-wrap items-center gap-4">
              <span className="float-y grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-700"><CalendarHeart className="h-6 w-6" aria-hidden /></span>
              <div className="min-w-0 flex-1">
                <p className="text-base font-semibold text-ink">Nothing planned yet</p>
                <p className="text-[13.5px] text-ink-600">{overview ? <>You have <strong className="font-semibold text-ink">{fmtDays(overview.casual)} CL</strong> and <strong className="font-semibold text-ink">{fmtDays(overview.earned)} EL</strong> to use. Time for a break?</> : 'Plan your next break.'}</p>
              </div>
            </div>
          )}
        </div>
        {/* Year at a glance */}
        <div className="rounded-xl border border-line bg-white p-5 shadow-card">
          <p className="text-xs font-semibold uppercase tracking-[0.06em] text-ink-500">{year} so far</p>
          <dl className="mt-3 space-y-3">
            <div className="flex items-center justify-between"><dt className="flex items-center gap-2 text-[13px] text-ink-600"><CalendarCheck2 className="h-4 w-4 text-brand-600" aria-hidden />Leave taken</dt><dd className="num text-[15px] font-semibold text-ink"><CountUp value={fmtDays(leaveDays)} /> <span className="text-xs font-normal text-ink-500">{leaveDays === 1 ? 'day' : 'days'}</span></dd></div>
            <div className="flex items-center justify-between"><dt className="flex items-center gap-2 text-[13px] text-ink-600"><Home className="h-4 w-4 text-sky-600" aria-hidden />Worked from home</dt><dd className="num text-[15px] font-semibold text-ink"><CountUp value={fmtDays(wfhDays)} /> <span className="text-xs font-normal text-ink-500">{wfhDays === 1 ? 'day' : 'days'}</span></dd></div>
            <div className="flex items-center justify-between"><dt className="flex items-center gap-2 text-[13px] text-ink-600"><Timer className="h-4 w-4 text-amber-600" aria-hidden />Waiting for HR</dt><dd className="num text-[15px] font-semibold text-ink"><CountUp value={pendingN} /> <span className="text-xs font-normal text-ink-500">{pendingN === 1 ? 'request' : 'requests'}</span></dd></div>
          </dl>
        </div>
      </div>

      {overview && <BalanceCards row={overview} />}

      <Card className="mt-6 overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-5 py-3.5">
          <div>
            <h2 className="text-[15px] font-semibold text-ink">Requests</h2>
            <p className="text-xs text-ink-500">Cancel a pending request, approved leave that hasn’t started, or WFH up to the day itself.</p>
          </div>
          <Segmented label="Show" size="sm" active={show} items={[
            { key: 'all', label: 'All', href: '/leave', count: requests.length },
            { key: 'upcoming', label: 'Upcoming', href: '/leave?show=upcoming', count: upcoming.length },
            { key: 'past', label: 'Past', href: '/leave?show=past' },
          ]} />
        </div>
        <RequestList
          rows={shown}
          groupByMonth
          empty={show === 'upcoming' ? 'Nothing coming up' : 'No requests yet'}
          emptyDescription={show === 'all' ? 'Use “Apply for leave / WFH” to make your first request.' : undefined}
          action={(r) => (canCancel(r) ? <CancelButton id={r.id} approved={r.status === 'approved'} /> : null)}
        />
      </Card>
    </>
  );
}
