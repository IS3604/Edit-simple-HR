'use client';

import { useActionState, useState } from 'react';
import { BellRing } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FormMessage } from '@/components/ui/FormMessage';
import { useActionToast } from '@/components/ui/Toaster';
import { Avatar } from '@/components/ui/Avatar';
import { PROMPT_FIELDS, PROMPT_ROLES, type ProfilePrompt, type PromptField } from '@/lib/profile-prompt';
import type { ActionState } from '@/lib/types';
import { saveProfilePrompt } from './actions';

type Person = { id: string; name: string; role: string; missing: PromptField[] };
const short: Record<PromptField, string> = { date_of_birth: 'DOB', phone: 'Phone', emergency: 'Emergency' };

export function ProfilePromptSettings({ initial, people, total }: { initial: ProfilePrompt; people: Person[]; total: number }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(saveProfilePrompt, undefined);
  useActionToast(state, { refresh: true });
  const [on, setOn] = useState(initial.enabled);
  const [roles, setRoles] = useState(initial.roles);
  const [fields, setFields] = useState(initial.fields);
  const flip = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);
  const dirty = on !== initial.enabled || roles.join() !== initial.roles.join() || fields.join() !== initial.fields.join();
  // Live preview of who would be reminded with the current choices.
  const affected = people.filter((p) => roles.includes(p.role as never) && p.missing.some((m) => fields.includes(m)));
  const complete = total - affected.length;

  return (
    <form action={action} className="overflow-hidden rounded-xl border border-line bg-white shadow-card">
      <div className="flex flex-wrap items-start gap-4 border-b border-line px-5 py-4">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-brand-50 text-brand-700"><BellRing className="h-5 w-5" aria-hidden /></span>
        <div className="min-w-0 flex-1">
          <h2 className="text-[15px] font-semibold text-ink">Profile reminder</h2>
          <p className="text-[13px] text-ink-500">A popup each time people open the portal, until their details are filled. They can close it.</p>
        </div>
        <label className="relative inline-flex cursor-pointer items-center gap-2.5">
          <input type="checkbox" name="enabled" checked={on} onChange={(e) => setOn(e.target.checked)} className="peer sr-only" />
          <span className="relative h-6 w-11 rounded-full bg-line-strong transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-5 after:w-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-brand-600 peer-checked:after:translate-x-5 peer-focus-visible:ring-[3px] peer-focus-visible:ring-brand/25" />
          <span className="text-sm font-medium text-ink">{on ? 'On' : 'Off'}</span>
        </label>
      </div>

      <div className={`grid gap-6 px-5 py-5 transition-opacity md:grid-cols-[1fr_1fr_1.2fr] ${on ? '' : 'pointer-events-none opacity-50'}`} aria-disabled={!on}>
        <fieldset>
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">Who sees it</legend>
          <div className="space-y-1.5">
            {PROMPT_ROLES.map((r) => (
              <label key={r.key} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-ink hover:bg-subtle">
                <input type="checkbox" name="roles" value={r.key} checked={roles.includes(r.key)} onChange={() => setRoles(flip(roles, r.key))} className="h-4 w-4 accent-brand-600" disabled={!on} />
                {r.label}
              </label>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">Details to ask for</legend>
          <div className="space-y-1.5">
            {PROMPT_FIELDS.map((f) => (
              <label key={f.key} className="flex cursor-pointer items-center gap-2.5 rounded-lg px-2 py-1.5 text-sm text-ink hover:bg-subtle">
                <input type="checkbox" name="fields" value={f.key} checked={fields.includes(f.key)} onChange={() => setFields(flip(fields, f.key))} className="h-4 w-4 accent-brand-600" disabled={!on} />
                {f.label}
              </label>
            ))}
          </div>
        </fieldset>
        <div>
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-500">Who still needs to</p>
          <div className="mb-2.5 flex items-baseline gap-2">
            <span className="num text-2xl font-semibold text-ink">{affected.length}</span>
            <span className="text-[13px] text-ink-500">{affected.length === 1 ? 'person' : 'people'} · {complete} of {total} complete</span>
          </div>
          <div className="mb-3 h-1.5 overflow-hidden rounded-full bg-line-soft">
            <div className="h-full rounded-full bg-emerald-500 transition-[width] duration-500" style={{ width: `${total ? (complete / total) * 100 : 0}%` }} />
          </div>
          <ul className="max-h-40 space-y-1 overflow-y-auto rounded focus-visible:ring-[3px] focus-visible:ring-brand/25" tabIndex={0} aria-label="People with missing details">
            {affected.map((p) => (
              <li key={p.id} className="flex items-center gap-2 text-[13px]">
                <Avatar name={p.name} size="xs" />
                <span className="min-w-0 flex-1 truncate text-ink">{p.name}</span>
                <span className="shrink-0 text-xs text-ink-500">{p.missing.filter((m) => fields.includes(m)).map((m) => short[m]).join(', ')}</span>
              </li>
            ))}
            {affected.length === 0 && <li className="text-[13px] text-emerald-700">Everyone is up to date.</li>}
          </ul>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-3 border-t border-line bg-subtle/50 px-5 py-3">
        <FormMessage state={state} />
        <Button type="submit" size="sm" className="ml-auto" disabled={!dirty} loading={pending}>Save reminder</Button>
      </div>
    </form>
  );
}
