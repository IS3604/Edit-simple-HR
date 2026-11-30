'use server';

import { redirect } from 'next/navigation';
import { createClient } from '@/lib/supabase/server';
import { validatePassword } from '@/lib/validation/employee';
import type { ActionState } from '@/lib/types';

/**
 * Step 1 — the invite link. The token is only used when the person presses the button,
 * so email scanners that open links don't use it up.
 */
export async function confirmInvite(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const tokenHash = String(fd.get('token_hash') ?? '');
  const type = String(fd.get('type') ?? 'recovery');
  if (!tokenHash || !['recovery', 'invite', 'email'].includes(type)) return { error: 'This link is incomplete. Ask HR to send a new invite.' };
  const supabase = await createClient();
  await supabase.auth.signOut(); // never continue as whoever was signed in on this device
  const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type: type as 'recovery' });
  if (error) return { error: 'This link has expired or was already used. Ask HR to send a new invite.' };
  redirect('/set-password');
}

/** Step 2 — they choose their password. */
export async function setOwnPassword(_prev: ActionState, fd: FormData): Promise<ActionState> {
  const password = String(fd.get('password') ?? '');
  const confirm = String(fd.get('confirm') ?? '');
  const pwError = validatePassword(password);
  if (pwError) return { error: pwError };
  if (password !== confirm) return { error: 'The two passwords don’t match.' };
  const supabase = await createClient();
  const { data: user } = await supabase.auth.getUser();
  if (!user.user) return { error: 'Your link has expired. Ask HR to send a new invite.' };
  const { error } = await supabase.auth.updateUser({ password });
  if (error) return { error: error.message.includes('different') ? 'Choose a password you haven’t used before.' : 'Could not save the password. Try again.' };
  redirect('/?welcome=1');
}
