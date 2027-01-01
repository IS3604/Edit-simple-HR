import { Home, Palmtree, Sun, Wallet } from 'lucide-react';
import { CountUp } from '@/components/motion';
import { days } from '@/lib/format';
import { EL_CAP, type LeaveOverview } from '@/lib/types';

type Card = {
  key: string; label: string; value: number; pending: number; hint: string; progress: number | null;
  icon: typeof Sun; tone: { chip: string; bar: string; edge: string }; unit?: string;
};

const TONES = {
  casual: { chip: 'bg-brand-50 text-brand-700 ring-brand-100', bar: 'bg-brand', edge: 'from-brand/70' },
  earned: { chip: 'bg-violet-50 text-violet-700 ring-violet-100', bar: 'bg-violet-500', edge: 'from-violet-500/70' },
  wfh: { chip: 'bg-sky-50 text-sky-700 ring-sky-100', bar: 'bg-sky-500', edge: 'from-sky-500/70' },
  unpaid: { chip: 'bg-rose-50 text-rose-700 ring-rose-100', bar: 'bg-rose-500', edge: 'from-rose-500/60' },
};

/** CL / EL / WFH balances + unpaid days. WFH is hidden for Permanent WFH employees. */
/** This month's WFH pool: allocation plus anything granted (never below what's left). */
export const wfhTotal = (r: LeaveOverview) => Math.max(Number(r.wfh), Number(r.wfh_per_month) + Number(r.wfh_granted_month ?? 0));

export function BalanceCards({ row }: { row: LeaveOverview }) {
  const elAtCap = Number(row.earned) >= EL_CAP;
  const unpaidMonth = Number(row.unpaid_month ?? 0), unpaidYear = Number(row.unpaid_year ?? 0);
  const cards: Card[] = [
    { key: 'casual', label: 'Casual leave', value: Number(row.casual), pending: Number(row.pending_casual), icon: Sun, tone: TONES.casual,
      hint: `+${days(row.casual_per_month)} each month · unused expires 31 Dec`, progress: null },
    { key: 'earned', label: 'Earned leave', value: Number(row.earned), pending: Number(row.pending_earned), icon: Palmtree, tone: TONES.earned,
      hint: elAtCap ? `At the ${EL_CAP}-day limit — monthly credit paused` : `+${days(row.earned_per_month)} each month · up to ${EL_CAP}`,
      progress: Math.min(100, (Number(row.earned) / EL_CAP) * 100) },
    ...(row.category === 'permanent_wfh' ? [] : [{
      key: 'wfh', label: 'WFH this month', value: Number(row.wfh), pending: Number(row.pending_wfh), icon: Home, tone: TONES.wfh,
      hint: Number(row.wfh_granted_month ?? 0) !== 0
        ? `${days(row.wfh_per_month)} per month ${Number(row.wfh_granted_month) > 0 ? '+' : '−'} ${days(Math.abs(Number(row.wfh_granted_month)))} ${Number(row.wfh_granted_month) > 0 ? 'granted' : 'deducted'} · resets on the 1st`
        : `${days(row.wfh_per_month)} per month · resets on the 1st`,
      progress: wfhTotal(row) > 0 ? Math.min(100, (Number(row.wfh) / wfhTotal(row)) * 100) : null,
    }]),
    { key: 'unpaid', label: 'Unpaid leave', value: unpaidMonth, pending: Number(row.pending_unpaid ?? 0), icon: Wallet, tone: TONES.unpaid,
      hint: `${days(unpaidYear)} this year · salary is deducted`, progress: null, unit: 'this month' },
  ];

  return (
    <div className={`stagger grid grid-cols-1 gap-4 sm:grid-cols-2 ${cards.length === 4 ? 'xl:grid-cols-4' : 'xl:grid-cols-3'}`}>
      {cards.map((c, i) => {
        const owed = c.key === 'wfh' && c.value < 0;
        const Icon = c.icon;
        return (
          <div key={c.key} className="bal-card lift relative overflow-hidden rounded-xl border border-line bg-white px-5 pb-4 pt-5 shadow-card">
            <span aria-hidden className={`absolute inset-x-0 top-0 h-[3px] bg-gradient-to-r ${c.tone.edge} to-transparent`} />
            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] font-medium text-ink-600">{c.label}</p>
              <span className={`grid h-8 w-8 place-items-center rounded-lg ring-1 ring-inset ${c.tone.chip}`}><Icon className="h-4 w-4" aria-hidden /></span>
            </div>
            <p className="mt-2 flex items-baseline gap-1.5">
              <span className={`num text-[30px] font-semibold leading-none tracking-tight ${owed ? 'text-red-600' : 'text-ink'}`}><CountUp value={days(c.value)} delay={300 + i * 80} /></span>
              <span className="text-[13px] text-ink-500">{c.unit ?? (owed ? 'days owed' : 'days left')}</span>
            </p>
            {c.progress !== null ? (
              <div className="mt-3.5 h-1.5 overflow-hidden rounded-full bg-line-soft" aria-hidden>
                <div className={`sweep h-full rounded-full ${owed ? 'bg-red-400' : c.tone.bar}`} style={{ width: `${owed ? 100 : Math.max(0, c.progress)}%` }} />
              </div>
            ) : <div className="mt-3.5 h-1.5" aria-hidden />}
            <p className="mt-2.5 text-xs text-ink-500">{owed ? 'Shortfall is taken off next month’s WFH' : c.hint}</p>
            {c.pending > 0 && <p className="mt-1.5 inline-flex items-center gap-1.5 text-xs font-medium text-amber-900"><span className="ping h-1.5 w-1.5 rounded-full bg-amber-600" aria-hidden />{days(c.pending)} day(s) awaiting HR approval</p>}
          </div>
        );
      })}
    </div>
  );
}
