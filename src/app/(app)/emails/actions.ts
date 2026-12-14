'use server';

import { revalidatePath } from 'next/cache';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { allowedSenders, formatFrom, isEmail, messageLayout, personalise, sendBatch, type Outgoing } from '@/lib/mailer';

export type SendState = { error?: string; success?: string; sentAt?: number } | undefined;

type Audience =
  | { kind: 'all' }
  | { kind: 'department'; values: string[] }
  | { kind: 'category'; values: string[] }
  | { kind: 'people'; ids: string[] };

type Recipient = { id: string; full_name: string; email: string };

function parseAudience(fd: FormData): Audience | string {
  const kind = String(fd.get('audience') ?? 'all');
  if (kind === 'all') return { kind };
  if (kind === 'department' || kind === 'category') {
    const values = fd.getAll(kind).map(String).filter(Boolean);
    return values.length ? { kind, values } : `Pick at least one ${kind}.`;
  }
  if (kind === 'people') {
    const ids = fd.getAll('people').map(String).filter(Boolean);
    return ids.length ? { kind, ids } : 'Pick at least one person.';
  }
  return 'Choose who gets this email.';
}

async function resolveRecipients(a: Audience): Promise<Recipient[]> {
  const admin = createAdminClient();
  let q = admin.from('employees').select('id, full_name, email').eq('status', 'active');
  if (a.kind === 'department') q = q.in('department', a.values);
  if (a.kind === 'category') q = q.in('category', a.values);
  if (a.kind === 'people') q = q.in('id', a.ids);
  const { data } = await q.order('full_name');
  const seen = new Set<string>();
  return ((data ?? []) as Recipient[]).filter((r) => isEmail(r.email) && !seen.has(r.email) && seen.add(r.email));
}

function describe(a: Audience, n: number) {
  if (a.kind === 'all') return `Everyone (${n})`;
  if (a.kind === 'people') return `${n} ${n === 1 ? 'person' : 'people'}`;
  const v = a.values.map((x) => (x === 'permanent_wfh' ? 'Permanent WFH' : x === 'office' ? 'Office / Hybrid' : x || 'No department'));
  return `${v.join(', ')} (${n})`;
}

async function readMessage(fd: FormData) {
  const senders = await allowedSenders();
  const from = String(fd.get('from') ?? '').trim().toLowerCase();
  const replyTo = String(fd.get('reply_to') ?? '').trim();
  const subject = String(fd.get('subject') ?? '').trim();
  const body = String(fd.get('body') ?? '').replace(/\r\n/g, '\n').trim();
  if (!senders.addresses.length) return { error: 'Email isn’t set up yet (EMAIL_FROM / RESEND_API_KEY).' } as const;
  if (!senders.addresses.includes(from)) return { error: 'Choose a sender address from the list.' } as const;
  if (replyTo && !isEmail(replyTo)) return { error: 'Reply-to must be an email address (or leave it empty).' } as const;
  if (subject.length < 2 || subject.length > 150) return { error: 'Subject: 2–150 characters.' } as const;
  if (body.length < 2 || body.length > 20000) return { error: 'Write a message (up to 20,000 characters).' } as const;
  return { from: formatFrom(senders.name, from), fromAddress: from, replyTo, subject, body };
}

const build = (r: Recipient, subject: string, body: string): Outgoing => {
  const text = personalise(body, r.full_name);
  return { to: r.email, subject: personalise(subject, r.full_name), html: messageLayout({ bodyText: text }), text };
};

export async function sendAnnouncement(_prev: SendState, fd: FormData): Promise<SendState> {
  const me = await requireProfile(['superadmin']);
  const test = fd.get('mode') === 'test';
  const msg = await readMessage(fd);
  if ('error' in msg) return { error: msg.error };

  if (test) {
    const r = await sendBatch([build({ id: me.id, full_name: me.full_name || me.email, email: me.email }, `[Test] ${msg.subject}`, msg.body)],
      { from: msg.from, replyTo: msg.replyTo || undefined });
    return r.delivered ? { success: `Test sent to ${me.email}.`, sentAt: Date.now() } : { error: r.error ?? 'Test email failed.' };
  }

  const audience = parseAudience(fd);
  if (typeof audience === 'string') return { error: audience };
  const people = await resolveRecipients(audience);
  if (!people.length) return { error: 'Nobody matches that selection.' };
  if (Number(fd.get('expected')) !== people.length) {
    return { error: `The recipient list changed (now ${people.length}). Check it and press Send again.` };
  }

  const res = await sendBatch(people.map((p) => build(p, msg.subject, msg.body)), { from: msg.from, replyTo: msg.replyTo || undefined });
  await createAdminClient().from('announcements').insert({
    sent_by: me.id, from_address: msg.fromAddress, reply_to: msg.replyTo, subject: msg.subject, body: msg.body,
    audience: { ...audience, label: describe(audience, people.length) },
    recipients: people.length, delivered: res.delivered, failed: res.failed,
  });
  revalidatePath('/emails');
  if (!res.delivered) return { error: res.error ?? 'Nothing was sent.' };
  return {
    success: res.failed ? `Sent to ${res.delivered} of ${people.length}. ${res.error ?? ''}` : `Sent to ${people.length} ${people.length === 1 ? 'person' : 'people'}.`,
    sentAt: Date.now(),
  };
}

/** Live recipient count for the composer (no email sent). */
export async function countRecipients(fd: FormData): Promise<{ count: number; error?: string }> {
  await requireProfile(['superadmin']);
  const a = parseAudience(fd);
  if (typeof a === 'string') return { count: 0, error: a };
  return { count: (await resolveRecipients(a)).length };
}

export async function saveEmailSettings(_prev: SendState, fd: FormData): Promise<SendState> {
  await requireProfile(['superadmin']);
  const senders = String(fd.get('senders') ?? '').split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter(Boolean);
  const { domain } = await allowedSenders();
  const bad = senders.find((s) => !isEmail(s) || (domain && !s.endsWith(`@${domain}`)));
  if (bad) return { error: domain ? `"${bad}" must be an @${domain} address (the domain verified for sending).` : `"${bad}" isn’t a valid email address.` };
  const supabase = await createClient();
  const { error } = await supabase.rpc('set_email_settings', {
    p_person: fd.get('celebrate_person') === 'on',
    p_team: fd.get('celebrate_team') === 'on',
    p_senders: senders,
  });
  if (error) return { error: error.message };
  revalidatePath('/emails');
  return { success: 'Settings saved.' };
}
