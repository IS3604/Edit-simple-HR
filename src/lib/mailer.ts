import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { logoHtml } from '@/lib/email';

/**
 * Bulk / announcement email via Resend's batch API (one separate email per
 * recipient, so nobody sees anyone else's address). Used by the Emails page
 * and the daily birthday / anniversary job.
 */

export type Outgoing = { to: string; subject: string; html: string; text?: string };
export type BatchResult = { delivered: number; failed: number; error?: string };

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
export const isEmail = (s: string) => EMAIL_RE.test(s.trim());

/** "EditSimple HR <no-reply@editsimple.in>" → { name: 'EditSimple HR', address: 'no-reply@editsimple.in' } */
export function parseFrom(v: string | undefined) {
  const m = (v ?? '').match(/^\s*(.*?)\s*<([^>]+)>\s*$/);
  if (m) return { name: m[1].replace(/^"|"$/g, ''), address: m[2].trim().toLowerCase() };
  return { name: '', address: (v ?? '').trim().toLowerCase() };
}

const domainOf = (addr: string) => addr.split('@')[1] ?? '';

/**
 * Addresses the Superadmin may send from: the EMAIL_FROM address plus any
 * saved in settings, limited to EMAIL_FROM's domain (the one verified in Resend).
 */
export async function allowedSenders(): Promise<{ name: string; addresses: string[]; domain: string }> {
  const base = parseFrom(process.env.EMAIL_FROM);
  const domain = domainOf(base.address);
  let saved: string[] = [];
  try {
    const { data } = await createAdminClient().from('app_settings').select('email_senders').eq('id', 1).maybeSingle();
    saved = (data?.email_senders as string[] | null) ?? [];
  } catch { /* settings column missing → just EMAIL_FROM */ }
  const all = [...new Set([...saved, base.address].map((a) => a.trim().toLowerCase()).filter(Boolean))];
  return {
    name: base.name || 'EditSimple HR',
    addresses: all.filter((a) => isEmail(a) && (!domain || domainOf(a) === domain)),
    domain,
  };
}

export const formatFrom = (name: string, address: string) =>
  name ? `${name.replace(/[<>"]/g, '')} <${address}>` : address;

export type Attachment = { filename: string; content: string /* base64 */ };
export type DeliverOpts = { from: string; replyTo?: string; scheduledAt?: string; attachments?: Attachment[] };
export type DeliverResult = BatchResult & { ids: (string | null)[] };

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Sends one email per message and returns each provider id (null = failed), in order.
 * Without attachments: Resend batch API (100 per call). With attachments the batch API
 * can't be used, so emails go one by one, paced under Resend's rate limit.
 * scheduledAt (ISO) asks Resend to hold the emails until then.
 */
export async function deliver(messages: Outgoing[], opts: DeliverOpts): Promise<DeliverResult> {
  const key = process.env.RESEND_API_KEY;
  const ids: (string | null)[] = messages.map(() => null);
  if (!key) return { delivered: 0, failed: messages.length, ids, error: 'Email isn’t set up (RESEND_API_KEY).' };
  const payload = (m: Outgoing) => ({
    from: opts.from, to: [m.to], subject: m.subject, html: m.html,
    ...(m.text ? { text: m.text } : {}),
    ...(opts.replyTo ? { reply_to: opts.replyTo } : {}),
    ...(opts.scheduledAt ? { scheduled_at: opts.scheduledAt } : {}),
  });
  const headers = { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' };
  let error: string | undefined;
  const explain = (status: number, body: string) =>
    status === 403 || /domain/i.test(body) ? 'Resend refused the sender address. Check the domain is verified in Resend.'
      : status === 422 && /schedul/i.test(body) ? 'Resend refused the schedule time (too far ahead?).'
        : `Resend refused the emails (${status}).`;

  if (!opts.attachments?.length) {
    for (let i = 0; i < messages.length; i += 100) {
      const chunk = messages.slice(i, i + 100);
      try {
        const res = await fetch('https://api.resend.com/emails/batch', { method: 'POST', headers, body: JSON.stringify(chunk.map(payload)) });
        const text = await res.text();
        if (res.ok) {
          let data: { id: string }[] = [];
          try { data = (JSON.parse(text).data ?? []) as { id: string }[]; } catch { /* no ids returned */ }
          chunk.forEach((_, j) => { ids[i + j] = data[j]?.id ?? 'sent'; });
        } else { console.error('[mailer] batch failed', res.status, text); error = explain(res.status, text); }
      } catch (err) { console.error('[mailer] batch error', err); error = 'Could not reach the email service.'; }
    }
  } else {
    for (let i = 0; i < messages.length; i++) {
      for (let attempt = 0; attempt < 4; attempt++) {
        try {
          const res = await fetch('https://api.resend.com/emails', {
            method: 'POST', headers, body: JSON.stringify({ ...payload(messages[i]), attachments: opts.attachments }),
          });
          const text = await res.text();
          if (res.status === 429) { await sleep(1000 * (attempt + 1)); continue; }
          if (res.ok) { try { ids[i] = JSON.parse(text).id ?? 'sent'; } catch { ids[i] = 'sent'; } }
          else { console.error('[mailer] send failed', res.status, text); error = explain(res.status, text); }
        } catch (err) { console.error('[mailer] send error', err); error = 'Could not reach the email service.'; }
        break;
      }
      if (i < messages.length - 1) await sleep(550);
    }
  }
  const delivered = ids.filter(Boolean).length;
  return { delivered, failed: messages.length - delivered, ids, error };
}

/** Cancels emails Resend is holding for later. Returns how many were cancelled. */
export async function cancelScheduled(ids: string[]): Promise<{ cancelled: number; error?: string }> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { cancelled: 0, error: 'Email isn’t set up (RESEND_API_KEY).' };
  let cancelled = 0, error: string | undefined;
  for (const id of ids) {
    for (let attempt = 0; attempt < 4; attempt++) {
      try {
        const res = await fetch(`https://api.resend.com/emails/${encodeURIComponent(id)}/cancel`, { method: 'POST', headers: { Authorization: `Bearer ${key}` } });
        if (res.status === 429) { await sleep(1000 * (attempt + 1)); continue; }
        if (res.ok) cancelled++;
        else { const t = await res.text(); console.error('[mailer] cancel failed', res.status, t); error = 'Some emails could not be cancelled (they may have gone already).'; }
      } catch { error = 'Could not reach the email service.'; }
      break;
    }
    await sleep(550);
  }
  return { cancelled, error };
}

export async function sendBatch(messages: Outgoing[], opts: { from: string; replyTo?: string }): Promise<BatchResult> {
  const key = process.env.RESEND_API_KEY;
  if (!key) return { delivered: 0, failed: messages.length, error: 'Email isn’t set up (RESEND_API_KEY).' };
  let delivered = 0, failed = 0, error: string | undefined;
  for (let i = 0; i < messages.length; i += 100) {
    const chunk = messages.slice(i, i + 100);
    try {
      const res = await fetch('https://api.resend.com/emails/batch', {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify(chunk.map((m) => ({
          from: opts.from, to: [m.to], subject: m.subject, html: m.html,
          ...(m.text ? { text: m.text } : {}),
          ...(opts.replyTo ? { reply_to: opts.replyTo } : {}),
        }))),
      });
      if (res.ok) delivered += chunk.length;
      else {
        failed += chunk.length;
        const body = await res.text();
        console.error('[mailer] batch failed', res.status, body);
        error = res.status === 403 || /domain/i.test(body)
          ? 'Resend refused the sender address. Check the domain is verified in Resend.'
          : `Resend refused the emails (${res.status}).`;
      }
    } catch (err) {
      console.error('[mailer] batch error', err);
      failed += chunk.length;
      error = 'Could not reach the email service.';
    }
  }
  return { delivered, failed, error };
}

const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

/** Plain text → safe HTML paragraphs; bare https:// links become clickable. */
export function textToHtml(text: string) {
  return text
    .replace(/\r\n/g, '\n')
    .trim()
    .split(/\n{2,}/)
    .map((p) => {
      const html = esc(p)
        .replace(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g, '<a href="$1" style="color:#B4471C">$1</a>')
        .replace(/\n/g, '<br>');
      return `<p style="margin:0 0 14px;font-size:15px;line-height:1.6">${html}</p>`;
    })
    .join('');
}

/** Letter-style email: header, optional heading, message body, small footer. */
export function messageLayout(opts: { heading?: string; bodyText: string; footer?: string; pixel?: string }) {
  return `<!doctype html><html><body style="margin:0;background:#F5F5F4;font-family:-apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1C1917">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:560px;background:#fff;border:1px solid #E7E5E4;border-radius:10px">
    <tr><td style="padding:22px 28px;border-bottom:1px solid #F0EEEC">${logoHtml()}</td></tr>
    <tr><td style="padding:24px 28px 12px">
      ${opts.heading ? `<h1 style="margin:0 0 16px;font-size:19px;font-weight:600">${esc(opts.heading)}</h1>` : ''}
      ${textToHtml(opts.bodyText)}
    </td></tr>
  </table>
  <p style="font-size:12px;color:#A8A29E;margin:14px 0 0">${esc(opts.footer ?? 'Sent from EditSimple HR.')}</p>
  </td></tr></table>${opts.pixel ? `<img src="${esc(opts.pixel)}" width="1" height="1" alt="" style="display:block;width:1px;height:1px;border:0;opacity:0">` : ''}</body></html>`;
}

/** Replace {first_name} / {name} placeholders per recipient. */
export function personalise(text: string, fullName: string) {
  const first = fullName.split(' ')[0] || fullName;
  return text.replace(/\{\s*first_name\s*\}/gi, first).replace(/\{\s*name\s*\}/gi, fullName);
}
