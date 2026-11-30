'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormMessage } from '@/components/ui/FormMessage';
import { setOwnPassword } from '../auth/actions';

export function SetPasswordForm() {
  const [state, action, pending] = useActionState(setOwnPassword, undefined);
  return (
    <form action={action} className="space-y-4">
      <div>
        <label htmlFor="password" className="label">New password</label>
        <input id="password" name="password" type="password" autoComplete="new-password" minLength={10} maxLength={72} required className="input" />
      </div>
      <div>
        <label htmlFor="confirm" className="label">Type it again</label>
        <input id="confirm" name="confirm" type="password" autoComplete="new-password" minLength={10} maxLength={72} required className="input" />
      </div>
      <Button type="submit" loading={pending} className="w-full justify-center">Save and sign in</Button>
      <FormMessage state={state} />
    </form>
  );
}
