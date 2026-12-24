import Link from 'next/link';
import type { ApplyContext } from '@/app/(app)/leave/ApplyForm';
import { ApplyDialog } from '@/app/(app)/leave/ApplyDialog';
import { LiveClock, Words } from '@/components/motion';
import { StatGroup } from '@/components/ui/StatGroup';

const longDate = (iso: string) =>
  new Date(`${iso}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

const btn = 'inline-flex h-9 items-center gap-2 rounded-md px-3.5 text-sm font-medium transition-colors';
const btnSecondary = `${btn} border border-[#DCD8D4] bg-white text-ink hover:bg-[#FAF9F8] hover:border-ink-300`;

/** Superadmin / Admin header: greeting, today's summary, actions, then today's numbers. */
export function StaffHero({ today, isSuper, firstName, greeting, summary, ask, totalPending, inOffice, away, wfhToday, permanentWfh }: {
  today: string; isSuper: boolean; firstName: string; greeting: string; summary: string; ask: string;
  totalPending: number; inOffice: number; away: number; wfhToday: number; permanentWfh: number;
}) {
  return (
    <section className="mb-6 space-y-5">
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
        <div className="min-w-0">
          <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-ink-500">
            <span>{longDate(today)}</span><span aria-hidden>·</span><LiveClock /><span aria-hidden>·</span><span>{isSuper ? 'Superadmin' : 'Admin'}</span>
          </p>
          <h1 className="mt-1 text-[24px] font-semibold leading-tight tracking-[-0.015em] text-ink"><Words text={`${greeting}, ${firstName}`} /></h1>
          <p className="mt-1.5 max-w-2xl text-sm text-ink-600">{summary} {ask}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href="/calendar" className={btnSecondary}>Team calendar</Link>
          {isSuper && <Link href="/employees/new" className={btnSecondary}>Add employee</Link>}
          {totalPending > 0 && (
            <Link href="/requests" className={`${btn} bg-ink text-white hover:bg-ink-700`}>
              Review requests <span className="num rounded bg-white/15 px-1.5 text-xs">{totalPending}</span>
            </Link>
          )}
        </div>
      </div>
      <StatGroup stats={[
        { label: 'Waiting for approval', value: totalPending, href: '/requests', tone: 'attention', sub: totalPending ? (isSuper ? 'Needs your decision' : 'Waiting for a Superadmin') : 'All clear' },
        { label: 'In the office', value: inOffice, href: '/calendar', sub: 'Today' },
        { label: 'On leave', value: away, href: '/calendar', sub: 'Today' },
        { label: 'Working from home', value: wfhToday + permanentWfh, href: '/calendar', sub: permanentWfh ? `Incl. ${permanentWfh} permanent WFH` : 'Today' },
      ]} />
    </section>
  );
}

/** Employee header: greeting, a one-line summary, apply actions and the next holiday. */
export function EmployeeHero({ today, firstName, greeting, sentence, ctx, active, nextHoliday, inDays }: {
  today: string; firstName: string; greeting: string; sentence: string; ctx: ApplyContext; active: boolean;
  nextHoliday: { holiday_date: string; name: string } | null; inDays: number | null;
}) {
  const holidayDate = nextHoliday
    ? new Date(`${nextHoliday.holiday_date}T00:00:00Z`).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    : '';
  return (
    <section className="mb-6 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
      <div className="min-w-0">
        <p className="flex flex-wrap items-center gap-x-1.5 text-[13px] text-ink-500">
          <span>{longDate(today)}</span><span aria-hidden>·</span><LiveClock />
          {nextHoliday && (
            <>
              <span aria-hidden>·</span>
              <Link href="/holidays" className="hover:text-ink">
                Next holiday: {nextHoliday.name}, {holidayDate}{inDays === 0 ? ' (today)' : inDays === 1 ? ' (tomorrow)' : ` (in ${inDays} days)`}
              </Link>
            </>
          )}
        </p>
        <h1 className="mt-1 text-[24px] font-semibold leading-tight tracking-[-0.015em] text-ink"><Words text={`${greeting}, ${firstName}`} /></h1>
        <p className="mt-1.5 max-w-2xl text-sm text-ink-600">{sentence}</p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Link href="/calendar" className={btnSecondary}>Team calendar</Link>
        <ApplyDialog ctx={ctx} disabled={!active} />
      </div>
    </section>
  );
}
