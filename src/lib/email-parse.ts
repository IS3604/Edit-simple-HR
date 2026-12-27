import { BLOCKED_EXT, MAX_ATTACH, MAX_ATTACH_BYTES, MAX_CC, type AttachmentRef } from '@/lib/email-limits';

const EMAIL_RE = /^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$/i;
const isEmail = (s: string) => EMAIL_RE.test(s.trim());

/** "a@x.in, b@y.com; c@z.org" → unique, validated list. */
export function parseCc(fd: FormData): string[] | string {
  const list = [...new Set(String(fd.get('cc') ?? '').split(/[\s,;]+/).map((s) => s.trim().toLowerCase()).filter(Boolean))];
  const bad = list.find((e) => !isEmail(e));
  if (bad) return `“${bad}” isn’t a valid CC address.`;
  if (list.length > MAX_CC) return `Up to ${MAX_CC} CC addresses.`;
  return list;
}

/** IST "YYYY-MM-DDTHH:mm" → ISO, checked to be 5 min – 30 days ahead. */
export function parseSchedule(fd: FormData, now = Date.now()): { at: string | null } | { error: string } {
  if (fd.get('when') !== 'later') return { at: null };
  const v = String(fd.get('scheduled_at') ?? '');
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return { error: 'Pick a date and time to send.' };
  const t = new Date(`${v}:00+05:30`);
  const diff = t.getTime() - now;
  if (Number.isNaN(t.getTime()) || diff < 5 * 60_000) return { error: 'Schedule at least 5 minutes from now.' };
  if (diff > 30 * 86_400_000) return { error: 'Schedule up to 30 days ahead.' };
  return { at: t.toISOString() };
}

export function parseAttachments(fd: FormData, ownerId: string): AttachmentRef[] | string {
  const refs: AttachmentRef[] = [];
  for (const raw of fd.getAll('attachment')) {
    try {
      const a = JSON.parse(String(raw)) as AttachmentRef;
      if (typeof a.path !== 'string' || !a.path.startsWith(`${ownerId}/`) || a.path.includes('..')) return 'Attachment not recognised. Remove it and attach again.';
      if (BLOCKED_EXT.test(a.name)) return `“${a.name}” can’t be attached (program files are blocked).`;
      refs.push({ path: a.path, name: String(a.name).slice(0, 120), size: Number(a.size) || 0 });
    } catch { return 'Attachment not recognised. Remove it and attach again.'; }
  }
  if (refs.length > MAX_ATTACH) return `Up to ${MAX_ATTACH} attachments.`;
  if (refs.reduce((n, a) => n + a.size, 0) > MAX_ATTACH_BYTES) return 'Attachments: 10 MB in total at most.';
  return refs;
}

