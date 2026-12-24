import { Celebrations } from '@/components/Celebrations';
import { CancelButton } from '@/components/CancelButton';
import Link from 'next/link';
import { ArrowRight, ClipboardList, Users } from 'lucide-react';
import { isStaff, requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { todayIST } from '@/lib/leave-utils';
import { formatDate } from '@/lib/format';
import { buildApplyContext, fetchApplyBasics } from '@/lib/apply-context';
import { REQUEST_COLUMNS, type HrOverview, type LeaveOverview, type LeaveRequest, type LeaveTxn } from '@/lib/types';
import { Card, CardHeader } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { PersonCell } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { EmptyState } from '@/components/ui/EmptyState';
import { BalanceCards } from '@/components/BalanceCards';
import { RequestsTable } from '@/components/RequestsTable';
import { ActivityList } from '@/components/ActivityList';
import { WeekStrip, type DayPlan } from '@/components/WeekStrip';
import type { TeamDay } from '@/components/TeamWeekStrip';
import { AvailabilityChart } from '@/components/AvailabilityChart';
import { Table, TableScroll, Td, Th, Tr } from '@/components/ui/Table';
import { CountUp } from '@/components/motion';
import { PushPrompt } from '@/components/PushPrompt';
import { DecideForm } from './requests/DecideForm';
import { EmployeeHero, StaffHero } from '@/components/DashboardHero';

export const metadata = { title: 'Dashboard' };

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

export default async function DashboardPage() {
  const me = await requireProfile();
  const firstName = (me.full_name || me.email).split(/[\s@]/)[0];
  return isStaff(me.role)
    ? <StaffDashboard firstName={firstName} myEmployeeId={me.employee?.id} isSuper={me.role === 'superadmin'} />
    : <EmployeeDashboard firstName={firstName} employeeId={me.employee?.id} active={me.employee?.status === 'active'} />;
}

const typeLabel = (t: string) => (t === 'wfh' ? 'WFH' : t === 'casual' ? 'Casual leave' : t === 'unpaid' ? 'Unpaid leave' : 'Earned leave');
const range = (r: LeaveRequest) =>
  `${formatDate(r.start_date)}${r.end_date !== r.start_date ? ` – ${formatDate(r.end_date)}` : ''}${r.half_day ? ` (${r.half_day_session} half)` : ''}`;

function greeting() {
  const h = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()));
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
const addDays = (iso: string, n: number) => { const d = new Date(`${iso}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

/* ---------------- Superadmin / Admin ---------------- */
async function StaffDashboard({ firstName, myEmployeeId, isSuper }: { firstName: string; myEmployeeId?: string; isSuper: boolean }) {
  const today = todayIST();
  const weekEndIso = addDays(today, 6);
  const supabase = await createClient();
  const [{ data: hrData }, { data: outData }, { data: pendData }, { data: hols }, { data: settings }] = await Promise.all([
    supabase.rpc('hr_overview'),
    supabase.from('leave_requests').select(REQUEST_COLUMNS).eq('status', 'approved')
      .lte('start_date', weekEndIso).gte('end_date', today).order('start_date'),
    supabase.from('leave_requests').select(REQUEST_COLUMNS).eq('status', 'pending').order('start_date', { ascending: true }).limit(6),
    supabase.from('holidays').select('holiday_date, name').gte('holiday_date', today).order('holiday_date').limit(10),
    supabase.from('app_settings').select('weekend_days').eq('id', 1).single(),
  ]);
  const hr = hrData as HrOverview | null;
  const upcoming = (outData ?? []) as unknown as LeaveRequest[];
  const pending = (pendData ?? []) as unknown as LeaveRequest[];
  const outToday = upcoming.filter((r) => r.start_date <= today);
  const later = upcoming.filter((r) => r.start_date > today);
  const totalPending = (hr?.pending_leave ?? 0) + (hr?.pending_wfh ?? 0);
  const holidays = (hols ?? []) as { holiday_date: string; name: string }[];
  const weekend = (settings?.weekend_days as number[]) ?? [0, 6];

  const teamWeek: TeamDay[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i);
    const on = upcoming.filter((r) => r.start_date <= date && r.end_date >= date);
    return {
      date,
      away: new Set(on.filter((r) => r.leave_type !== 'wfh').map((r) => r.employee_id)).size,
      wfh: new Set(on.filter((r) => r.leave_type === 'wfh').map((r) => r.employee_id)).size,
      holiday: holidays.find((h) => h.holiday_date === date)?.name,
      weekend: weekend.includes(new Date(`${date}T00:00:00Z`).getUTCDay()),
    };
  });

  const away = hr?.on_leave_today ?? 0, wfhToday = hr?.wfh_today ?? 0, total = hr?.total ?? 0;
  const inOffice = Math.max(0, total - away - wfhToday - (hr?.permanent_wfh ?? 0));
  const todayHoliday = holidays.find((h) => h.holiday_date === today);
  const summary = todayHoliday
    ? `It’s ${todayHoliday.name} — the office is closed today.`
    : `${away === 0 ? 'Nobody is' : `${away} ${away === 1 ? 'person is' : 'people are'}`} on leave and ${wfhToday} working from home today.`;
  const ask = totalPending === 0
    ? 'No requests need a decision.'
    : isSuper
      ? `${totalPending} request${totalPending === 1 ? ' needs' : 's need'} your decision.`
      : `${totalPending} request${totalPending === 1 ? ' is' : 's are'} waiting for a Superadmin.`;

  return (
    <>
      <StaffHero today={today} isSuper={isSuper} firstName={firstName} greeting={greeting()} summary={summary} ask={ask}
        totalPending={totalPending} inOffice={inOffice} away={away} wfhToday={wfhToday} permanentWfh={hr?.permanent_wfh ?? 0} />

      {isSuper && <PushPrompt />}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-8">
          <Card className="overflow-hidden">
            <CardHeader
              title="Needs a decision"
              description={totalPending ? `${totalPending} request${totalPending === 1 ? '' : 's'} · extra WFH or unpaid leave` : 'Leave within balance is approved automatically'}
              action={<Link href="/requests" className="more">All requests <ArrowRight className="h-3.5 w-3.5" /></Link>}
            />
            {pending.length === 0 ? (
              <EmptyState icon={ClipboardList} title="Nothing to decide" description="You’re all caught up." />
            ) : (
              <ul className="stagger divide-y divide-line">
                {pending.map((r) => (
                  <li key={r.id} className="px-5 py-3.5 transition-colors hover:bg-[#FAF9F8]">
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <PersonCell name={r.employee?.full_name ?? '—'} href={r.employee ? `/employees/${r.employee.id}` : undefined}
                        sub={`${typeLabel(r.leave_type)} · ${range(r)} · ${Number(r.days)} day${Number(r.days) === 1 ? '' : 's'}`} />
                      {isSuper
                        ? <DecideForm id={r.id} disabledReason={myEmployeeId && r.employee_id === myEmployeeId ? 'Needs another approver' : undefined} />
                        : <span className="text-xs text-ink-500">Awaiting Superadmin</span>}
                    </div>
                    {r.reason && <p className="mt-2 pl-[42px] text-[13px] text-ink-600">“{r.reason}”</p>}
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="overflow-hidden">
            <CardHeader title="Team availability" description="Next 7 days · approved leave and WFH"
              action={<Link href="/calendar" className="more">Calendar <ArrowRight className="h-3.5 w-3.5" /></Link>} />
            <div className="p-5">
              <AvailabilityChart days={teamWeek} today={today} headcount={Math.max(0, total - (hr?.permanent_wfh ?? 0))} />
            </div>
          </Card>

          <Card className="overflow-hidden">
            <CardHeader title="Coming up" description="Approved leave and WFH starting in the next 7 days" />
            {later.length === 0 ? (
              <p className="px-5 py-4 text-sm text-ink-500">Nothing booked for the coming week.</p>
            ) : (
              <TableScroll>
                <Table minWidth={520}>
                  <thead><tr><Th>Employee</Th><Th>Type</Th><Th>Dates</Th><Th align="right">Days</Th></tr></thead>
                  <tbody>
                    {later.map((r) => (
                      <Tr key={r.id}>
                        <Td><PersonCell name={r.employee?.full_name ?? '—'} href={r.employee ? `/employees/${r.employee.id}` : undefined} /></Td>
                        <Td><Badge tone={r.leave_type === 'wfh' ? 'neutral' : r.leave_type === 'unpaid' ? 'danger' : r.leave_type === 'casual' ? 'brand' : 'info'}>{typeLabel(r.leave_type)}</Badge></Td>
                        <Td className="text-ink-600">{range(r)}</Td>
                        <Td align="right">{Number(r.days)}</Td>
                      </Tr>
                    ))}
                  </tbody>
                </Table>
              </TableScroll>
            )}
          </Card>
        </div>

        <div className="min-w-0 space-y-6 lg:col-span-4">
          <Card className="overflow-hidden">
            <CardHeader title="Out today" description={outToday.length ? `${outToday.length} ${outToday.length === 1 ? 'person' : 'people'}` : undefined} />
            {outToday.length === 0 ? (
              <p className="px-5 py-4 text-sm text-ink-500">Everyone is in today.</p>
            ) : (
              <ul className="stagger divide-y divide-line">
                {outToday.map((r) => (
                  <li key={r.id} className="flex items-center justify-between gap-3 px-5 py-2.5">
                    <PersonCell name={r.employee?.full_name ?? '—'} href={r.employee ? `/employees/${r.employee.id}` : undefined}
                      sub={r.end_date > today ? `Back ${formatDate(addDays(r.end_date, 1))}` : r.half_day ? `${r.half_day_session === 'first' ? 'First' : 'Second'} half` : 'Today'} />
                    <span className="inline-flex items-center gap-1.5 text-xs text-ink-600">
                      <span className={`dot ${r.leave_type === 'wfh' ? 'bg-ink-300' : 'bg-brand'}`} />{typeLabel(r.leave_type)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>

          <Card className="overflow-hidden">
            <CardHeader title="Team at a glance" action={<Link href="/employees" className="more">Employees <ArrowRight className="h-3.5 w-3.5" /></Link>} />
            <ul className="divide-y divide-line text-sm">
              {[
                ['Active employees', total, '/employees'],
                ['Office / Hybrid', hr?.office ?? 0, '/employees?category=office'],
                ['Permanent WFH', hr?.permanent_wfh ?? 0, '/employees?category=permanent_wfh'],
                ['Unpaid days this month', Number(hr?.unpaid_month ?? 0), '/requests?status=approved&kind=unpaid'],
              ].map(([label, value, href]) => (
                <li key={label as string}>
                  <Link href={href as string} className="flex items-center justify-between px-5 py-2.5 transition-colors hover:bg-[#FAF9F8]">
                    <span className="text-ink-600">{label}</span>
                    <span className="num font-semibold text-ink"><CountUp value={value as number} /></span>
                  </Link>
                </li>
              ))}
            </ul>
          </Card>

          <Celebrations today={today} linkPeople />

          <Card className="overflow-hidden">
            <CardHeader title="Holidays" action={<Link href="/holidays" className="more">All <ArrowRight className="h-3.5 w-3.5" /></Link>} />
            {holidays.length === 0 ? (
              <p className="px-5 py-4 text-sm text-ink-500">No upcoming holidays.</p>
            ) : (
              <ul className="divide-y divide-line">
                {holidays.slice(0, 3).map((h) => (
                  <li key={h.holiday_date} className="flex items-center justify-between gap-3 px-5 py-2.5 text-sm">
                    <span className="text-ink">{h.name}</span>
                    <span className="text-xs text-ink-500">{formatDate(h.holiday_date)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  );
}

/* ---------------- Employee ---------------- */
async function EmployeeDashboard({ firstName, employeeId, active }: { firstName: string; employeeId?: string; active: boolean }) {
  const today = todayIST();
  if (!employeeId) {
    return (
      <>
        <PageHeader title={`Welcome, ${firstName}`} description={longDate(today)} />
        <Card><EmptyState icon={Users} title="Your account isn’t set up yet" description="Ask HR to link your login to your employee record." /></Card>
      </>
    );
  }

  const weekEnd = addDays(today, 6);
  const supabase = await createClient();
  const [{ data: ov }, { data: reqs }, { data: txns }, { data: hols }, { data: team }, { data: me }, basics] = await Promise.all([
    supabase.from('leave_overview').select('*').eq('employee_id', employeeId).maybeSingle(),
    supabase.from('leave_requests').select(REQUEST_COLUMNS).eq('employee_id', employeeId)
      .or(`status.eq.pending,end_date.gte.${today}`).neq('status', 'cancelled').neq('status', 'rejected').order('start_date').limit(8),
    supabase.from('leave_transactions').select('id, leave_type, kind, amount, balance_after, note, created_at')
      .eq('employee_id', employeeId).order('created_at', { ascending: false }).order('id', { ascending: false }).limit(4),
    supabase.from('holidays').select('id, holiday_date, name').gte('holiday_date', today).order('holiday_date').limit(10),
    supabase.rpc('team_calendar', { p_from: today, p_to: today }),
    supabase.from('employees').select('full_name').eq('id', employeeId).maybeSingle(),
    fetchApplyBasics(),
  ]);
  const overview = ov as LeaveOverview | null;
  const upcoming = (reqs ?? []) as unknown as LeaveRequest[];
  const holidays = (hols ?? []) as { id: string; holiday_date: string; name: string }[];
  const ctx = buildApplyContext(overview, basics);

  // ---- Next 7 days
  const week: DayPlan[] = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(today, i);
    const dow = new Date(`${date}T00:00:00Z`).getUTCDay();
    const hol = holidays.find((h) => h.holiday_date === date);
    if (hol) return { date, kind: 'holiday', label: hol.name };
    if (ctx.weekendDays.includes(dow)) return { date, kind: 'weekend' };
    const r = upcoming.find((x) => x.start_date <= date && x.end_date >= date);
    if (r) return { date, kind: r.status === 'pending' ? 'pending' : r.leave_type === 'wfh' ? 'wfh' : 'leave', half: r.half_day };
    return { date, kind: overview?.category === 'permanent_wfh' ? 'wfh' : 'work', label: overview?.category === 'permanent_wfh' ? 'Remote' : undefined };
  });
  const todayPlan = week[0];
  const todayText = {
    holiday: `It’s a holiday — ${todayPlan.label}. Enjoy!`,
    leave: 'You’re on leave today. Enjoy your time off.',
    wfh: overview?.category === 'permanent_wfh' ? 'Working remotely today.' : 'You’re working from home today.',
    pending: 'Today’s request is waiting for HR.',
    weekend: 'It’s the weekend — see you on Monday.',
    work: 'You’re in the office today.',
  }[todayPlan.kind];

  // ---- Summary sentence
  const fmt = (n: number) => (Number.isInteger(n) ? String(n) : n.toFixed(1));
  const cl = Number(overview?.casual ?? 0), el = Number(overview?.earned ?? 0), wfh = Number(overview?.wfh ?? 0);
  const parts = [
    cl < 0 ? `you owe ${fmt(-cl)} casual` : `${fmt(cl)} casual`,
    el < 0 ? `you owe ${fmt(-el)} earned` : `${fmt(el)} earned`,
    ...(overview?.category === 'permanent_wfh' ? [] : [wfh < 0 ? `${fmt(-wfh)} WFH owed` : `${fmt(wfh)} WFH this month`]),
  ];

  const nextHoliday = holidays.find((h) => h.holiday_date >= today);
  const inDays = nextHoliday ? daysBetween(today, nextHoliday.holiday_date) : null;
  const myName = (me?.full_name as string | undefined) ?? '';
  const teamOut = ((team ?? []) as { full_name: string; leave_type: string; half_day: boolean }[]).filter((t) => t.full_name !== myName);

  return (
    <>
      <EmployeeHero today={today} firstName={firstName} greeting={greeting()} sentence={`${todayText} You have ${parts.slice(0, -1).join(', ')}${parts.length > 1 ? ' and ' : ''}${parts[parts.length - 1]}.`}
        ctx={ctx} active={active} nextHoliday={nextHoliday ?? null} inDays={inDays} />

      <PushPrompt compact />

      {overview && <div className="mb-6"><BalanceCards row={overview} /></div>}

      <div className="grid items-start gap-6 lg:grid-cols-12">
        <div className="min-w-0 space-y-6 lg:col-span-8">
          <Card className="overflow-hidden">
            <CardHeader title="Your week" description="Office, WFH, leave and holidays for the next 7 days"
              action={<Link href="/leave" className="more">My leave <ArrowRight className="h-3.5 w-3.5" /></Link>} />
            <div className="p-4 sm:p-5"><WeekStrip days={week} today={today} /></div>
          </Card>
          <Card className="overflow-hidden">
            <CardHeader title="Pending & upcoming" action={<Link href="/leave" className="more">All requests <ArrowRight className="h-3.5 w-3.5" /></Link>} />
            <RequestsTable rows={upcoming} empty="Nothing planned yet" emptyDescription="When you book time off it’ll show up here."
              action={(r) =>
                r.status === 'pending' ? <CancelButton id={r.id} />
                : r.status === 'approved' && (r.start_date > today || (r.leave_type === 'wfh' && r.start_date === today)) ? <CancelButton id={r.id} approved />
                : null} />
          </Card>
        </div>
        <div className="min-w-0 space-y-6 lg:col-span-4">
          <Card className="overflow-hidden">
            <CardHeader title="Team today" action={<Link href="/calendar" className="more">Calendar <ArrowRight className="h-3.5 w-3.5" /></Link>} />
            {teamOut.length === 0 ? (
              <p className="px-5 py-4 text-sm text-ink-500">Everyone’s in today.</p>
            ) : (
              <ul className="stagger divide-y divide-line">
                {teamOut.slice(0, 6).map((t) => (
                  <li key={t.full_name + t.leave_type} className="flex items-center justify-between gap-3 px-5 py-2.5">
                    <PersonCell name={t.full_name} />
                    <span className="inline-flex items-center gap-1.5 text-xs text-ink-600">
                      <span className={`dot ${t.leave_type === 'wfh' ? 'bg-ink-300' : 'bg-brand'}`} />{t.leave_type === 'wfh' ? 'WFH' : 'On leave'}{t.half_day ? ' · ½' : ''}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Celebrations today={today} />
          <Card className="overflow-hidden">
            <CardHeader title="Recent activity" />
            <ActivityList rows={(txns ?? []) as LeaveTxn[]} />
          </Card>
        </div>
      </div>
    </>
  );
}
