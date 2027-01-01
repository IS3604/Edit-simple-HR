import Link from 'next/link';
import { AlertTriangle, Inbox, MessageSquareQuote, Sparkles } from 'lucide-react';
import { Avatar } from '@/components/ui/Avatar';
import { EmptyState } from '@/components/ui/EmptyState';
import { days } from '@/lib/format';
import { LEAVE_LABEL, STATUS_LABEL, type LeaveRequest, type LeaveType, type RequestStatus } from '@/lib/types';

const TYPE_STYLE: Record<LeaveType, { tile: string; chip: string }> = {
  casual: { tile: 'from-brand-500 to-brand-700', chip: 'bg-brand-50 text-brand-800 ring-brand-200' },
  earned: { tile: 'from-sky-500 to-sky-700', chip: 'bg-sky-50 text-sky-800 ring-sky-100' },
  wfh: { tile: 'from-violet-500 to-violet-700', chip: 'bg-violet-50 text-violet-800 ring-violet-100' },
  unpaid: { tile: 'from-rose-500 to-red-700', chip: 'bg-red-50 text-red-800 ring-red-100' },
};
const STATUS_STYLE: Record<RequestStatus, string> = {
  pending: 'bg-amber-50 text-amber-900 ring-amber-200',
  approved: 'bg-emerald-50 text-emerald-800 ring-emerald-100',
  rejected: 'bg-red-50 text-red-800 ring-red-100',
  cancelled: 'bg-line-soft text-ink-600 ring-line',
};
const STATUS_DOT: Record<RequestStatus, string> = { pending: 'bg-amber-600', approved: 'bg-emerald-500', rejected: 'bg-red-500', cancelled: 'bg-ink-400' };

const d = (iso: string) => new Date(`${iso.slice(0, 10)}T00:00:00Z`);
const fmt = (iso: string, o: Intl.DateTimeFormatOptions) => d(iso).toLocaleDateString('en-IN', { timeZone: 'UTC', ...o });
const monthKey = (iso: string) => iso.slice(0, 7);

function ago(ts: string) {
  const s = (Date.now() - new Date(ts).getTime()) / 1000;
  if (s < 3600) return `${Math.max(1, Math.round(s / 60))} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  if (s < 86400 * 30) return `${Math.round(s / 86400)} d ago`;
  return fmt(ts, { day: 'numeric', month: 'short' });
}

/** Date tile: month band + day, coloured by leave type. Multi-day shows the last day too. */
function DateTile({ r }: { r: LeaveRequest }) {
  const multi = r.end_date !== r.start_date;
  return (
    <div className="req-tile w-[52px] shrink-0 overflow-hidden rounded-xl bg-white text-center shadow-xs ring-1 ring-line" aria-hidden>
      <div className={`bg-gradient-to-br ${TYPE_STYLE[r.leave_type].tile} py-0.5 text-[9.5px] font-semibold uppercase tracking-wider text-white`}>{fmt(r.start_date, { month: 'short' })}</div>
      <div className="num pb-1 pt-0.5 text-lg font-semibold leading-tight text-ink">{fmt(r.start_date, { day: 'numeric' })}</div>
      {multi && <div className="num -mt-1 pb-1 text-[10px] font-medium text-ink-500">→ {fmt(r.end_date, { day: 'numeric', ...(monthKey(r.end_date) !== monthKey(r.start_date) ? { month: 'short' } : {}) })}</div>}
    </div>
  );
}

export function StatusPill({ status }: { status: RequestStatus }) {
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-full px-2 py-0.5 text-xs font-medium ring-1 ring-inset ${STATUS_STYLE[status]}`}>
      <span className={`h-1.5 w-1.5 rounded-full ${STATUS_DOT[status]} ${status === 'pending' ? 'ping' : ''}`} aria-hidden />
      {STATUS_LABEL[status]}
    </span>
  );
}

/**
 * Requests as rich rows: date tile, who / what / when, reason, flags, status and an action slot.
 * `groupByMonth` adds month headings (for history views).
 */
export function RequestList({
  rows, showEmployee = false, action, empty = 'No requests yet', emptyDescription, groupByMonth = false,
}: {
  rows: LeaveRequest[];
  showEmployee?: boolean;
  action?: (r: LeaveRequest) => React.ReactNode;
  empty?: string;
  emptyDescription?: string;
  groupByMonth?: boolean;
}) {
  if (rows.length === 0) return <EmptyState icon={Inbox} title={empty} description={emptyDescription} />;

  const groups: { key: string; items: LeaveRequest[] }[] = [];
  for (const r of rows) {
    const key = groupByMonth ? monthKey(r.start_date) : 'all';
    const g = groups[groups.length - 1];
    if (g && g.key === key) g.items.push(r); else groups.push({ key, items: [r] });
  }

  return (
    <div>
      {groups.map((g) => (
        <section key={g.key} aria-label={groupByMonth ? fmt(`${g.key}-01`, { month: 'long', year: 'numeric' }) : undefined}>
          {groupByMonth && (
            <h3 className="sticky top-0 z-[1] flex items-center gap-2 border-b border-line-soft bg-subtle/90 px-5 py-2 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-500 backdrop-blur">
              {fmt(`${g.key}-01`, { month: 'long', year: 'numeric' })}
              <span className="num font-medium normal-case tracking-normal text-ink-500">· {g.items.length}</span>
            </h3>
          )}
          <ul className="rows divide-y divide-line-soft">
            {g.items.map((r) => {
              const extra = Number(r.extra_days) > 0;
              const multi = r.end_date !== r.start_date;
              return (
                <li key={r.id} className="req-row group flex flex-wrap items-start gap-x-4 gap-y-3 px-5 py-4 transition-colors hover:bg-subtle/60 md:flex-nowrap">
                  <DateTile r={r} />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                      {showEmployee && r.employee && (
                        <Link href={`/employees/${r.employee.id}`} className="inline-flex items-center gap-2 font-semibold text-ink hover:text-brand-700">
                          <Avatar name={r.employee.full_name} size="xs" />{r.employee.full_name}
                          <span className="font-mono text-[11px] font-normal text-ink-500">{r.employee.employee_code}</span>
                        </Link>
                      )}
                      <span className={`inline-flex items-center rounded-md px-1.5 py-0.5 text-[11.5px] font-semibold ring-1 ring-inset ${TYPE_STYLE[r.leave_type].chip}`}>{LEAVE_LABEL[r.leave_type]}</span>
                      <span className="num text-[13px] font-medium text-ink">{days(r.days)} {Number(r.days) === 1 ? 'day' : 'days'}</span>
                      {r.half_day && <span className="text-xs text-ink-500">· {r.half_day_session === 'first' ? 'first half' : 'second half'}</span>}
                    </div>
                    <p className="mt-1 text-[13px] text-ink-600">
                      {fmt(r.start_date, { weekday: 'short', day: 'numeric', month: 'short' })}
                      {multi && <> <span className="text-ink-500">→</span> {fmt(r.end_date, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })}</>}
                      {!multi && <span className="text-ink-500">{` ${fmt(r.start_date, { year: 'numeric' })}`}</span>}
                      <span className="text-ink-500"> · applied {ago(r.created_at)}</span>
                    </p>
                    {r.reason && (
                      <p className="mt-2 flex max-w-xl items-start gap-1.5 text-[13px] text-ink-700">
                        <MessageSquareQuote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink-500" aria-hidden />
                        <span className="line-clamp-2">{r.reason}</span>
                      </p>
                    )}
                    {(extra || r.leave_type === 'unpaid' || (!r.auto_approved && (r.decision_note || r.decider?.full_name))) && (
                      <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs">
                        {extra && <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-1.5 py-0.5 font-medium text-amber-900"><AlertTriangle className="h-3 w-3" aria-hidden />{days(r.extra_days)} beyond balance</span>}
                        {r.leave_type === 'unpaid' && <span className="rounded-md bg-red-50 px-1.5 py-0.5 font-medium text-red-800">Salary deducted</span>}
                        {!r.auto_approved && (r.decision_note || r.decider?.full_name) && (
                          <span className="text-ink-500">{r.decider?.full_name && <>by {r.decider.full_name}</>}{r.decider?.full_name && r.decision_note && ' · '}{r.decision_note && <>“{r.decision_note}”</>}</span>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex w-full items-center justify-between gap-3 md:w-auto md:flex-col md:items-end md:justify-start">
                    <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
                      <StatusPill status={r.status} />
                      {r.auto_approved && r.status === 'approved' && <span className="inline-flex items-center gap-1 text-[11px] font-medium text-ink-500"><Sparkles className="h-3 w-3" aria-hidden />Auto</span>}
                      {r.is_extra && r.status === 'pending' && <span className="rounded-full bg-brand-50 px-2 py-0.5 text-[11px] font-semibold text-brand-800">Extra days</span>}
                    </div>
                    {action && <div className="md:mt-1">{action(r)}</div>}
                  </div>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
