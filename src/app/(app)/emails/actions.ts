'use server';

import { revalidatePath } from 'next/cache';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { allowedSenders, cancelScheduled, deliver, formatFrom, isEmail, messageLayout, personalise, type Attachment, type Outgoing } from '@/lib/mailer';
import { siteUrl } from '@/lib/invite';
import { draftEmail, type Draft } from '@/lib/email-draft';
import { ATTACH_BUCKET, MAX_ATTACH_BYTES, type AttachmentRef } from '@/lib/email-limits';
import { parseAttachments, parseCc, parseSchedule } from '@/lib/email-parse';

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
  if (!senders.addresses.length || !process.env.RESEND_API_KEY) return { error: 'Email isn’t set up yet (EMAIL_FROM / RESEND_API_KEY).' } as const;
  if (!senders.addresses.includes(from)) return { error: 'Choose a sender address from the list.' } as const;
  if (replyTo && !isEmail(replyTo)) return { error: 'Reply-to must be an email address (or leave it empty).' } as const;
  if (subject.length < 2 || subject.length > 150) return { error: 'Subject: 2–150 characters.' } as const;
  if (body.length < 2 || body.length > 20000) return { error: 'Write a message (up to 20,000 characters).' } as const;
  return { from: formatFrom(senders.name, from), fromAddress: from, replyTo, subject, body };
}


async function loadAttachments(refs: AttachmentRef[]): Promise<Attachment[] | string> {
  const admin = createAdminClient();
  const out: Attachment[] = [];
  let total = 0;
  for (const r of refs) {
    const { data, error } = await admin.storage.from(ATTACH_BUCKET).download(r.path);
    if (error || !data) return `Couldn’t read “${r.name}”. Attach it again.`;
    const buf = Buffer.from(await data.arrayBuffer());
    total += buf.length;
    if (total > MAX_ATTACH_BYTES) return 'Attachments: 10 MB in total at most.';
    out.push({ filename: r.name, content: buf.toString('base64') });
  }
  return out;
}

const build = (r: { full_name: string; email: string }, subject: string, body: string, pixel?: string): Outgoing => {
  const text = personalise(body, r.full_name);
  return { to: r.email, subject: personalise(subject, r.full_name), html: messageLayout({ bodyText: text, pixel }), text };
};

export async function sendAnnouncement(_prev: SendState, fd: FormData): Promise<SendState> {
  const me = await requireProfile(['superadmin']);
  const test = fd.get('mode') === 'test';
  const msg = await readMessage(fd);
  if ('error' in msg) return { error: msg.error };
  const refs = parseAttachments(fd, me.id);
  if (typeof refs === 'string') return { error: refs };
  const files = refs.length ? await loadAttachments(refs) : [];
  if (typeof files === 'string') return { error: files };

  if (test) {
    const r = await deliver([build({ full_name: me.full_name || me.email, email: me.email }, `[Test] ${msg.subject}`, msg.body)],
      { from: msg.from, replyTo: msg.replyTo || undefined, attachments: files });
    return r.delivered ? { success: `Test sent to ${me.email}.`, sentAt: Date.now() } : { error: r.error ?? 'Test email failed.' };
  }

  const audience = parseAudience(fd);
  if (typeof audience === 'string') return { error: audience };
  const cc = parseCc(fd);
  if (typeof cc === 'string') return { error: cc };
  const when = parseSchedule(fd);
  if ('error' in when) return { error: when.error };
  const people = await resolveRecipients(audience);
  if (!people.length) return { error: 'Nobody matches that selection.' };
  if (Number(fd.get('expected')) !== people.length) {
    return { error: `The recipient list changed (now ${people.length}). Check it and press Send again.` };
  }

  // CC'd people get one copy each (greeted as "there"), not one per recipient.
  const peopleEmails = new Set(people.map((p) => p.email.toLowerCase()));
  const ccList = cc.filter((e) => !peopleEmails.has(e));
  const admin = createAdminClient();
  const base = await siteUrl();
  const annId = crypto.randomUUID();
  const rows = [
    ...people.map((p) => ({ id: crypto.randomUUID(), token: crypto.randomUUID(), announcement_id: annId, employee_id: p.id, name: p.full_name, email: p.email, kind: 'to' as const })),
    ...ccList.map((e) => ({ id: crypto.randomUUID(), token: crypto.randomUUID(), announcement_id: annId, employee_id: null, name: '', email: e, kind: 'cc' as const })),
  ];
  const { error: insErr } = await admin.from('announcements').insert({
    id: annId, sent_by: me.id, from_address: msg.fromAddress, reply_to: msg.replyTo, subject: msg.subject, body: msg.body,
    audience: { ...audience, label: describe(audience, people.length) },
    recipients: people.length, delivered: 0, failed: 0, cc: ccList, attachments: refs,
    status: when.at ? 'scheduled' : 'sent', scheduled_for: when.at,
  });
  if (insErr) { console.error('[emails] log insert', insErr); return { error: 'Couldn’t start the send (run the latest database update).' }; }
  await admin.from('announcement_recipients').insert(rows);

  const messages = rows.map((r) => build({ full_name: r.kind === 'cc' ? 'there' : r.name, email: r.email },
    msg.subject, msg.body, base ? `${base}/api/e/${r.token}` : undefined));
  const res = await deliver(messages, { from: msg.from, replyTo: msg.replyTo || undefined, scheduledAt: when.at ?? undefined, attachments: files });

  await admin.from('announcement_recipients').upsert(rows.map((r, i) => ({ ...r, provider_id: res.ids[i], delivered: Boolean(res.ids[i]) })), { onConflict: 'id' });
  const deliveredTo = res.ids.slice(0, people.length).filter(Boolean).length;
  await admin.from('announcements').update({
    delivered: deliveredTo, failed: people.length - deliveredTo, ...(res.delivered ? {} : { status: 'failed' }),
  }).eq('id', annId);
  revalidatePath('/emails');
  if (!res.delivered) return { error: res.error ?? 'Nothing was sent.' };
  const n = people.length, who = `${n} ${n === 1 ? 'person' : 'people'}${ccList.length ? ` + ${ccList.length} CC` : ''}`;
  const whenText = when.at ? new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }).format(new Date(when.at)) : '';
  return {
    success: res.failed ? `${when.at ? 'Scheduled' : 'Sent'} ${res.delivered} of ${rows.length}. ${res.error ?? ''}`
      : when.at ? `Scheduled for ${whenText} · ${who}.` : `Sent to ${who}.`,
    sentAt: Date.now(),
  };
}

/** Cancels a scheduled email that hasn't gone yet. */
export async function cancelAnnouncement(id: string): Promise<{ error?: string; success?: string }> {
  await requireProfile(['superadmin']);
  const admin = createAdminClient();
  const { data: a } = await admin.from('announcements').select('id, status, scheduled_for').eq('id', id).maybeSingle();
  if (!a || a.status !== 'scheduled') return { error: 'This email isn’t scheduled.' };
  if (new Date(a.scheduled_for as string).getTime() - Date.now() < 60_000) return { error: 'Too late: it’s going out now.' };
  const { data: recips } = await admin.from('announcement_recipients').select('provider_id').eq('announcement_id', id);
  const ids = ((recips ?? []) as { provider_id: string | null }[]).map((r) => r.provider_id).filter((x): x is string => Boolean(x) && x !== 'sent');
  const r = await cancelScheduled(ids);
  if (ids.length && !r.cancelled) return { error: r.error ?? 'Couldn’t cancel.' };
  await admin.from('announcements').update({ status: 'cancelled', cancelled_at: new Date().toISOString() }).eq('id', id);
  revalidatePath('/emails');
  return r.error ? { success: `Cancelled ${r.cancelled} of ${ids.length}. ${r.error}` } : { success: 'Scheduled email cancelled.' };
}

export type EmailDetail = {
  body: string; cc: string[]; attachments: AttachmentRef[]; reply_to: string;
  recipients: { name: string; email: string; kind: 'to' | 'cc'; delivered: boolean; opened_at: string | null; open_count: number }[];
};

export async function getEmailDetail(id: string): Promise<EmailDetail | { error: string }> {
  await requireProfile(['superadmin']);
  const supabase = await createClient();
  const [{ data: a }, { data: r }] = await Promise.all([
    supabase.from('announcements').select('body, cc, attachments, reply_to').eq('id', id).maybeSingle(),
    supabase.from('announcement_recipients').select('name, email, kind, delivered, opened_at, open_count').eq('announcement_id', id).order('name'),
  ]);
  if (!a) return { error: 'Email not found.' };
  return { body: a.body as string, cc: (a.cc as string[]) ?? [], attachments: (a.attachments as AttachmentRef[]) ?? [], reply_to: (a.reply_to as string) ?? '', recipients: (r ?? []) as EmailDetail['recipients'] };
}

export async function attachmentLink(path: string): Promise<{ url?: string; error?: string }> {
  await requireProfile(['superadmin']);
  const { data, error } = await createAdminClient().storage.from(ATTACH_BUCKET).createSignedUrl(path, 120, { download: true });
  return error || !data ? { error: 'File not available.' } : { url: data.signedUrl };
}

/** AI writes (or rewrites) the email from a short request. */
export async function aiDraft(request: string, current?: Draft): Promise<Draft | { error: string }> {
  await requireProfile(['superadmin']);
  const q = request.trim();
  if (q.length < 3) return { error: 'Say what the email is about.' };
  if (q.length > 1000) return { error: 'Keep the request under 1,000 characters.' };
  try { return await draftEmail(q, current); } catch (e) { return { error: (e as Error).message }; }
}

export type SavedTemplate = { id: string; name: string; subject: string; body: string; updated_at: string };

export async function saveTemplate(t: { id?: string; name: string; subject: string; body: string }): Promise<{ error?: string; template?: SavedTemplate }> {
  const me = await requireProfile(['superadmin']);
  const name = t.name.trim(), subject = t.subject.trim(), body = t.body.replace(/\r\n/g, '\n').trim();
  if (name.length < 1 || name.length > 60) return { error: 'Name: 1–60 characters.' };
  if (subject.length < 1 || subject.length > 150) return { error: 'Add a subject first.' };
  if (body.length < 1 || body.length > 20000) return { error: 'Write the message first.' };
  const supabase = await createClient();
  const row = { name, subject, body, updated_at: new Date().toISOString() };
  const q = t.id
    ? supabase.from('email_templates').update(row).eq('id', t.id).select('id, name, subject, body, updated_at').single()
    : supabase.from('email_templates').insert({ ...row, created_by: me.id }).select('id, name, subject, body, updated_at').single();
  const { data, error } = await q;
  if (error) return { error: error.message.includes('email_templates') ? 'Run the latest database update first.' : 'Couldn’t save the template.' };
  revalidatePath('/emails');
  const saved = data as SavedTemplate | null;
  return { template: saved?.id ? saved : { id: t.id ?? crypto.randomUUID(), ...row } };
}

export async function deleteTemplate(id: string): Promise<{ error?: string }> {
  await requireProfile(['superadmin']);
  const supabase = await createClient();
  const { error } = await supabase.from('email_templates').delete().eq('id', id);
  if (error) return { error: 'Couldn’t delete the template.' };
  revalidatePath('/emails');
  return {};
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
