import { ArrowDownRight, ArrowUpRight, Gift, History, SlidersHorizontal, Users } from 'lucide-react';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { LEAVE_SHORT, type LeaveType } from '@/lib/types';
import { days, formatDate } from '@/lib/format';
import { Card, CardHeader } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { GrantForm } from './GrantForm';
import { GrantActions } from './GrantActions';
import { Avatar } from '@/components/ui/Avatar';
import { StatStrip } from '@/components/ui/StatStrip';
import { todayIST } from '@/lib/leave-utils';

export const metadata = { title: 'Special grants' };

type GrantRow = {
  id: string; leave_type: LeaveType; days: number; reason: string; granted_on: string; revoked_at: string | null; updated_at: string | null;
  revoked_days: number | null; revoke_owed: number | null;
  employee: { id: string; full_name: string; employee_code: string } | null;
  granter: { full_name: string; email: string } | null;
};

export default async function GrantsPage() {
  await requireProfile(['superadmin']);
  const supabase = await createClient();
  const [{ data: emps }, { data: grants, error }] = await Promise.all([
    supabase.from('leave_overview').select('employee_id, full_name, employee_code, category, casual, earned, wfh').eq('status', 'active').order('full_name'),
    supabase.from('special_grants')
      .select('id, leave_type, days, reason, granted_on, revoked_at, updated_at, revoked_days, revoke_owed, employee:employees(id, full_name, employee_code), granter:profiles!special_grants_granted_by_fkey(full_name, email)')
      .order('created_at', { ascending: false }).limit(200),
  ]);
  const rows = (grants ?? []) as unknown as GrantRow[];
  const balances = new Map((emps ?? []).map((e) => [e.employee_id as string, e]));
  const balOf = (empId: string, t: LeaveType) => Number((balances.get(empId) as Record<string, unknown> | undefined)?.[t] ?? 0);

  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const month = todayIST().slice(0, 7);
  const live = rows.filter((g) => !g.revoked_at && g.granted_on.startsWith(month));
  const added = live.filter((g) => Number(g.days) > 0).reduce((n, g) => n + Number(g.days), 0);
  const taken = live.filter((g) => Number(g.days) < 0).reduce((n, g) => n - Number(g.days), 0);
  const people = new Set(live.map((g) => g.employee?.id)).size;
  const monthName = new Date(`${month}-01T00:00:00Z`).toLocaleString('en-IN', { month: 'long', timeZone: 'UTC' });
  const groups: { key: string; items: GrantRow[] }[] = [];
  for (const g of rows) {
    const key = g.granted_on.slice(0, 7);
    const last = groups[groups.length - 1];
    if (last && last.key === key) last.items.push(g); else groups.push({ key, items: [g] });
  }

  return (
    <>
      <PageHeader
        eyebrow={<><span className="h-1.5 w-1.5 rounded-full bg-brand-600" aria-hidden />Balance adjustments</>}
        title="Grants & deductions"
        description="Add or take away CL, EL or WFH outside the monthly allocation. Every change is tracked." />

      <StatStrip stats={[
        { label: `Added in ${monthName}`, value: days(added), suffix: added === 1 ? ' day' : ' days', icon: <ArrowUpRight className="h-3.5 w-3.5" />, tone: 'emerald', note: plural(live.filter((g) => Number(g.days) > 0).length, 'grant') },
        { label: `Deducted in ${monthName}`, value: days(taken), suffix: taken === 1 ? ' day' : ' days', icon: <ArrowDownRight className="h-3.5 w-3.5" />, tone: 'red', note: plural(live.filter((g) => Number(g.days) < 0).length, 'deduction') },
        { label: 'People adjusted', value: people, icon: <Users className="h-3.5 w-3.5" />, tone: 'sky', note: `this month` },
        { label: 'All changes', value: rows.length, icon: <History className="h-3.5 w-3.5" />, tone: 'ink', note: `${rows.filter((g) => g.revoked_at).length} revoked` },
      ]} />

      <div className="grid items-start gap-6 lg:grid-cols-5">
        <Card className="overflow-hidden lg:sticky lg:top-6 lg:col-span-2">
          <div className="flex items-center gap-3 border-b border-line px-5 py-4">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-50 text-brand-700"><SlidersHorizontal className="h-4 w-4" aria-hidden /></span>
            <div><h2 className="text-[15px] font-semibold text-ink">Adjust a balance</h2><p className="text-xs text-ink-500">Applied immediately · the employee sees it right away</p></div>
          </div>
          <div className="p-5">
            <GrantForm employees={(emps ?? []).map((e) => ({
              id: e.employee_id as string, label: `${e.full_name} (${e.employee_code})`,
              casual: Number(e.casual), earned: Number(e.earned), wfh: Number(e.wfh), permanentWfh: e.category === 'permanent_wfh',
            }))} />
            <p className="mt-4 rounded-lg bg-subtle px-3 py-2.5 text-xs leading-relaxed text-ink-500">EL grants may take the balance above 20 days. WFH grants expire at month end. Deductions can’t take a balance below 0.</p>
          </div>
        </Card>
        <Card className="overflow-hidden lg:col-span-3">
          <CardHeader title="History" description="Newest first · edit or revoke anything that’s still active" />
          {error ? (
            <p className="p-6 text-sm text-red-600">Could not load grants.</p>
          ) : rows.length === 0 ? (
            <EmptyState icon={Gift} title="No grants or deductions yet" description="Adjustments you make appear here." />
          ) : (
            <div>
              {groups.map((grp) => (
                <section key={grp.key}>
                  <h3 className="border-b border-line-soft bg-subtle/80 px-5 py-1.5 text-[11.5px] font-semibold uppercase tracking-[0.06em] text-ink-500">
                    {new Date(`${grp.key}-01T00:00:00Z`).toLocaleString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' })}
                  </h3>
                  <ul className="rows divide-y divide-line-soft">
                    {grp.items.map((g) => {
                      const neg = Number(g.days) < 0;
                      return (
                        <li key={g.id} className={`group flex items-start gap-3.5 px-5 py-3.5 transition-colors hover:bg-subtle/60 ${g.revoked_at ? 'bg-subtle/40' : ''}`}>
                          <span className={`num mt-0.5 inline-flex h-9 min-w-[64px] shrink-0 items-center justify-center gap-0.5 rounded-lg px-2 text-[13px] font-semibold ring-1 ring-inset ${
                            g.revoked_at ? 'bg-line-soft text-ink-500 line-through ring-line' : neg ? 'bg-red-50 text-red-700 ring-red-100' : 'bg-emerald-50 text-emerald-700 ring-emerald-100'}`}>
                            {neg ? '−' : '+'}{days(Math.abs(Number(g.days)))} {LEAVE_SHORT[g.leave_type]}
                          </span>
                          <div className="min-w-0 flex-1">
                            <p className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                              {g.employee ? (
                                <a href={`/employees/${g.employee.id}`} className="inline-flex items-center gap-1.5 text-sm font-semibold text-ink hover:text-brand-700"><Avatar name={g.employee.full_name} size="xs" />{g.employee.full_name}</a>
                              ) : <span className="text-sm text-ink-500">—</span>}
                              {g.revoked_at && <span className="rounded-full bg-line-soft px-1.5 py-px text-[10.5px] font-medium text-ink-600">Revoked</span>}
                              {!g.revoked_at && g.updated_at && <span className="rounded-full bg-sky-50 px-1.5 py-px text-[10.5px] font-medium text-sky-800">Edited</span>}
                            </p>
                            <p className="mt-0.5 line-clamp-2 text-[13px] text-ink-700">{g.reason}</p>
                            <p className="mt-0.5 text-xs text-ink-500">
                              {formatDate(g.granted_on)} · by {g.granter?.full_name || g.granter?.email || '—'}
                              {g.revoked_at && Number(g.days) > 0 && <> · {days(g.revoked_days ?? 0)} taken back{Number(g.revoke_owed) > 0 && <>, {days(g.revoke_owed ?? 0)} already used</>}</>}
                            </p>
                          </div>
                          {!g.revoked_at && g.employee && (
                            <div className="shrink-0 opacity-70 transition-opacity group-hover:opacity-100">
                              <GrantActions grant={{ id: g.id, leave_type: g.leave_type, days: g.days, reason: g.reason, employeeName: g.employee.full_name, balance: balOf(g.employee.id, g.leave_type) }} />
                            </div>
                          )}
                        </li>
                      );
                    })}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
