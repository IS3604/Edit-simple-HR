import { Home, Palmtree, Scale, Sun, Wallet } from 'lucide-react';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { CATEGORIES, CATEGORY_LABEL, EL_CAP, type EmployeeCategory, type LeaveOverview } from '@/lib/types';
import { days } from '@/lib/format';
import { Card } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { PersonCell } from '@/components/ui/Avatar';
import { EmptyState } from '@/components/ui/EmptyState';
import { Badge } from '@/components/ui/Badge';
import { Table, TableScroll, Td, Th } from '@/components/ui/Table';
import { RowLink } from '@/components/ui/RowLink';
import { FilterBar } from '@/components/FilterBar';
import { StatStrip } from '@/components/ui/StatStrip';
import { wfhTotal } from '@/components/BalanceCards';
import { Segmented } from '@/components/ui/Segmented';

export const metadata = { title: 'Leave balances' };

/** Number + thin meter (pct of a sensible maximum) + small caption. */
function Meter({ value, sub, pct, tone, warn }: { value: string; sub: string; pct: number | null; tone: string; warn?: boolean }) {
  const neg = value.startsWith('-');
  return (
    <div className="ml-auto w-[104px] text-right">
      <span className={`num text-[15px] font-semibold ${neg ? 'text-red-600' : 'text-ink'}`}>{value}</span>
      {pct !== null && (
        <div className="mt-1 h-1 overflow-hidden rounded-full bg-line-soft" aria-hidden>
          <div className={`bar-grow ml-auto h-full rounded-full ${neg ? 'bg-red-400' : tone}`} style={{ width: `${neg ? 100 : pct > 0 ? Math.max(4, Math.min(100, pct)) : 0}%` }} />
        </div>
      )}
      <span className={`mt-1 block text-[11px] ${warn ? 'font-medium text-amber-800' : 'text-ink-500'}`}>{sub}</span>
    </div>
  );
}

export default async function BalancesPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; sort?: string }> }) {
  await requireProfile(['superadmin', 'admin']);
  const sp = await searchParams;
  const q = (sp.q ?? '').trim().slice(0, 60);
  const category = CATEGORIES.includes(sp.category as EmployeeCategory) ? (sp.category as EmployeeCategory) : '';

  const supabase = await createClient();
  let query = supabase.from('leave_overview').select('*').eq('status', 'active').order('full_name');
  if (category) query = query.eq('category', category);
  if (q) {
    const safe = q.replace(/[%,()*\\:."']/g, ' ').trim();
    if (safe) query = query.or(`full_name.ilike.%${safe}%,employee_code.ilike.%${safe}%`);
  }
  const { data, error } = await query;
  const sort = ['earned', 'casual', 'wfh', 'pending'].includes(sp.sort ?? '') ? sp.sort! : 'name';
  const pendingOf = (r: LeaveOverview) => Number(r.pending_casual) + Number(r.pending_earned) + Number(r.pending_wfh) + Number(r.pending_unpaid ?? 0);
  const rows = [...((data ?? []) as LeaveOverview[])].sort((a, b) =>
    sort === 'earned' ? Number(b.earned) - Number(a.earned)
      : sort === 'casual' ? Number(b.casual) - Number(a.casual)
        : sort === 'wfh' ? Number(a.wfh) - Number(b.wfh)
          : sort === 'pending' ? pendingOf(b) - pendingOf(a) : 0);
  const sum = (f: (r: LeaveOverview) => number) => rows.reduce((n, r) => n + f(r), 0);
  const wfhRows = rows.filter((r) => r.category !== 'permanent_wfh');
  const wfhLeft = wfhRows.reduce((n, r) => n + Math.max(0, Number(r.wfh)), 0);
  const wfhAllowed = wfhRows.reduce((n, r) => n + wfhTotal(r), 0);
  const unpaidPeople = rows.filter((r) => Number(r.unpaid_month ?? 0) > 0).length;
  const atCap = rows.filter((r) => Number(r.earned) >= EL_CAP).length;
  const sortHref = (k: string) => {
    const p = new URLSearchParams({ ...(q ? { q } : {}), ...(category ? { category } : {}), ...(k !== 'name' ? { sort: k } : {}) });
    return `/balances${p.size ? `?${p}` : ''}`;
  };

  return (
    <>
      <PageHeader
        eyebrow={<><span className="h-1.5 w-1.5 rounded-full bg-brand-600" aria-hidden />Live balances</>}
        title="Leave balances"
        description="Current balances for active employees. Pending requests are deducted only on approval." />
      <StatStrip stats={[
        { label: 'Casual leave held', value: days(sum((r) => Number(r.casual))), icon: <Sun className="h-3.5 w-3.5" />, tone: 'brand', note: `across ${rows.length} people` },
        { label: 'Earned leave held', value: days(sum((r) => Number(r.earned))), icon: <Palmtree className="h-3.5 w-3.5" />, tone: 'violet', note: atCap ? `${atCap} at the ${EL_CAP}-day cap` : 'Nobody at the cap' },
        { label: 'WFH left this month', value: days(wfhLeft), icon: <Home className="h-3.5 w-3.5" />, tone: 'sky', bar: wfhAllowed ? (wfhLeft / wfhAllowed) * 100 : 0, note: `of ${days(wfhAllowed)} allowed` },
        { label: 'Unpaid this month', value: days(sum((r) => Number(r.unpaid_month ?? 0))), icon: <Wallet className="h-3.5 w-3.5" />, tone: 'red', note: unpaidPeople ? `${unpaidPeople} ${unpaidPeople === 1 ? 'person' : 'people'}` : 'None' },
      ]} />
      <FilterBar
        q={q} placeholder="Search name or ID" clearHref="/balances" active={Boolean(q || category)}
        selects={[{ name: 'category', value: category, label: 'Category', options: [{ value: '', label: 'All categories' }, ...CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))] }]}
      >
        <Segmented label="Sort" size="sm" active={sort} items={[
          { key: 'name', label: 'A–Z', href: sortHref('name') },
          { key: 'earned', label: 'Most EL', href: sortHref('earned') },
          { key: 'casual', label: 'Most CL', href: sortHref('casual') },
          { key: 'wfh', label: 'Least WFH', href: sortHref('wfh') },
          { key: 'pending', label: 'Pending', href: sortHref('pending') },
        ]} />
      </FilterBar>
      <Card className="overflow-hidden">
        {error ? (
          <p className="p-6 text-sm text-red-600">Could not load balances. Refresh to try again.</p>
        ) : rows.length === 0 ? (
          <EmptyState icon={Scale} title="No active employees found" />
        ) : (
          <TableScroll>
            <Table minWidth={860}>
              <thead>
                <tr><Th>Employee</Th><Th>Category</Th><Th align="right">Casual</Th><Th align="right">Earned</Th><Th align="right">WFH this month</Th><Th align="right">Unpaid this month</Th><Th align="right">Pending</Th></tr>
              </thead>
              <tbody>
                {rows.map((r) => {
                  const pending = pendingOf(r);
                  const unpaid = Number(r.unpaid_month ?? 0);
                  const atCap = Number(r.earned) >= EL_CAP;
                  const clMax = Math.max(1, Number(r.casual_per_month) * 12);
                  return (
                    <RowLink key={r.employee_id} href={`/employees/${r.employee_id}`}>
                      <Td><PersonCell name={r.full_name} sub={r.employee_code} href={`/employees/${r.employee_id}`} /></Td>
                      <Td><Badge tone={r.category === 'permanent_wfh' ? 'brand' : r.category === 'hybrid' ? 'info' : 'neutral'}>{CATEGORY_LABEL[r.category]}</Badge></Td>
                      <Td align="right"><Meter value={days(r.casual)} sub={`+${days(r.casual_per_month)}/mo`} pct={(Number(r.casual) / clMax) * 100} tone="bg-brand-600" /></Td>
                      <Td align="right"><Meter value={days(r.earned)} sub={atCap ? `at ${EL_CAP}-day cap` : `+${days(r.earned_per_month)}/mo · cap ${EL_CAP}`} pct={(Number(r.earned) / EL_CAP) * 100} tone="bg-violet-500" warn={atCap} /></Td>
                      <Td align="right">
                        {r.category === 'permanent_wfh' ? <span className="text-xs text-ink-500">Always WFH</span>
                          : <Meter value={days(r.wfh)}
                              sub={Number(r.wfh_granted_month ?? 0) > 0 ? `of ${days(r.wfh_per_month)} + ${days(r.wfh_granted_month ?? 0)} granted` : Number(r.wfh_granted_month ?? 0) < 0 ? `of ${days(r.wfh_per_month)} − ${days(-Number(r.wfh_granted_month))} deducted` : `of ${days(r.wfh_per_month)} this month`}
                              pct={wfhTotal(r) ? (Number(r.wfh) / wfhTotal(r)) * 100 : 0} tone="bg-sky-500" />}
                      </Td>
                      <Td align="right">{unpaid > 0 ? <Meter value={days(unpaid)} sub={`${days(r.unpaid_year)} this year`} pct={null} tone="" warn /> : <span className="text-ink-500">—</span>}</Td>
                      <Td align="right">{pending > 0 ? <span className="inline-flex items-center gap-1.5 rounded-full bg-amber-50 px-2 py-0.5 text-xs font-semibold text-amber-900 ring-1 ring-inset ring-amber-200"><span className="ping h-1.5 w-1.5 rounded-full bg-amber-600" />{days(pending)}</span> : <span className="text-ink-500">—</span>}</Td>
                    </RowLink>
                  );
                })}
              </tbody>
            </Table>
          </TableScroll>
        )}
      </Card>
    </>
  );
}
