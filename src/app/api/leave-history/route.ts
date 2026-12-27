import { NextResponse, type NextRequest } from 'next/server';
import { getCurrentProfile } from '@/lib/auth';
import { createClient } from '@/lib/supabase/server';
import { todayIST } from '@/lib/leave-utils';
import { buildLeavePdf, type PdfBalance, type PdfEmployee, type PdfRequest, type PdfTxn } from '@/lib/leave-pdf';

export const dynamic = 'force-dynamic';

/**
 * GET /api/leave-history?year=2026[&employee=<id>]
 * Employees get their own history; Admins and Superadmins may pass any employee id.
 * Data is read with the signed-in user's own access rules (RLS).
 */
export async function GET(req: NextRequest) {
  const me = await getCurrentProfile();
  if (!me || !me.is_active) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 });

  const today = todayIST();
  const year = Number(req.nextUrl.searchParams.get('year') ?? today.slice(0, 4));
  if (!Number.isInteger(year) || year < 2020 || year > Number(today.slice(0, 4)) + 1) {
    return NextResponse.json({ error: 'Choose a valid year.' }, { status: 400 });
  }
  const asked = req.nextUrl.searchParams.get('employee');
  const staff = me.role === 'admin' || me.role === 'superadmin';
  const employeeId = asked && staff ? asked : me.employee?.id;
  if (!employeeId) return NextResponse.json({ error: 'Your login isn’t linked to an employee record.' }, { status: 404 });
  if (asked && !staff && asked !== me.employee?.id) return NextResponse.json({ error: 'Not allowed.' }, { status: 403 });
  if (asked && !/^[0-9a-f-]{36}$/i.test(asked)) return NextResponse.json({ error: 'Unknown employee.' }, { status: 400 });

  const supabase = await createClient();
  const from = `${year}-01-01`, to = `${year}-12-31`;
  const [{ data: emp }, { data: reqs }, { data: txns }, { data: bal }] = await Promise.all([
    supabase.from('employees').select('full_name, employee_code, department, designation, category, joining_date, email').eq('id', employeeId).maybeSingle(),
    supabase.from('leave_requests').select('leave_type, start_date, end_date, days, status, created_at, half_day, half_day_session, reason')
      .eq('employee_id', employeeId).gte('start_date', from).lte('start_date', to).order('start_date', { ascending: true }),
    supabase.from('leave_transactions').select('leave_type, kind, amount, balance_after, note, created_at')
      .eq('employee_id', employeeId).gte('created_at', `${from}T00:00:00+05:30`).lte('created_at', `${to}T23:59:59+05:30`).order('created_at', { ascending: true }),
    supabase.from('leave_balances').select('casual, earned, wfh').eq('employee_id', employeeId).maybeSingle(),
  ]);
  if (!emp) return NextResponse.json({ error: 'Employee not found.' }, { status: 404 });
  const joined = Math.min(Number(today.slice(0, 4)), Number(String(emp.joining_date).slice(0, 4)) || 2020);
  if (year < joined) return NextResponse.json({ error: `No leave history before ${joined} (joined ${emp.joining_date}).` }, { status: 400 });

  let logo: Uint8Array | null = null;
  try {
    const r = await fetch(new URL('/logo.png', req.nextUrl.origin));
    if (r.ok) logo = new Uint8Array(await r.arrayBuffer());
  } catch { /* text wordmark instead */ }

  const pdf = await buildLeavePdf({
    employee: emp as PdfEmployee, year, requests: (reqs ?? []) as PdfRequest[], txns: (txns ?? []) as PdfTxn[],
    balance: (bal as PdfBalance) ?? null, logo, generatedOn: today,
  });
  const file = `Leave-history-${year}-${(emp.full_name as string).replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '')}.pdf`;
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="${file}"`,
      'Cache-Control': 'private, no-store',
    },
  });
}
