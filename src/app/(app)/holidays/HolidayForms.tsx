'use client';

import { useActionState, useEffect, useRef, useState } from 'react';
import { Check, Moon, Sparkles } from 'lucide-react';
import type { TemplateHoliday } from '@/lib/holiday-templates';
import { Button } from '@/components/ui/Button';
import { FormMessage } from '@/components/ui/FormMessage';
import { useActionToast } from '@/components/ui/Toaster';
import { addHoliday, addTemplateHolidays, deleteHoliday, saveWeekend } from './actions';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function AddHolidayForm() {
  const [state, action, pending] = useActionState(addHoliday, undefined);
  useActionToast(state);
  const ref = useRef<HTMLFormElement>(null);
  useEffect(() => { if (state?.success) ref.current?.reset(); }, [state]);
  return (
    <form ref={ref} action={action} className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="holiday_date" className="label">Date</label>
          <input id="holiday_date" name="holiday_date" type="date" required className="input" />
        </div>
        <div>
          <label htmlFor="hname" className="label">Name</label>
          <input id="hname" name="name" required maxLength={80} className="input" placeholder="Diwali" />
        </div>
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" loading={pending}>Add holiday</Button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

export function DeleteHolidayButton({ id }: { id: string }) {
  const [state, action, pending] = useActionState(deleteHoliday, undefined);
  useActionToast(state);
  return (
    <form action={action}>
      <input type="hidden" name="id" value={id} />
      <Button type="submit" size="sm" variant="ghost" loading={pending} className="text-ink-500 hover:text-red-600">Remove</Button>
    </form>
  );
}

export function WeekendForm({ current }: { current: number[] }) {
  const [state, action, pending] = useActionState(saveWeekend, undefined);
  useActionToast(state);
  return (
    <form action={action} className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {DAY_NAMES.map((d, i) => (
          <label key={d} className="cursor-pointer">
            <input type="checkbox" name="weekend" value={i} defaultChecked={current.includes(i)} className="peer sr-only" />
            <span className="inline-flex h-8 min-w-[44px] items-center justify-center rounded-lg border border-line px-2 text-[13px] text-ink-600 transition-colors peer-checked:border-brand peer-checked:bg-brand-50 peer-checked:font-medium peer-checked:text-brand-700 peer-focus-visible:ring-[3px] peer-focus-visible:ring-brand/25">{d}</span>
          </label>
        ))}
      </div>
      <div className="flex items-center gap-3">
        <Button type="submit" variant="secondary" loading={pending}>Save weekend days</Button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}

/** Ready-made list: tick what applies and add them in one go. */
export function TemplateHolidays({ year, list, full, taken, weekend }: { year: number; list: TemplateHoliday[]; full: boolean; taken: string[]; weekend: number[] }) {
  const [state, action, pending] = useActionState(addTemplateHolidays, undefined);
  useActionToast(state, { refresh: true });
  const takenSet = new Set(taken);
  const open = list.filter((h) => !takenSet.has(h.date));
  const [picked, setPicked] = useState<Set<string>>(() => new Set(open.map((h) => h.date)));
  const key = `${year}|${taken.join(',')}`;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { setPicked(new Set(list.filter((h) => !taken.includes(h.date)).map((h) => h.date))); }, [key]);
  const toggle = (d: string) => setPicked((p) => { const n = new Set(p); if (n.has(d)) n.delete(d); else n.add(d); return n; });
  const count = open.filter((h) => picked.has(h.date)).length;

  if (!open.length) {
    return <p className="flex items-center gap-2 text-sm text-ink-600"><Check className="h-4 w-4 text-emerald-600" aria-hidden /> Every holiday on the {year} list is added.</p>;
  }
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="year" value={year} />
      <div className="flex items-center justify-between text-xs text-ink-500">
        <span>{full ? 'Central Govt. gazetted list' : 'National holidays only'} · {list.length}</span>
        <span className="flex gap-3">
          <button type="button" className="font-medium text-brand-700 hover:underline" onClick={() => setPicked(new Set(open.map((h) => h.date)))}>All</button>
          <button type="button" className="font-medium text-ink-600 hover:underline" onClick={() => setPicked(new Set())}>None</button>
        </span>
      </div>
      <ul className="stagger max-h-[340px] divide-y divide-line-soft overflow-y-auto rounded-lg border border-line">
        {list.map((h) => {
          const d = new Date(`${h.date}T00:00:00Z`);
          const done = takenSet.has(h.date);
          const off = weekend.includes(d.getUTCDay());
          return (
            <li key={h.date}>
              <label className={`flex items-center gap-3 px-3 py-2 text-sm ${done ? 'cursor-default bg-subtle text-ink-500' : 'cursor-pointer hover:bg-subtle'}`}>
                <input type="checkbox" name="date" value={h.date} disabled={done} checked={done || picked.has(h.date)} onChange={() => toggle(h.date)}
                  className="h-4 w-4 rounded border-line-strong accent-brand-600" />
                <span className="num w-[86px] shrink-0 text-xs text-ink-600">{d.toLocaleString('en-IN', { day: '2-digit', month: 'short', weekday: 'short', timeZone: 'UTC' })}</span>
                <span className="min-w-0 flex-1 truncate font-medium">{h.name}</span>
                {h.moon && !done && <Moon className="h-3.5 w-3.5 shrink-0 text-ink-400" aria-label="Date depends on moon sighting" />}
                {done ? <span className="text-2xs font-medium uppercase tracking-wide">Added</span>
                  : off ? <span className="rounded bg-line-soft px-1.5 py-0.5 text-2xs font-medium text-ink-600">Weekend</span> : null}
              </label>
            </li>
          );
        })}
      </ul>
      {list.some((h) => h.moon) && <p className="flex items-center gap-1.5 text-xs text-ink-500"><Moon className="h-3 w-3" aria-hidden /> Depends on moon sighting; may move by a day.</p>}
      <div className="flex items-center gap-3">
        <Button type="submit" loading={pending} disabled={!count}><Sparkles className="h-4 w-4" aria-hidden /> Add {count} holiday{count === 1 ? '' : 's'}</Button>
        <FormMessage state={state} />
      </div>
    </form>
  );
}
