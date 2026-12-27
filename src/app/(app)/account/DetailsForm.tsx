'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormMessage } from '@/components/ui/FormMessage';
import { useActionToast } from '@/components/ui/Toaster';
import type { ActionState } from '@/lib/types';
import { updateMyDetails } from './details';

type Details = { phone: string; date_of_birth: string | null; emergency_name: string; emergency_relation: string; emergency_phone: string };

function F({ label, name, hint, ...props }: { label: string; name: string; hint?: string } & React.InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label htmlFor={`d-${name}`} className="label">{label}</label>
      <input id={`d-${name}`} name={name} className="input" {...props} />
      {hint && <p className="hint">{hint}</p>}
    </div>
  );
}

export function DetailsForm({ details }: { details: Details }) {
  const [state, action, pending] = useActionState<ActionState, FormData>(updateMyDetails, undefined);
  useActionToast(state);
  return (
    <form action={action} className="space-y-5">
      <div className="grid gap-4 sm:grid-cols-2">
        <F label="Phone" name="phone" type="tel" autoComplete="tel" defaultValue={details.phone} placeholder="+91 98765 43210" />
        <F label="Date of birth" name="date_of_birth" type="date" defaultValue={details.date_of_birth ?? ''} min="1940-01-01" max="2015-12-31"
          hint="Only the day and month are shown to colleagues, for birthday wishes." />
      </div>
      <fieldset className="rounded-lg border border-line p-4">
        <legend className="px-1 text-[13px] font-medium text-ink">Emergency contact</legend>
        <div className="grid gap-4 sm:grid-cols-3">
          <F label="Name" name="emergency_name" autoComplete="off" defaultValue={details.emergency_name} maxLength={80} />
          <F label="Relation" name="emergency_relation" autoComplete="off" defaultValue={details.emergency_relation} maxLength={40} placeholder="e.g. Mother" />
          <F label="Phone" name="emergency_phone" type="tel" autoComplete="off" defaultValue={details.emergency_phone} />
        </div>
        <p className="hint mt-3">Only HR can see your phone number and emergency contact.</p>
      </fieldset>
      <FormMessage state={state} />
      <Button type="submit" loading={pending}>Save details</Button>
    </form>
  );
}
