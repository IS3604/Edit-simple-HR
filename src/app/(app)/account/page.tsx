import Link from 'next/link';
import { ArrowRight, FileDown, Mail, Phone, ShieldCheck } from 'lucide-react';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { todayIST } from '@/lib/leave-utils';
import { formatDate, formatDayMonth } from '@/lib/format';
import { CATEGORY_LABEL, ROLE_LABEL, type EmployeeCategory } from '@/lib/types';
import { Avatar } from '@/components/ui/Avatar';
import { Badge } from '@/components/ui/Badge';
import { Words } from '@/components/motion';
import { PasswordChangeForm } from './PasswordChangeForm';
import { NotificationSettings } from './NotificationSettings';
import { DetailsForm } from './DetailsForm';
import { Appearance } from './Appearance';
import { AccountNav } from './AccountNav';
import { historyYears, nextYearStart } from '@/lib/history-years';

export const metadata = { title: 'My account' };

type Emp = {
  employee_code: string; department: string; designation: string; joining_date: string; category: EmployeeCategory;
  phone: string; date_of_birth: string | null; emergency_name: string; emergency_relation: string; emergency_phone: string;
};

/** "1 year 4 months" since a date. */
function tenure(from: string, today: string) {
  const [fy, fm, fd] = from.split('-').map(Number);
  const [ty, tm, td] = today.split('-').map(Number);
  let months = (ty - fy) * 12 + (tm - fm) - (td < fd ? 1 : 0);
  if (months < 1) return 'Joined this month';
  const y = Math.floor(months / 12); months %= 12;
  return [y && `${y} year${y === 1 ? '' : 's'}`, months && `${months} month${months === 1 ? '' : 's'}`].filter(Boolean).join(' ');
}

/** One settings row: what it is on the left, the controls on the right. */
function Section({ id, title, description, children }: { id: string; title: string; description: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 rounded-lg border border-line bg-white shadow-card">
      <div className="grid gap-5 p-5 sm:p-6 lg:grid-cols-[220px_1fr] lg:gap-8">
        <div>
          <h2 className="text-sm font-semibold text-ink">{title}</h2>
          <p className="mt-1 text-[13px] leading-relaxed text-ink-500">{description}</p>
        </div>
        <div className="min-w-0">{children}</div>
      </div>
    </section>
  );
}

export default async function AccountPage() {
  const me = await requireProfile();
  const name = me.full_name || me.email;
  const today = todayIST();

  let emp: Emp | null = null;
  let bookedNext = false;
  if (me.employee) {
    const supabase = await createClient();
    const [{ data }, { count }] = await Promise.all([
      supabase.from('employees')
        .select('employee_code, department, designation, joining_date, category, phone, date_of_birth, emergency_name, emergency_relation, emergency_phone')
        .eq('id', me.employee.id).maybeSingle(),
      supabase.from('leave_requests').select('id', { count: 'exact', head: true })
        .eq('employee_id', me.employee.id).gte('end_date', nextYearStart(today)).in('status', ['pending', 'approved']),
    ]);
    emp = data as Emp | null;
    bookedNext = (count ?? 0) > 0;
  }

  const sections = [
    ...(emp ? [{ id: 'details', label: 'Personal details' }, { id: 'documents', label: 'Documents' }] : []),
    { id: 'appearance', label: 'Appearance' },
    { id: 'security', label: 'Password' },
    { id: 'notifications', label: 'Notifications' },
  ];

  const facts: [string, React.ReactNode][] = emp ? [
    ['Employee code', <span key="c" className="font-mono text-[13px]">{emp.employee_code}</span>],
    ['Department', emp.department || '—'],
    ['Designation', emp.designation || '—'],
    ['Joined', <span key="j">{formatDate(emp.joining_date)}<span className="block text-xs font-normal text-ink-500">{tenure(emp.joining_date, today)}</span></span>],
    ['Birthday', emp.date_of_birth ? formatDayMonth(emp.date_of_birth) : <Link key="b" href="#details" className="text-brand-700 hover:underline">Add</Link>],
    ['Work mode', CATEGORY_LABEL[emp.category]],
  ] : [];

  return (
    <>
      {/* Profile header */}
      <section className="mb-6 overflow-hidden rounded-lg border border-line bg-white shadow-card">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-3 p-5 sm:p-6">
          <span className="rounded-full ring-4 ring-muted"><Avatar name={name} size="lg" /></span>
          <div className="min-w-0 flex-1 basis-[220px]">
            <p className="eyebrow">My account</p>
            <h1 className="mt-1 truncate text-[22px] font-semibold leading-tight tracking-[-0.015em] text-ink"><Words text={name} /></h1>
            <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-ink-500">
              <span className="inline-flex items-center gap-1.5"><Mail className="h-3.5 w-3.5" aria-hidden />{me.email}</span>
              {emp?.phone && <span className="inline-flex items-center gap-1.5"><Phone className="h-3.5 w-3.5" aria-hidden />{emp.phone}</span>}
            </div>
          </div>
          <div className="flex w-full flex-wrap gap-1.5 sm:w-auto">
            <Badge tone="brand">{ROLE_LABEL[me.role]}</Badge>
            {emp && <Badge>{CATEGORY_LABEL[emp.category]}</Badge>}
          </div>
        </div>
        {facts.length > 0 && (
          <dl className="grid grid-cols-2 border-t border-line bg-line sm:grid-cols-3 lg:grid-cols-6" style={{ gap: 1 }}>
            {facts.map(([k, v]) => (
              <div key={k} className="bg-subtle px-5 py-3.5">
                <dt className="text-xs text-ink-500">{k}</dt>
                <dd className="mt-1 text-sm font-medium text-ink">{v}</dd>
              </div>
            ))}
          </dl>
        )}
        <p className="flex items-center gap-1.5 border-t border-line px-5 py-2.5 text-xs text-ink-500 sm:px-6">
          <ShieldCheck className="h-3.5 w-3.5" aria-hidden /> Name, email, role and work mode are managed by HR. Ask a Superadmin to change them.
        </p>
      </section>

      <div className="grid items-start gap-6 lg:grid-cols-[180px_1fr]">
        <aside className="hidden lg:sticky lg:top-8 lg:block"><AccountNav items={sections} /></aside>

        <div className="min-w-0 space-y-6">
          {emp && (
            <Section id="details" title="Personal details" description="Keep these up to date so HR can reach you, or your family in an emergency.">
              <DetailsForm details={emp} />
            </Section>
          )}

          {emp && (
            <Section id="documents" title="Documents" description="Your leave history — every request, credit and deduction — as a PDF to save or print.">
              <ul className="grid gap-3 sm:grid-cols-3">
                {historyYears(emp.joining_date, today, bookedNext).map((y) => (
                  <li key={y}>
                    <a href={`/api/leave-history?year=${y}`} download
                      className="lift group flex items-center gap-3 rounded-lg border border-line bg-white p-3.5">
                      <span className="grid h-10 w-9 shrink-0 place-items-center rounded-md bg-brand-50 text-brand-700">
                        <FileDown className="h-4 w-4" aria-hidden />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="num block text-base font-semibold text-ink">{y}</span>
                        <span className="block truncate text-xs text-ink-500">{y > Number(today.slice(0, 4)) ? 'Booked ahead' : y === Number(today.slice(0, 4)) ? 'To date' : 'Full year'} · PDF</span>
                      </span>
                      <ArrowRight className="h-4 w-4 text-ink-400 transition-transform group-hover:translate-x-0.5" aria-hidden />
                    </a>
                  </li>
                ))}
              </ul>
              <Link href="/leave" className="more mt-4">See all my requests <ArrowRight className="h-3.5 w-3.5" /></Link>
            </Section>
          )}

          <Section id="appearance" title="Appearance" description="Auto switches to the blue night theme at 7 pm and back to light at 7 am. Saved on this device.">
            <Appearance />
          </Section>

          <Section id="security" title="Password" description="Use at least 10 characters. You’ll stay signed in on this device.">
            <div className="max-w-md"><PasswordChangeForm /></div>
          </Section>

          <Section id="notifications" title="Notifications" description="Alerts on this device when something needs you.">
            <NotificationSettings superadmin={me.role === 'superadmin'} />
          </Section>
        </div>
      </div>
    </>
  );
}
