import { CalendarClock, CheckCircle2, Hourglass, XCircle } from 'lucide-react';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { todayIST } from '@/lib/leave-utils';
import { REQUEST_COLUMNS, STATUS_LABEL, type LeaveRequest, type RequestStatus } from '@/lib/types';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { RequestList } from '@/components/RequestList';
import { StatStrip } from '@/components/ui/StatStrip';
import { Segmented } from '@/components/ui/Segmented';
import { CancelButton } from '@/components/CancelButton';
import { DecideForm } from './DecideForm';

export const metadata = { title: 'Requests' };

const STATUSES: (RequestStatus | 'all')[] = ['pending', 'approved', 'rejected', 'cancelled', 'all'];
const TAB_LABEL: Record<RequestStatus | 'all', string> = { ...STATUS_LABEL, pending: 'Needs approval', all: 'All' };
const KINDS = [
  { value: '', label: 'All types' },
  { value: 'leave', label: 'Leave' },
  { value: 'wfh', label: 'WFH' },
  { value: 'unpaid', label: 'Unpaid' },
];

export default async function RequestsPage({ searchParams }: { searchParams: Promise<{ status?: string; kind?: string }> }) {
  const me = await requireProfile(['superadmin', 'admin']);
  const sp = await searchParams;
  const status = STATUSES.includes(sp.status as RequestStatus) ? (sp.status as RequestStatus | 'all') : 'pending';
  const kind = sp.kind === 'leave' || sp.kind === 'wfh' || sp.kind === 'unpaid' ? sp.kind : '';
  const isSuper = me.role === 'superadmin';
  const today = todayIST();

  const supabase = await createClient();
  let query = supabase.from('leave_requests').select(REQUEST_COLUMNS);
  if (status !== 'all') query = query.eq('status', status);
  if (kind === 'wfh') query = query.eq('leave_type', 'wfh');
  if (kind === 'unpaid') query = query.eq('leave_type', 'unpaid');
  if (kind === 'leave') query = query.in('leave_type', ['casual', 'earned']);
  query = status === 'pending'
    ? query.order('start_date', { ascending: true })
    : query.order('start_date', { ascending: false }).limit(200);
  const monthStart = `${today.slice(0, 7)}-01`;
  const [{ data, error }, counts, monthRows] = await Promise.all([
    query,
    supabase.from('leave_requests').select('status, leave_type').eq('status', 'pending'),
    supabase.from('leave_requests').select('status, days, leave_type, start_date, end_date').gte('decided_at', `${monthStart}T00:00:00+05:30`),
  ]);
  const rows = (data ?? []) as unknown as LeaveRequest[];
  const pendingAll = (counts.data ?? []) as { status: string; leave_type: string }[];
  const decided = (monthRows.data ?? []) as { status: string; days: number; leave_type: string; start_date: string; end_date: string }[];
  const approvedMonth = decided.filter((r) => r.status === 'approved');
  const rejectedMonth = decided.filter((r) => r.status === 'rejected').length;
  const awayToday = approvedMonth.filter((r) => r.start_date <= today && r.end_date >= today).length;

  const href = (s: string, k = kind) => `/requests?status=${s}${k ? `&kind=${k}` : ''}`;
  const myEmployeeId = me.employee?.id;

  const action = (r: LeaveRequest) => {
    if (r.status === 'pending') {
      if (!isSuper) return <span className="text-xs text-ink-500">Awaiting Superadmin</span>;
      return <DecideForm id={r.id} disabledReason={myEmployeeId && r.employee_id === myEmployeeId ? 'Needs another approver' : undefined} />;
    }
    if (isSuper && r.status === 'approved' && (r.start_date > today || (r.leave_type === 'wfh' && r.start_date === today))) return <CancelButton id={r.id} approved />;
    return null;
  };

  const monthName = new Date(`${today}T00:00:00Z`).toLocaleString('en-IN', { month: 'long', timeZone: 'UTC' });
  return (
    <>
      <PageHeader
        eyebrow={<><span className="h-1.5 w-1.5 rounded-full bg-brand-600" aria-hidden />Leave &amp; WFH requests</>}
        title="Requests"
        description={isSuper
          ? 'Leave within balance is approved automatically. Requests for extra days need your decision.'
          : 'Leave within balance is approved automatically. Extra-day requests are decided by a Superadmin.'}
      />

      <StatStrip stats={[
        { label: 'Needs a decision', value: pendingAll.length, icon: <Hourglass className="h-3.5 w-3.5" />, tone: 'amber',
          note: pendingAll.length ? `${pendingAll.filter((r) => r.leave_type === 'unpaid').length} unpaid · ${pendingAll.filter((r) => r.leave_type === 'wfh').length} WFH` : 'All caught up' },
        { label: `Approved in ${monthName}`, value: approvedMonth.length, icon: <CheckCircle2 className="h-3.5 w-3.5" />, tone: 'emerald',
          note: `${approvedMonth.reduce((n, r) => n + Number(r.days), 0).toLocaleString('en-IN')} days in total` },
        { label: `Rejected in ${monthName}`, value: rejectedMonth, icon: <XCircle className="h-3.5 w-3.5" />, tone: 'red', note: rejectedMonth ? 'With a note to the employee' : 'None this month' },
        { label: 'Away today', value: awayToday, icon: <CalendarClock className="h-3.5 w-3.5" />, tone: 'sky', note: 'Approved this month, includes WFH' },
      ]} />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <Segmented label="Status" active={status}
          items={STATUSES.map((s2) => ({ key: s2, label: TAB_LABEL[s2], href: href(s2), ...(s2 === 'pending' ? { count: pendingAll.length } : {}) }))} />
        <Segmented label="Type" size="sm" active={kind || 'all'}
          items={KINDS.map((k) => ({ key: k.value || 'all', label: k.label, href: href(status, k.value) }))} />
      </div>

      <Card className="overflow-hidden">
        {error ? (
          <p className="p-6 text-sm text-red-600">Could not load requests. Refresh to try again.</p>
        ) : (
          <RequestList
            rows={rows}
            showEmployee
            groupByMonth={status !== 'pending'}
            empty={status === 'pending' ? 'All caught up' : 'No requests found'}
            emptyDescription={status === 'pending' ? 'No extra-day requests are waiting.' : undefined}
            action={action}
          />
        )}
      </Card>
    </>
  );
}
