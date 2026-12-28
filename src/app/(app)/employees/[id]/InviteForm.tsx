'use client';

import { useActionState, useState } from 'react';
import { Check, Copy, KeyRound, Mail } from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { FormMessage } from '@/components/ui/FormMessage';
import { useActionToast } from '@/components/ui/Toaster';
import { sendEmployeeInvite } from '../actions';

export function InviteForm({ id, email, signedInBefore }: { id: string; email: string; signedInBefore: boolean }) {
  const [state, action, pending] = useActionState(sendEmployeeInvite, undefined);
  useActionToast(state);
  const [copied, setCopied] = useState(false);
  return (
    <form action={action} className="space-y-3">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="reason" value={signedInBefore ? 'reset' : 'invite'} />
      {signedInBefore ? (
        <p className="text-[13px] text-ink-600">Forgot their password? Email <strong className="font-medium text-ink">{email}</strong> a one-time link to set a new one. Their current password keeps working until they do.</p>
      ) : (
        <p className="text-[13px] text-ink-600">They haven’t signed in yet. Email <strong className="font-medium text-ink">{email}</strong> a “Set up my account” link.</p>
      )}
      <Button type="submit" loading={pending}>
        {signedInBefore ? <><KeyRound className="h-4 w-4" /> Send password reset link</> : <><Mail className="h-4 w-4" /> Send invite email</>}
      </Button>
      <FormMessage state={state} />
      {state?.link && (
        <div className="flex items-center gap-2 rounded-lg bg-zinc-50 p-2 ring-1 ring-line">
          <input readOnly value={state.link} aria-label="Link to share" className="input h-8 flex-1 font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
          <button type="button" onClick={() => { navigator.clipboard?.writeText(state.link!); setCopied(true); }}
            className="inline-flex h-8 items-center gap-1 rounded-md border border-line bg-white px-2.5 text-xs font-medium text-ink hover:bg-zinc-50">
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />} {copied ? 'Copied' : 'Copy'}
          </button>
        </div>
      )}
    </form>
  );
}
