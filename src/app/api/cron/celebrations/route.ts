import { NextResponse, type NextRequest } from 'next/server';
import { createAdminClient } from '@/lib/supabase/admin';
import { todayIST } from '@/lib/leave-utils';
import { allowedSenders, formatFrom, messageLayout, sendBatch, type Outgoing } from '@/lib/mailer';
import { pushToProfile, pushToRoles } from '@/lib/push';
import { findToday, first, ordinal, type Emp, type Hit } from '@/lib/celebrations';

/**
 * Daily at 09:00 IST (vercel.json → crons). Finds today's birthdays and work
 * anniversaries, then — once per person / kind / year (celebration_log) —
 * emails the person, optionally the whole team, and pushes a note to HR.
 * Vercel calls it with `Authorization: Bearer $CRON_SECRET`.
 */
export const dynamic = 'force-dynamic';

function personEmail(h: Hit): Outgoing {
  const name = first(h.emp.full_name);
  return h.kind === 'birthday'
    ? {
        to: h.emp.email,
        subject: `Happy birthday, ${name}!`,
        html: messageLayout({
          heading: `Happy birthday, ${name}!`,
          bodyText: `Wishing you a wonderful day and a great year ahead.\n\nWarm wishes,\nTeam EditSimple`,
        }),
      }
    : {
        to: h.emp.email,
        subject: `Happy ${ordinal(h.years)} work anniversary, ${name}!`,
        html: messageLayout({
          heading: `Happy ${ordinal(h.years)} work anniversary, ${name}!`,
          bodyText: `Today marks ${h.years} ${h.years === 1 ? 'year' : 'years'} since you joined EditSimple. Thank you for everything you bring to the team.\n\nWarm wishes,\nTeam EditSimple`,
        }),
      };
}

const line = (h: Hit) => (h.kind === 'birthday' ? `${h.emp.full_name}: birthday` : `${h.emp.full_name}: ${ordinal(h.years)} work anniversary`);

export async function GET(req: NextRequest) {
  const secret = process.env.CRON_SECRET;
  if (!secret) return NextResponse.json({ error: 'CRON_SECRET is not set' }, { status: 503 });
  if (req.headers.get('authorization') !== `Bearer ${secret}`) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  const today = req.nextUrl.searchParams.get('date') ?? todayIST();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(today)) return NextResponse.json({ error: 'Bad date' }, { status: 400 });
  const admin = createAdminClient();

  const [{ data: emps, error }, { data: settings }] = await Promise.all([
    admin.from('employees').select('id, full_name, email, profile_id, date_of_birth, joining_date').eq('status', 'active'),
    admin.from('app_settings').select('celebrate_email_person, celebrate_email_team').eq('id', 1).maybeSingle(),
  ]);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const all = (emps ?? []) as Emp[];

  // Claim each celebration once (re-runs and retries do nothing).
  const fresh: Hit[] = [];
  for (const h of findToday(all, today)) {
    const { error: e } = await admin.from('celebration_log').insert({ employee_id: h.emp.id, kind: h.kind, year: Number(today.slice(0, 4)) });
    if (!e) fresh.push(h);
    else if (e.code !== '23505') console.error('[celebrations] log failed', e);
  }
  if (fresh.length === 0) return NextResponse.json({ today, sent: 0 });

  const senders = await allowedSenders();
  const from = formatFrom(senders.name, senders.addresses.find((a) => a.startsWith('hr@')) ?? senders.addresses[0] ?? '');
  const report: Record<string, unknown> = { today, celebrations: fresh.map(line) };

  if (from && settings?.celebrate_email_person !== false) {
    report.person = await sendBatch(fresh.map(personEmail), { from });
  }
  if (from && settings?.celebrate_email_team) {
    const ids = new Set(fresh.map((h) => h.emp.id));
    const list = fresh.map((h) => `• ${line(h)}`).join('\n');
    const team: Outgoing[] = all.filter((e) => !ids.has(e.id)).map((e) => ({
      to: e.email,
      subject: fresh.length === 1 ? `Today: ${line(fresh[0])}` : `Today’s celebrations at EditSimple`,
      html: messageLayout({ heading: 'Celebrating today', bodyText: `${list}\n\nDon’t forget to wish them!` }),
    }));
    report.team = await sendBatch(team, { from });
  }

  await Promise.all([
    pushToRoles(['superadmin', 'admin'], { title: 'Celebrations today', body: fresh.map(line).join(' · '), url: '/', tag: `celebrate-${today}` }).catch(() => null),
    ...fresh.filter((h) => h.emp.profile_id).map((h) =>
      pushToProfile(h.emp.profile_id!, {
        title: h.kind === 'birthday' ? `Happy birthday, ${first(h.emp.full_name)}!` : `Happy ${ordinal(h.years)} work anniversary!`,
        body: 'Warm wishes from Team EditSimple.', url: '/', tag: `celebrate-${h.kind}-${today}`,
      }).catch(() => null)),
  ]);

  return NextResponse.json(report);
}
