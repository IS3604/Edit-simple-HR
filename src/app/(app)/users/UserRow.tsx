'use client';

import { useActionState, useState, useTransition } from 'react';
import { KeyRound } from 'lucide-react';
import { sendResetLink, updateUserAccess } from './actions';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { PersonCell } from '@/components/ui/Avatar';
import { Td, Tr } from '@/components/ui/Table';
import { toast, useActionToast } from '@/components/ui/Toaster';
import { ROLES, ROLE_LABEL, type Profile, type Role } from '@/lib/types';

export function UserRow({ user, isSelf }: { user: Profile; isSelf: boolean }) {
  const [state, action, pending] = useActionState(updateUserAccess, undefined);
  useActionToast(state);
  const [role, setRole] = useState<Role>(user.role);
  const [active, setActive] = useState(user.is_active);
  const dirty = role !== user.role || active !== user.is_active;
  const formId = `user-${user.id}`;
  const [sending, startSend] = useTransition();
  const sendReset = () => startSend(async () => {
    const r = await sendResetLink(user.id);
    if (r.success) { toast(r.success); return; }
    if (r.link) {
      try { await navigator.clipboard.writeText(r.link); toast(`${r.error ?? 'Email failed.'} The link is copied: send it to them yourself.`, 'error'); return; } catch { /* fall through */ }
    }
    toast(r.error ?? 'Couldn’t send the link.', 'error');
  });

  return (
    <Tr>
      <Td><PersonCell name={user.full_name || user.email} sub={isSelf ? `${user.email} · you` : user.email} /></Td>
      <Td>
        <select form={formId} name="role" value={role} onChange={(e) => setRole(e.target.value as Role)}
          disabled={isSelf || pending} className="input h-8 w-36 text-[13px]" aria-label={`Role for ${user.email}`}>
          {ROLES.map((r) => <option key={r} value={r}>{ROLE_LABEL[r]}</option>)}
        </select>
      </Td>
      <Td>
        <label className="relative inline-flex cursor-pointer items-center gap-2">
          <input form={formId} type="checkbox" name="is_active" checked={active} onChange={(e) => setActive(e.target.checked)}
            disabled={isSelf || pending} className="peer sr-only" />
          <span className="relative h-5 w-9 rounded-full bg-zinc-300 transition-colors after:absolute after:left-0.5 after:top-0.5 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-emerald-500 peer-checked:after:translate-x-4 peer-focus-visible:ring-[3px] peer-focus-visible:ring-brand/25 peer-disabled:opacity-50" />
          <Badge tone={active ? 'success' : 'muted'}>{active ? 'Active' : 'Inactive'}</Badge>
        </label>
      </Td>
      <Td align="right">
        <form id={formId} action={action}>
          <input type="hidden" name="id" value={user.id} />
          {!isSelf && (
            <span className="inline-flex items-center gap-2">
              <Button type="button" size="sm" variant="ghost" onClick={sendReset} loading={sending} disabled={!user.is_active}
                title={user.is_active ? `Email ${user.email} a link to set a new password` : 'Make them active first'}>
                <KeyRound className="h-3.5 w-3.5" /> Reset link
              </Button>
              <Button type="submit" size="sm" variant={dirty ? 'primary' : 'secondary'} disabled={!dirty} loading={pending}>Save</Button>
            </span>
          )}
        </form>
      </Td>
    </Tr>
  );
}
