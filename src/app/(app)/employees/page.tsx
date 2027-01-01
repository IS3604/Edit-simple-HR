import Link from 'next/link';
import { Briefcase, CalendarPlus, Home, LayoutGrid, List, Plus, Users } from 'lucide-react';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { CATEGORIES, CATEGORY_LABEL, EMPLOYEE_COLUMNS, type Employee, type EmployeeCategory } from '@/lib/types';
import { formatDate } from '@/lib/format';
import { Card } from '@/components/ui/Card';
import { Badge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/PageHeader';
import { PersonCell } from '@/components/ui/Avatar';
import { EmptyState } from '@/components/ui/EmptyState';
import { Table, TableScroll, Td, Th } from '@/components/ui/Table';
import { RowLink } from '@/components/ui/RowLink';
import { buttonClass } from '@/components/ui/Button';
import { FilterBar } from '@/components/FilterBar';
import { Avatar } from '@/components/ui/Avatar';
import { StatStrip } from '@/components/ui/StatStrip';
import { todayIST } from '@/lib/leave-utils';

export const metadata = { title: 'Employees' };

const catTone = { office: 'neutral', hybrid: 'info', permanent_wfh: 'brand' } as const;

export default async function EmployeesPage({ searchParams }: { searchParams: Promise<{ q?: string; category?: string; status?: string; view?: string }> }) {
  const me = await requireProfile(['superadmin', 'admin']);
  const sp = await searchParams;
  const q = (sp.q ?? '').trim().slice(0, 60);
  const category = CATEGORIES.includes(sp.category as EmployeeCategory) ? (sp.category as EmployeeCategory) : '';
  const status = sp.status === 'inactive' || sp.status === 'all' ? sp.status : 'active';

  const supabase = await createClient();
  let query = supabase.from('employees').select(EMPLOYEE_COLUMNS).order('full_name');
  if (status !== 'all') query = query.eq('status', status);
  if (category) query = query.eq('category', category);
  if (q) {
    const safe = q.replace(/[%,()*\\:."']/g, ' ').trim();
    if (safe) query = query.or(`full_name.ilike.%${safe}%,email.ilike.%${safe}%,employee_code.ilike.%${safe}%`);
  }
  const today = todayIST();
  const view = sp.view === 'list' ? 'list' : 'grid';
  const [{ data, error }, { data: all }, { data: away }] = await Promise.all([
    query,
    supabase.from('employees').select('category, joining_date').eq('status', 'active'),
    supabase.from('leave_requests').select('employee_id, leave_type').eq('status', 'approved').lte('start_date', today).gte('end_date', today),
  ]);
  const employees = (data ?? []) as Employee[];
  const act = (all ?? []) as { category: EmployeeCategory; joining_date: string }[];
  const todayStatus = new Map(((away ?? []) as { employee_id: string; leave_type: string }[]).map((a) => [a.employee_id, a.leave_type === 'wfh' ? 'wfh' : 'leave']));
  const year = today.slice(0, 4);
  const tenure = (iso: string) => {
    const m = (Number(today.slice(0, 4)) - Number(iso.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(iso.slice(5, 7));
    return m < 1 ? 'New this month' : m < 12 ? `${m} mo` : `${Math.floor(m / 12)} yr${m >= 24 ? 's' : ''}${m % 12 ? ` ${m % 12} mo` : ''}`;
  };
  const viewHref = (v: string) => {
    const p = new URLSearchParams({ ...(q ? { q } : {}), ...(category ? { category } : {}), ...(status !== 'active' ? { status } : {}), ...(v === 'list' ? { view: 'list' } : {}) });
    return `/employees${p.size ? `?${p}` : ''}`;
  };
  const Today = ({ id, status: st }: { id: string; status: string }) => {
    if (st !== 'active') return <span className="inline-flex items-center gap-1.5 text-xs text-ink-500"><span className="h-1.5 w-1.5 rounded-full bg-ink-400" />Inactive</span>;
    const t = todayStatus.get(id);
    return t === 'leave' ? <span className="inline-flex items-center gap-1.5 text-xs font-medium text-amber-800"><span className="h-1.5 w-1.5 rounded-full bg-amber-600" />On leave today</span>
      : t === 'wfh' ? <span className="inline-flex items-center gap-1.5 text-xs font-medium text-sky-800"><span className="h-1.5 w-1.5 rounded-full bg-sky-500" />WFH today</span>
        : <span className="inline-flex items-center gap-1.5 text-xs text-emerald-800"><span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />Working</span>;
  };
  const filtered = Boolean(q || category || status !== 'active');
  const isSuper = me.role === 'superadmin';

  return (
    <>
      <PageHeader
        eyebrow={<><span className="h-1.5 w-1.5 rounded-full bg-brand-600" aria-hidden />Team directory</>}
        title="Employees"
        description={`${employees.length} ${status === 'all' ? 'people in total' : status === 'active' ? 'active people' : 'inactive people'}${filtered ? ' match your filters' : ''}.`}
        actions={isSuper ? <Link href="/employees/new" className={buttonClass('primary')}><Plus className="h-4 w-4" /> Add employee</Link> : undefined}
      />

      <StatStrip stats={[
        { label: 'Active employees', value: act.length, icon: <Users className="h-3.5 w-3.5" />, tone: 'brand', note: `${todayStatus.size} away today` },
        { label: 'Office / Hybrid', value: act.filter((e) => e.category !== 'permanent_wfh').length, icon: <Briefcase className="h-3.5 w-3.5" />, tone: 'ink',
          bar: act.length ? (act.filter((e) => e.category !== 'permanent_wfh').length / act.length) * 100 : 0 },
        { label: 'Permanent WFH', value: act.filter((e) => e.category === 'permanent_wfh').length, icon: <Home className="h-3.5 w-3.5" />, tone: 'sky',
          bar: act.length ? (act.filter((e) => e.category === 'permanent_wfh').length / act.length) * 100 : 0 },
        { label: `Joined in ${year}`, value: act.filter((e) => e.joining_date?.startsWith(year)).length, icon: <CalendarPlus className="h-3.5 w-3.5" />, tone: 'emerald', note: 'New this year' },
      ]} />

      <FilterBar
        q={q}
        placeholder="Search name, email or ID"
        clearHref="/employees"
        active={filtered}
        selects={[
          { name: 'category', value: category, label: 'Category', options: [{ value: '', label: 'All categories' }, ...CATEGORIES.map((c) => ({ value: c, label: CATEGORY_LABEL[c] }))] },
          { name: 'status', value: status, label: 'Status', options: [{ value: 'active', label: 'Active' }, { value: 'inactive', label: 'Inactive' }, { value: 'all', label: 'All statuses' }] },
        ]}
      >
        <div className="inline-flex rounded-lg border border-line bg-white p-0.5 shadow-xs" role="group" aria-label="View">
          <Link href={viewHref('grid')} scroll={false} aria-current={view === 'grid' ? 'page' : undefined} aria-label="Card view"
            className={`grid h-8 w-8 place-items-center rounded-md transition-colors ${view === 'grid' ? 'seg-item is-on' : 'text-ink-500 hover:text-ink'}`}><LayoutGrid className="h-4 w-4" /></Link>
          <Link href={viewHref('list')} scroll={false} aria-current={view === 'list' ? 'page' : undefined} aria-label="List view"
            className={`grid h-8 w-8 place-items-center rounded-md transition-colors ${view === 'list' ? 'seg-item is-on' : 'text-ink-500 hover:text-ink'}`}><List className="h-4 w-4" /></Link>
        </div>
      </FilterBar>

      {!error && employees.length > 0 && view === 'grid' ? (
        <ul className="stagger grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {employees.map((e) => (
            <li key={e.id}>
              <Link href={`/employees/${e.id}`} className="emp-card lift group relative block overflow-hidden rounded-xl border border-line bg-white shadow-card focus-visible:ring-[3px] focus-visible:ring-brand/25">
                <div className="emp-band h-14" aria-hidden />
                <div className="-mt-7 px-5 pb-4">
                  <div className="flex items-end justify-between gap-3">
                    <span className="rounded-full bg-white p-1 shadow-xs ring-1 ring-line"><Avatar name={e.full_name} size="lg" /></span>
                    <span className="mb-1 font-mono text-[11px] text-ink-500">{e.employee_code}</span>
                  </div>
                  <p className="mt-2.5 truncate text-[15px] font-semibold text-ink group-hover:text-brand-700">{e.full_name}</p>
                  <p className="truncate text-[13px] text-ink-600">{e.designation || 'No designation'}{e.department && <span className="text-ink-500"> · {e.department}</span>}</p>
                  <div className="mt-3 flex flex-wrap items-center gap-1.5">
                    <Badge tone={catTone[e.category]}>{CATEGORY_LABEL[e.category]}</Badge>
                    <span className="text-xs text-ink-500">{tenure(e.joining_date)}</span>
                  </div>
                </div>
                <div className="flex items-center justify-between gap-3 border-t border-line-soft bg-subtle/50 px-5 py-2.5">
                  <Today id={e.id} status={e.status} />
                  <span className="truncate text-xs text-ink-500">{e.email}</span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      ) : (
      <Card className="overflow-hidden">
        {error ? (
          <p className="p-6 text-sm text-red-600">Could not load employees. Refresh to try again.</p>
        ) : employees.length === 0 ? (
          <EmptyState icon={Users} title={filtered ? 'No matches' : 'No employees yet'}
            description={filtered ? 'Try a different search or filter.' : 'Add your first employee to get started.'}
            action={!filtered && isSuper ? <Link href="/employees/new" className={buttonClass('primary', 'sm')}>Add employee</Link> : undefined} />
        ) : (
          <TableScroll>
            <Table minWidth={760}>
              <thead>
                <tr><Th>Employee</Th><Th>ID</Th><Th>Department</Th><Th>Category</Th><Th>Joined</Th><Th>Today</Th></tr>
              </thead>
              <tbody>
                {employees.map((e) => (
                  <RowLink key={e.id} href={`/employees/${e.id}`}>
                    <Td><PersonCell name={e.full_name} sub={e.email} href={`/employees/${e.id}`} /></Td>
                    <Td><span className="font-mono text-xs text-ink-600">{e.employee_code}</span></Td>
                    <Td>
                      <p className="text-ink-700">{e.department || '—'}</p>
                      {e.designation && <p className="text-xs text-ink-500">{e.designation}</p>}
                    </Td>
                    <Td><Badge tone={catTone[e.category]}>{CATEGORY_LABEL[e.category]}</Badge></Td>
                    <Td className="whitespace-nowrap text-ink-600">{formatDate(e.joining_date)}</Td>
                    <Td><Today id={e.id} status={e.status} /></Td>
                  </RowLink>
                ))}
              </tbody>
            </Table>
          </TableScroll>
        )}
      </Card>
      )}
    </>
  );
}
