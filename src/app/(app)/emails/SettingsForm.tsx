'use client';

import { useActionState } from 'react';
import { Button } from '@/components/ui/Button';
import { FormMessage } from '@/components/ui/FormMessage';
import { useActionToast } from '@/components/ui/Toaster';
import { saveEmailSettings, type SendState } from './actions';

export function SettingsForm({ senders, defaultSender, domain, person, team }: {
  senders: string[]; defaultSender: string; domain: string; person: boolean; team: boolean;
}) {
  const [state, action, pending] = useActionState<SendState, FormData>(saveEmailSettings, undefined);
  useActionToast(state);
  return (
    <form action={action} className="p-5">
      <div className="space-y-5">
      <div>
        <label htmlFor="senders" className="label">Sender addresses</label>
        <textarea id="senders" name="senders" rows={3} className="input py-2 font-mono text-[13px]"
          defaultValue={senders.filter((s) => s !== defaultSender).join('\n')} placeholder={`hr@${domain || 'editsimple.in'}`} />
        <p className="mt-1.5 text-xs text-ink-500">
          One per line. {defaultSender && <><span className="font-mono">{defaultSender}</span> is always available. </>}
          {domain && <>Must end in @{domain} (the domain verified in Resend). No mailbox is needed unless you want replies.</>}
        </p>
      </div>
      <fieldset className="space-y-2.5">
        <legend className="label">Birthday & work-anniversary emails <span className="font-normal text-ink-400">(sent 9:00 am)</span></legend>
        <label className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" name="celebrate_person" defaultChecked={person} className="mt-0.5" />
          <span>Wish the person by email</span>
        </label>
        <label className="flex items-start gap-2.5 text-sm">
          <input type="checkbox" name="celebrate_team" defaultChecked={team} className="mt-0.5" />
          <span>Tell the whole team by email</span>
        </label>
        <p className="text-xs text-ink-500">HR always gets a phone notification. Add dates of birth on each employee’s page.</p>
      </fieldset>
      <FormMessage state={state} />
      <Button type="submit" variant="secondary" loading={pending}>Save settings</Button>
      </div>
    </form>
  );
}
