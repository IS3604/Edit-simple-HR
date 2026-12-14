import { requireProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { allowedSenders, parseFrom } from '@/lib/mailer';
import { Card, CardHeader } from '@/components/ui/Card';
import { PageHeader } from '@/components/ui/PageHeader';
import { Table, TableScroll, Td, Th, Tr } from '@/components/ui/Table';
import { Composer } from './Composer';
import { SettingsForm } from './SettingsForm';

export const metadata = { title: 'Emails' };

type Sent = { id: string; created_at: string; subject: string; from_address: string; audience: { label?: string }; recipients: number; delivered: number; failed: number };

export default async function EmailsPage() {
  const me = await requireProfile(['superadmin']);
  const supabase = await createClient();
  const [senders, { data: emps }, { data: sent }, { data: settings }] = await Promise.all([
    allowedSenders(),
    supabase.from('employees').select('id, full_name, department').eq('status', 'active').order('full_name'),
    supabase.from('announcements').select('id, created_at, subject, from_address, audience, recipients, delivered, failed')
      .order('created_at', { ascending: false }).limit(20),
    supabase.from('app_settings').select('celebrate_email_person, celebrate_email_team, email_senders').eq('id', 1).maybeSingle(),
  ]);
  const people = (emps ?? []) as { id: string; full_name: string; department: string }[];
  const departments = [...new Set(people.map((p) => p.department.trim()))].sort((a, b) => a.localeCompare(b));
  const history = (sent ?? []) as Sent[];
  const when = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' });

  return (
    <>
      <PageHeader title="Emails" description="Send an announcement to everyone, a department or chosen people. Each person gets their own copy." />
      <div className="grid items-start gap-6 lg:grid-cols-3">
        <Card className="overflow-hidden lg:col-span-2">
          <CardHeader title="New email" />
          <Composer senders={senders.addresses} people={people} departments={departments} myEmail={me.email} />
        </Card>
        <Card className="overflow-hidden">
          <CardHeader title="Settings" />
          <SettingsForm
            senders={(settings?.email_senders as string[] | null) ?? []}
            defaultSender={parseFrom(process.env.EMAIL_FROM).address}
            domain={senders.domain}
            person={settings?.celebrate_email_person ?? true}
            team={settings?.celebrate_email_team ?? false}
          />
        </Card>
      </div>

      <Card className="mt-6 overflow-hidden">
        <CardHeader title="Sent" description="Last 20" />
        {history.length === 0 ? (
          <p className="px-5 py-4 text-sm text-ink-500">Nothing sent yet.</p>
        ) : (
          <TableScroll>
            <Table minWidth={720}>
              <thead><tr><Th>Sent</Th><Th>Subject</Th><Th>From</Th><Th>To</Th><Th align="right">Delivered</Th></tr></thead>
              <tbody>
                {history.map((h) => (
                  <Tr key={h.id}>
                    <Td className="whitespace-nowrap text-ink-600">{when.format(new Date(h.created_at))}</Td>
                    <Td className="font-medium text-ink">{h.subject}</Td>
                    <Td className="text-ink-600">{h.from_address}</Td>
                    <Td className="text-ink-600">{h.audience?.label ?? `${h.recipients}`}</Td>
                    <Td align="right" className={h.failed ? 'text-red-600' : 'text-ink-600'}>{h.delivered}/{h.recipients}</Td>
                  </Tr>
                ))}
              </tbody>
            </Table>
          </TableScroll>
        )}
      </Card>
    </>
  );
}
