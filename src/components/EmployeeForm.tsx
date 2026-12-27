'use client';

import Link from 'next/link';
import { useActionState, useState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormMessage } from '@/components/ui/FormMessage';
import { useActionToast } from '@/components/ui/Toaster';
import { CATEGORIES, CATEGORY_LABEL, ROLES, ROLE_LABEL, type ActionState, type Employee } from '@/lib/types';

type Props = {
  action: (prev: ActionState, fd: FormData) => Promise<ActionState>;
  employee?: Employee; // present = edit mode
};

export function EmployeeForm({ action, employee }: Props) {
  const [state, formAction, pending] = useActionState(action, undefined);
  const isNew = !employee;
  useActionToast(state);

  return (
    <form action={formAction} className="space-y-6">
      {employee && <input type="hidden" name="id" value={employee.id} />}

      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Full name" name="full_name" defaultValue={employee?.full_name} required />
        <Field label="Employee ID" name="employee_code" defaultValue={employee?.employee_code} required placeholder="ES-014" />
        {isNew ? (
          <Field label="Work email" name="email" type="email" required placeholder="name@editsimple.com" />
        ) : (
          <div>
            <span className="label">Work email</span>
            <p className="input flex items-center bg-canvas text-ink-500">{employee.email}</p>
          </div>
        )}
        <Field label="Joining date" name="joining_date" type="date" defaultValue={employee?.joining_date} required />
        <Field label="Date of birth (optional)" name="date_of_birth" type="date" defaultValue={employee?.date_of_birth ?? undefined} min="1940-01-01" max="2015-12-31" />
        <Field label="Phone (optional)" name="phone" type="tel" defaultValue={employee?.phone ?? ''} placeholder="+91 98765 43210" />
        <Field label="Emergency contact name (optional)" name="emergency_name" defaultValue={employee?.emergency_name ?? ''} />
        <Field label="Relation" name="emergency_relation" defaultValue={employee?.emergency_relation ?? ''} placeholder="e.g. Mother" />
        <Field label="Emergency contact phone" name="emergency_phone" type="tel" defaultValue={employee?.emergency_phone ?? ''} />
        <Field label="Department" name="department" defaultValue={employee?.department} placeholder="Design" />
        <Field label="Designation" name="designation" defaultValue={employee?.designation} placeholder="Video Editor" />
        <div>
          <label htmlFor="category" className="label">Category</label>
          <select id="category" name="category" defaultValue={employee?.category ?? ''} required className="input">
            <option value="" disabled>Select…</option>
            {CATEGORIES.map((c) => (
              <option key={c} value={c}>{CATEGORY_LABEL[c]}</option>
            ))}
          </select>
        </div>
        {isNew && (
          <div>
            <label htmlFor="role" className="label">Portal role</label>
            <select id="role" name="role" defaultValue="employee" className="input">
              {ROLES.map((r) => (
                <option key={r} value={r}>{ROLE_LABEL[r]}</option>
              ))}
            </select>
          </div>
        )}
      </div>

      {isNew && <LoginSetup />}

      <FormMessage state={state} />
      <div className="flex flex-wrap items-center gap-2 border-t border-line pt-5">
        <Button type="submit" loading={pending}>
          {isNew ? 'Add employee' : 'Save changes'}
        </Button>
        {isNew && (
          <Link href="/employees" className="inline-flex h-9 items-center rounded-lg px-3 text-sm text-ink-500 hover:bg-black/[0.04] hover:text-ink">Cancel</Link>
        )}
      </div>
    </form>
  );
}

function Field({
  label,
  name,
  ...rest
}: { label: string; name: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={name} className="label">{label}</label>
      <input id={name} name={name} className="input" {...rest} />
    </div>
  );
}

/** New employee's sign-in: invite email (default) or a temporary password. */
function LoginSetup() {
  const [mode, setMode] = useState<'invite' | 'password'>('invite');
  return (
    <fieldset className="rounded-lg border border-dashed border-line bg-zinc-50/60 p-4">
      <legend className="px-1 text-[13px] font-medium text-ink">Sign-in</legend>
      <div className="grid gap-2 sm:grid-cols-2">
        {([['invite', 'Email an invite', 'They get a link and choose their own password.'], ['password', 'Set a temporary password', 'You share it with them yourself.']] as const).map(([v, t, d]) => (
          <label key={v} className={`flex cursor-pointer gap-2.5 rounded-lg border bg-white p-3 text-[13px] ${mode === v ? 'border-brand-300 ring-2 ring-brand/10' : 'border-line'}`}>
            <input type="radio" name="login" value={v} checked={mode === v} onChange={() => setMode(v)} className="mt-0.5 accent-brand" />
            <span><span className="block font-medium text-ink">{t}</span><span className="text-ink-500">{d}</span></span>
          </label>
        ))}
      </div>
      {mode === 'password' && (
        <div className="mt-3">
          <Field label="Temporary password" name="password" type="password" autoComplete="new-password" placeholder="At least 10 characters" />
          <p className="hint">They can change it under My account.</p>
        </div>
      )}
      <p className="hint mt-2">If this email already has a login, it’s linked and nothing is sent.</p>
    </fieldset>
  );
}
