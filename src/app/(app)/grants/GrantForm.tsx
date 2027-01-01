'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FormMessage } from '@/components/ui/FormMessage';
import { useActionToast } from '@/components/ui/Toaster';
import { days as fmtDays } from '@/lib/format';
import { grantSpecial } from './actions';

export type GrantEmployee = { id: string; label: string; casual: number; earned: number; wfh: number; permanentWfh: boolean };
type Kind = 'casual' | 'earned' | 'wfh';
const KIND_LABEL: Record<Kind, string> = { casual: 'CL', earned: 'EL', wfh: 'WFH' };

export function GrantForm({ employees }: { employees: GrantEmployee[] }) {
  const [state, action, pending] = useActionState(grantSpecial, undefined);
  useActionToast(state, { refresh: true });
  const ref = useRef<HTMLFormElement>(null);
  const reasonRef = useRef<HTMLTextAreaElement>(null);
  const [direction, setDirection] = useState<'add' | 'deduct'>('add');
  const [empId, setEmpId] = useState('');
  const [kind, setKind] = useState<Kind>('casual');
  const [amount, setAmount] = useState('');
  useEffect(() => { if (state?.success) { ref.current?.reset(); setAmount(''); } }, [state]);

  const emp = employees.find((e) => e.id === empId);
  const kinds: Kind[] = emp?.permanentWfh ? ['casual', 'earned'] : ['casual', 'earned', 'wfh'];
  useEffect(() => { if (!kinds.includes(kind)) setKind('casual'); }, [kinds, kind]);
  const current = emp ? emp[kind] : null;
  const n = Number(amount) || 0;
  const after = current === null ? null : direction === 'add' ? current + n : current - n;
  const tooMuch = direction === 'deduct' && after !== null && after < 0;
  const deduct = direction === 'deduct';

  return (
    <form ref={ref} action={action} className="space-y-4">
      <div className="grid grid-cols-2 gap-1 rounded-lg bg-subtle p-1 ring-1 ring-inset ring-line-soft">
        {(['add', 'deduct'] as const).map((d) => (
          <label key={d} className={`flex cursor-pointer items-center justify-center gap-1.5 rounded-md py-1.5 text-[13px] font-medium transition-all ${
            direction === d ? (d === 'add' ? 'bg-white text-emerald-700 shadow-xs ring-1 ring-emerald-200' : 'bg-white text-red-700 shadow-xs ring-1 ring-red-200') : 'text-ink-500 hover:text-ink'}`}>
            <input type="radio" name="direction" value={d} checked={direction === d} onChange={() => setDirection(d)} className="sr-only" />
            {d === 'add' ? <Plus className="h-3.5 w-3.5" /> : <Minus className="h-3.5 w-3.5" />}
            {d === 'add' ? 'Add days' : 'Deduct days'}
          </label>
        ))}
      </div>

      <div>
        <label htmlFor="employee_id" className="label">Employee</label>
        <select id="employee_id" name="employee_id" required value={empId} onChange={(e) => setEmpId(e.target.value)} className="input">
          <option value="" disabled>Select…</option>
          {employees.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
        </select>
        {emp && (
          <div className="mt-2 flex flex-wrap gap-1.5">
            {kinds.map((k) => (
              <span key={k} className="rounded-md bg-zinc-100 px-2 py-0.5 text-xs text-ink-600">
                {KIND_LABEL[k]} <strong className={`font-semibold ${emp[k] < 0 ? 'text-red-600' : 'text-ink'}`}>{fmtDays(emp[k])}</strong>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="leave_type" className="label">Type</label>
          <select id="leave_type" name="leave_type" required className="input" value={kind} onChange={(e) => setKind(e.target.value as Kind)}>
            <option value="casual">Casual Leave</option>
            <option value="earned">Earned Leave</option>
            {kinds.includes('wfh') && <option value="wfh">WFH (this month)</option>}
          </select>
        </div>
        <div>
          <label htmlFor="days" className="label">Days</label>
          <input id="days" name="days" type="number" min={0.5} max={31} step={0.5} required className="input"
            value={amount} onChange={(e) => setAmount(e.target.value)} />
        </div>
      </div>
      <div className="-mt-1 flex flex-wrap gap-1.5" aria-label="Quick amounts">
        {[0.5, 1, 2, 3, 5].map((v) => (
          <button key={v} type="button" onClick={() => setAmount(String(v))}
            className={`num rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors ${Number(amount) === v ? (deduct ? 'border-red-300 bg-red-50 text-red-800' : 'border-emerald-300 bg-emerald-50 text-emerald-800') : 'border-line text-ink-600 hover:border-line-strong'}`}>
            {deduct ? '−' : '+'}{v}
          </button>
        ))}
      </div>

      {emp && n > 0 && after !== null && (
        tooMuch ? (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-[13px] text-red-700">Only {fmtDays(current ?? 0)} {KIND_LABEL[kind]} available, so {fmtDays(n)} can’t be deducted.</p>
        ) : (
          <div className={`panel-in flex items-center justify-between gap-3 rounded-xl px-4 py-3 ring-1 ring-inset ${deduct ? 'bg-red-50/70 ring-red-100' : 'bg-emerald-50/70 ring-emerald-100'}`}>
            <span className="text-xs font-medium text-ink-600">{KIND_LABEL[kind]} balance</span>
            <span className="num flex items-center gap-2.5 text-lg font-semibold">
              <span className="text-ink-500">{fmtDays(current ?? 0)}</span>
              <span className={`text-sm ${deduct ? 'text-red-500' : 'text-emerald-600'}`} aria-hidden>→</span>
              <span className={deduct ? 'text-red-700' : 'text-emerald-700'}>{fmtDays(after)}</span>
            </span>
          </div>
        )
      )}

      <div>
        <label htmlFor="reason" className="label">Reason</label>
        <textarea ref={reasonRef} id="reason" name="reason" rows={2} maxLength={500} required className="input"
          placeholder={deduct ? 'e.g. Unapproved absence, correction' : 'e.g. Marriage leave, compensatory off'} />
        <div className="mt-1.5 flex flex-wrap gap-1.5">
          {(deduct ? ['Unapproved absence', 'Correction', 'Advance leave adjusted'] : ['Compensatory off', 'Marriage leave', 'Weekend work', 'Correction']).map((r) => (
            <button key={r} type="button" onClick={() => { if (reasonRef.current) { reasonRef.current.value = r; reasonRef.current.focus(); } }}
              className="rounded-full bg-subtle px-2.5 py-0.5 text-xs text-ink-600 transition-colors hover:bg-line-soft hover:text-ink">{r}</button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit" loading={pending} disabled={tooMuch} variant={deduct ? 'danger' : 'primary'}>
          {deduct ? 'Deduct days' : 'Add days'}
        </Button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
