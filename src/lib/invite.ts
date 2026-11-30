import 'server-only';
import { headers } from 'next/headers';
import { createAdminClient } from '@/lib/supabase/admin';
import { layout, send } from '@/lib/email';
import { ROLE_LABEL, type Role } from '@/lib/types';

/** The site's public address: APP_URL, else the address this request came in on. */
export async function siteUrl(): Promise<string> {
  const env = (process.env.APP_URL ?? '').replace(/\/$/, '');
  if (env) return env;
  const h = await headers();
  const host = h.get('x-forwarded-host') ?? h.get('host') ?? '';
  const proto = h.get('x-forwarded-proto') ?? 'https';
  return host ? `${proto}://${host}` : '';
}

export type InviteResult = { sent: boolean; link?: string; error?: string };

/**
 * Emails a one-time "set up your account" link. The link opens /auth/confirm on this site,
 * which signs the person in and takes them to /set-password. Supabase sends nothing itself:
 * the link is generated with the admin API and delivered through Resend.
 * If email isn't configured or fails, the link is returned so the Superadmin can share it.
 */
export async function sendInvite(opts: { email: string; name: string; role: Role; reason?: 'invite' | 'reset' }): Promise<InviteResult> {
  const base = await siteUrl();
  if (!base) return { sent: false, error: 'Set APP_URL in Vercel so invite links point to your site.' };
  const { data, error } = await createAdminClient().auth.admin.generateLink({ type: 'recovery', email: opts.email });
  const hashed = data?.properties?.hashed_token;
  if (error || !hashed) return { sent: false, error: 'Could not create the invite link. Does this email have a login?' };
  const path = `/auth/confirm?token_hash=${encodeURIComponent(hashed)}&type=recovery`;
  const link = `${base}${path}`;
  const reset = opts.reason === 'reset';
  const html = layout(
    reset ? 'Set a new password' : `Welcome to EditSimple HR, ${opts.name.split(' ')[0]}`,
    [['Name', opts.name], ['Sign-in email', opts.email], ['Access', ROLE_LABEL[opts.role]]],
    { label: reset ? 'Set my password' : 'Set up my account', path },
    'Click the button to choose your own password. The link works once and expires after a while — ask HR for a new one if it stops working.',
    base,
  );
  const r = await send([opts.email], reset ? 'Set a new password for EditSimple HR' : 'You’re invited to EditSimple HR — set up your account', html);
  return r.ok ? { sent: true, link } : { sent: false, link, error: r.error };
}
