import { CalendarClock, LayoutTemplate, MailOpen, Send, Settings2 } from 'lucide-react';
import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { allowedSenders, parseFrom } from '@/lib/mailer';
import { EMAIL_TEMPLATES } from '@/lib/email-templates';
import { PageHeader } from '@/components/ui/PageHeader';
import { CountUp } from '@/components/motion';
import { EmailStudio } from './EmailStudio';
import { Outbox, type OutboxItem } from './Outbox';
import { SettingsForm } from './SettingsForm';
import type { SavedTemplate } from './actions';

export const metadata = { title: 'Emails' };
// Sending with attachments goes one email at a time; allow time for a full team.
export const maxDuration = 300;

type Row = {
  id: string; created_at: string; subject: string; from_address: string; audience: { label?: string }; recipients: number; delivered: number; failed: number;
  status?: OutboxItem['status']; scheduled_for?: string | null; cc?: string[]; attachments?: unknown[];
};

export default async function EmailsPage() {
  const me = await requireProfile(['superadmin']);
  const supabase = await createClient();
  const [senders, { data: emps }, sentRes, { data: settings }, { data: tpls }] = await Promise.all([
    allowedSenders(),
    supabase.from('employees').select('id, full_name, department').eq('status', 'active').order('full_name'),
    supabase.from('announcements').select('id, created_at, subject, from_address, audience, recipients, delivered, failed, status, scheduled_for, cc, attachments')
      .order('created_at', { ascending: false }).limit(40),
    supabase.from('app_settings').select('celebrate_email_person, celebrate_email_team, email_senders').eq('id', 1).maybeSingle(),
    supabase.from('email_templates').select('id, name, subject, body, updated_at').order('updated_at', { ascending: false }),
  ]);
  // Before the 0021 update the new columns don't exist yet: fall back to the basic history.
  let rows = (sentRes.data ?? []) as Row[];
  if (sentRes.error) {
    const { data } = await supabase.from('announcements').select('id, created_at, subject, from_address, audience, recipients, delivered, failed')
      .order('created_at', { ascending: false }).limit(40);
    rows = (data ?? []) as Row[];
  }
  const ids = rows.map((r) => r.id);
  const { data: opens } = ids.length
    ? await supabase.from('announcement_recipients').select('announcement_id, opened_at').eq('kind', 'to').in('announcement_id', ids)
    : { data: [] };
  const tally = new Map<string, { opened: number; tracked: number }>();
  for (const o of (opens ?? []) as { announcement_id: string; opened_at: string | null }[]) {
    const t = tally.get(o.announcement_id) ?? { opened: 0, tracked: 0 };
    t.tracked++; if (o.opened_at) t.opened++;
    tally.set(o.announcement_id, t);
  }

  const now = Date.now();
  const items: OutboxItem[] = rows.map((r) => {
    // A scheduled email whose time has passed has gone out.
    const status = r.status === 'scheduled' && r.scheduled_for && new Date(r.scheduled_for).getTime() <= now ? 'sent' : (r.status ?? 'sent');
    const t = tally.get(r.id) ?? { opened: 0, tracked: 0 };
    return {
      id: r.id, created_at: r.created_at, subject: r.subject, from_address: r.from_address, label: r.audience?.label ?? `${r.recipients}`,
      recipients: r.recipients, delivered: r.delivered, failed: r.failed, status, scheduled_for: r.scheduled_for ?? null,
      cc: r.cc?.length ?? 0, files: r.attachments?.length ?? 0, opened: t.opened, tracked: t.tracked,
    };
  });

  const month = items.filter((i) => i.status === 'sent' && now - new Date(i.scheduled_for ?? i.created_at).getTime() < 30 * 86_400_000);
  const tracked = month.reduce((n, i) => n + i.tracked, 0);
  const opened = month.reduce((n, i) => n + i.opened, 0);
  const rate = tracked ? Math.round((opened / tracked) * 100) : null;
  const scheduled = items.filter((i) => i.status === 'scheduled').length;
  const mine = (tpls ?? []) as SavedTemplate[];

  const people = (emps ?? []) as { id: string; full_name: string; department: string }[];
  const departments = [...new Set(people.map((p) => p.department.trim()))].sort((a, b) => a.localeCompare(b));

  return (
    <>
      <PageHeader title="Emails" description="Write, schedule and track announcements. Everyone gets their own copy." />

      <div className="stagger mb-6 grid grid-cols-2 overflow-hidden rounded-xl border border-line bg-white shadow-card lg:grid-cols-4">
        <Tile icon={<Send className="h-4 w-4" />} label="Sent · 30 days" value={month.length} note={`${month.reduce((n, i) => n + i.delivered, 0)} delivered`} />
        <Tile icon={<MailOpen className="h-4 w-4" />} label="Open rate · 30 days" value={rate} suffix="%" note={tracked ? `${opened} of ${tracked} opened` : 'Tracked from now on'} border />
        <Tile icon={<CalendarClock className="h-4 w-4" />} label="Scheduled" value={scheduled} note={scheduled ? 'Waiting to go out' : 'Nothing queued'} border lgBorder />
        <Tile icon={<LayoutTemplate className="h-4 w-4" />} label="Templates" value={EMAIL_TEMPLATES.length + mine.length} note={`${mine.length} of your own`} border />
      </div>

      <EmailStudio
        senders={senders.addresses} people={people} departments={departments} myEmail={me.email} myId={me.id} initialTemplates={mine}
        settings={(
          <details className="group overflow-hidden rounded-xl border border-line bg-white shadow-card">
            <summary className="flex cursor-pointer list-none items-center gap-2.5 px-5 py-3.5 [&::-webkit-details-marker]:hidden">
              <Settings2 className="h-4 w-4 text-ink-500" aria-hidden />
              <span className="text-[15px] font-semibold text-ink">Sender & celebration settings</span>
              <span className="ml-auto text-xs text-ink-500 group-open:hidden">Show</span>
              <span className="ml-auto hidden text-xs text-ink-500 group-open:inline">Hide</span>
            </summary>
            <div className="border-t border-line">
              <SettingsForm
                senders={(settings?.email_senders as string[] | null) ?? []}
                defaultSender={parseFrom(process.env.EMAIL_FROM).address}
                domain={senders.domain}
                person={settings?.celebrate_email_person ?? true}
                team={settings?.celebrate_email_team ?? false}
              />
            </div>
          </details>
        )}
      />

      <Outbox items={items} />
    </>
  );
}

function Tile({ icon, label, value, suffix = '', note, border, lgBorder }: {
  icon: React.ReactNode; label: string; value: number | null; suffix?: string; note: string; border?: boolean; lgBorder?: boolean;
}) {
  return (
    <div className={`p-4 sm:p-5 ${border ? 'border-l border-line' : ''} ${lgBorder ? 'max-lg:border-l-0 max-lg:border-t' : ''} ${label === 'Templates' ? 'max-lg:border-t' : ''}`}>
      <p className="flex items-center gap-2 text-xs font-medium text-ink-500"><span className="text-brand-600">{icon}</span>{label}</p>
      <p className="num mt-2 text-2xl font-semibold tracking-tight text-ink">
        {value === null ? '–' : <><CountUp value={value} />{suffix}</>}
      </p>
      <p className="mt-1 text-xs text-ink-500">{note}</p>
    </div>
  );
}
