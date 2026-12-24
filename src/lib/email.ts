import 'server-only';
import { createAdminClient } from '@/lib/supabase/admin';
import { days as fmtDays, formatDate } from '@/lib/format';
import { LEAVE_LABEL, LEAVE_SHORT, type LeaveType } from '@/lib/types';
import { pushToProfile, pushToRoles } from '@/lib/push';

/**
 * Transactional email via Resend (https://resend.com). Optional:
 * if RESEND_API_KEY or EMAIL_FROM is missing, emails are skipped silently.
 * Called from next/server `after()` so it never slows down the UI.
 */
export async function send(to: string[], subject: string, html: string): Promise<{ ok: boolean; error?: string }> {
  const key = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM;
  const recipients = [...new Set(to.filter(Boolean))];
  if (!key || !from) return { ok: false, error: 'Email isn’t set up (RESEND_API_KEY / EMAIL_FROM).' };
  if (recipients.length === 0) return { ok: false, error: 'No recipient.' };
  try {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ from, to: recipients, subject, html }),
    });
    if (!res.ok) {
      const text = await res.text();
      console.error('[email] send failed', res.status, text);
      return { ok: false, error: `Resend refused the email (${res.status}).` };
    }
    return { ok: true };
  } catch (err) {
    console.error('[email] send error', err);
    return { ok: false, error: 'Could not reach the email service.' };
  }
}

const appUrl = () => (process.env.APP_URL ?? '').replace(/\/$/, '');

/** The real EditSimple logo (falls back to the text wordmark when no site address is known). */
export function logoHtml(base?: string) {
  const url = (base ?? appUrl()).replace(/\/$/, '');
  return url
    ? `<img src="${url}/logo.png" width="64" height="38" alt="EditSimple" style="display:inline-block;vertical-align:middle;border:0;width:64px;height:auto">`
      + `<span style="color:#A29D99;font-size:12px;vertical-align:middle;margin-left:8px">HR</span>`
    : `<span style="font-weight:800;color:#EE6A3F">EDIT</span><span style="font-weight:800;color:#211B17"> SIMPLE</span><span style="color:#A29D99;font-size:13px"> · HR</span>`;
}
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));

export function layout(title: string, rows: [string, string][], cta?: { label: string; path: string }, note?: string, baseUrl?: string) {
  const url = baseUrl ?? appUrl();
  return `<!doctype html><html><body style="margin:0;background:#F7F6F4;font-family:-apple-system,Segoe UI,Roboto,sans-serif;color:#1C1917">
  <table width="100%" cellpadding="0" cellspacing="0" style="padding:32px 16px"><tr><td align="center">
  <table width="100%" cellpadding="0" cellspacing="0" style="max-width:520px;background:#fff;border:1px solid #E9E6E2;border-radius:12px">
    <tr><td style="padding:24px 28px 8px">${logoHtml(url)}</td></tr>
    <tr><td style="padding:8px 28px 4px;font-size:18px;font-weight:600">${esc(title)}</td></tr>
    <tr><td style="padding:12px 28px">
      <table width="100%" cellpadding="0" cellspacing="0" style="font-size:14px">
        ${rows.map(([k, v]) => `<tr><td style="padding:6px 0;color:#78716C;width:120px">${esc(k)}</td><td style="padding:6px 0">${esc(v)}</td></tr>`).join('')}
      </table>
      ${note ? `<p style="font-size:13px;color:#57514C;margin:12px 0 0">${esc(note)}</p>` : ''}
    </td></tr>
    ${cta && url ? `<tr><td style="padding:12px 28px 28px"><a href="${url}${cta.path}" style="display:inline-block;background:#EE6A3F;color:#fff;text-decoration:none;font-weight:600;font-size:14px;padding:10px 18px;border-radius:8px">${esc(cta.label)}</a></td></tr>` : '<tr><td style="padding:8px"></td></tr>'}
  </table>
  <p style="font-size:12px;color:#A8A29E">Automated message from EditSimple HR.</p>
  </td></tr></table></body></html>`;
}

type RequestInfo = {
  id: string;
  leave_type: LeaveType;
  start_date: string;
  end_date: string;
  days: number;
  reason: string;
  half_day: boolean;
  half_day_session: 'first' | 'second' | null;
  extra_days: number;
  decision_note: string;
  employee: { full_name: string; email: string; profile_id: string | null } | null;
};

async function loadRequest(id: string): Promise<RequestInfo | null> {
  const admin = createAdminClient();
  const { data } = await admin
    .from('leave_requests')
    .select('id, leave_type, start_date, end_date, days, reason, half_day, half_day_session, extra_days, decision_note, employee:employees!leave_requests_employee_id_fkey(full_name, email, profile_id)')
    .eq('id', id)
    .maybeSingle();
  return (data as unknown as RequestInfo) ?? null;
}

async function staffEmails(roles: ('superadmin' | 'admin')[]) {
  const admin = createAdminClient();
  const { data } = await admin.from('profiles').select('email').in('role', roles).eq('is_active', true);
  return (data ?? []).map((p) => p.email as string);
}

function dateText(r: RequestInfo) {
  if (r.half_day) return `${formatDate(r.start_date)} (${r.half_day_session === 'first' ? 'first' : 'second'} half)`;
  return r.start_date === r.end_date ? formatDate(r.start_date) : `${formatDate(r.start_date)} – ${formatDate(r.end_date)}`;
}
const baseRows = (r: RequestInfo): [string, string][] => [
  ['Employee', r.employee?.full_name ?? '—'],
  ['Type', LEAVE_LABEL[r.leave_type]],
  ['Dates', dateText(r)],
  ['Days', fmtDays(r.days)],
  ...(r.reason ? [['Reason', r.reason] as [string, string]] : []),
];

export type NotifyEvent = 'auto_approved' | 'extra_requested' | 'approved' | 'rejected' | 'cancelled';

/** Email + web push for a request event. Never throws. */
export async function notifyRequest(id: string, event: NotifyEvent, refunded = 0) {
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY) return;
  try {
    const r = await loadRequest(id);
    if (!r) return;
    await Promise.all([pushFor(r, event), emailFor(r, event, refunded)]);
  } catch (err) {
    console.error('[notify] failed', err);
  }
}

async function pushFor(r: RequestInfo, event: NotifyEvent) {
  const who = r.employee?.full_name ?? 'An employee';
  const what = `${LEAVE_SHORT[r.leave_type]} · ${dateText(r)} · ${fmtDays(r.days)} day${Number(r.days) === 1 ? '' : 's'}`;
  const emp = r.employee?.profile_id;
  if (event === 'extra_requested') {
    await pushToRoles(['superadmin'], { title: r.leave_type === 'unpaid' ? `Action needed: ${who} requested unpaid leave` : `Action needed: ${who} requested extra days`, body: `${what}${r.reason ? ` — “${r.reason}”` : ''}`, url: '/requests', tag: `req-${r.id}` });
  } else if (event === 'auto_approved') {
    await pushToRoles(['superadmin'], { title: `${who} · ${r.leave_type === 'wfh' ? 'WFH' : 'leave'} booked`, body: `${what} — auto-approved (within balance)`, url: '/calendar', tag: `req-${r.id}` });
  } else if (event === 'cancelled') {
    await pushToRoles(['superadmin'], { title: `${who} cancelled ${r.leave_type === 'wfh' ? 'WFH' : 'leave'}`, body: what, url: '/calendar', tag: `req-${r.id}` });
  } else if ((event === 'approved' || event === 'rejected') && emp) {
    await pushToProfile(emp, { title: event === 'approved' ? 'Your request was approved' : 'Your request was not approved', body: what, url: '/leave', tag: `req-${r.id}` });
  }
}

async function emailFor(r: RequestInfo, event: NotifyEvent, refunded: number) {
  if (!process.env.RESEND_API_KEY || !process.env.EMAIL_FROM) return;
  const emp = r.employee?.email ? [r.employee.email] : [];
  const who = r.employee?.full_name ?? 'An employee';

  switch (event) {
    case 'auto_approved':
      await send(emp, `Confirmed: ${LEAVE_LABEL[r.leave_type]} on ${dateText(r)}`,
        layout('Your request is confirmed', baseRows(r), { label: 'View my leave', path: '/leave' }, 'It was within your balance, so it was approved automatically.'));
      await send(await staffEmails(['superadmin', 'admin']), `${who} · ${LEAVE_LABEL[r.leave_type]} on ${dateText(r)}`,
        layout(`${who} will be ${r.leave_type === 'wfh' ? 'working from home' : 'on leave'}`, baseRows(r), { label: 'Open dashboard', path: '/' }, 'Auto-approved (within balance). No action needed.'));
      break;
    case 'extra_requested':
      await send(await staffEmails(['superadmin']), r.leave_type === 'unpaid' ? `Action needed: ${who} requested Unpaid Leave` : `Action needed: ${who} requested extra ${LEAVE_LABEL[r.leave_type]}`,
        layout(r.leave_type === 'unpaid' ? 'Unpaid leave needs your decision' : 'Extra-day request needs your decision', baseRows(r), { label: 'Review request', path: '/requests' },
          r.leave_type === 'unpaid' ? 'Salary is deducted for approved unpaid days.' : 'This request goes beyond the employee’s available balance.'));
      break;
    case 'approved':
      await send(emp, `Approved: ${LEAVE_LABEL[r.leave_type]} on ${dateText(r)}`,
        layout('Your request was approved', [...baseRows(r),
          ...(Number(r.extra_days) > 0 ? [['Beyond balance', `${fmtDays(r.extra_days)} day(s) — deducted, WFH went negative`] as [string, string]] : []),
          ...(r.decision_note ? [['Note', r.decision_note] as [string, string]] : [])], { label: 'View my leave', path: '/leave' }));
      break;
    case 'rejected':
      await send(emp, `Not approved: ${LEAVE_LABEL[r.leave_type]} on ${dateText(r)}`,
        layout('Your request was not approved', [...baseRows(r), ...(r.decision_note ? [['Note', r.decision_note] as [string, string]] : [])], { label: 'View my leave', path: '/leave' }));
      break;
    case 'cancelled':
      await send([...emp, ...(await staffEmails(['superadmin', 'admin']))], `Cancelled: ${who} · ${LEAVE_LABEL[r.leave_type]} on ${dateText(r)}`,
        layout('Leave cancelled', [...baseRows(r), ...(refunded > 0 ? [['Refunded', `${fmtDays(refunded)} day(s)`] as [string, string]] : [])]));
      break;
  }
}
