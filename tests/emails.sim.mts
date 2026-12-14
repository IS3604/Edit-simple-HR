// Emails page + birthday job: mailer helpers, cron route, recipient resolution (mocked Supabase REST + Resend).
// Usage: npx tsx --conditions=react-server tests/emails.sim.mts
import assert from 'node:assert/strict';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://proj.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
process.env.EMAIL_FROM = 'EditSimple HR <no-reply@editsimple.in>';
process.env.RESEND_API_KEY = 're_test';
process.env.CRON_SECRET = 'cron-secret';
let n = 0; const ok = (m: string) => console.log(`  ✓ ${++n}. ${m}`);

const emps = [
  { id: 'e1', full_name: 'Asha Rao', email: 'asha@editsimple.in', profile_id: 'p1', date_of_birth: '1996-12-14', joining_date: '2025-01-02' },
  { id: 'e2', full_name: 'Kabir Mehta', email: 'kabir@editsimple.in', profile_id: null, date_of_birth: '2000-02-29', joining_date: '2023-12-14' },
  { id: 'e3', full_name: 'Meera Iyer', email: 'meera@editsimple.in', profile_id: 'p3', date_of_birth: null, joining_date: '2026-12-14' },
];
let settings = { email_senders: ['hr@editsimple.in', 'ops@other.com'], celebrate_email_person: true, celebrate_email_team: true };
const logged = new Set<string>();
const batches: { from: string; to: string[]; subject: string; html: string; text?: string; reply_to?: string }[][] = [];

globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = new URL(String(input instanceof Request ? input.url : input));
  const method = init?.method ?? 'GET';
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
  if (url.host === 'api.resend.com') { batches.push(body); return json({ data: body.map((_: unknown, i: number) => ({ id: `m${i}` })) }); }
  if (url.pathname === '/rest/v1/app_settings') return json(url.searchParams.get('select')?.includes('celebrate') && !url.searchParams.get('select')?.includes('senders') ? settings : settings);
  if (url.pathname === '/rest/v1/employees') return json(emps);
  if (url.pathname === '/rest/v1/celebration_log' && method === 'POST') {
    const row = Array.isArray(body) ? body[0] : body; const k = `${row.employee_id}/${row.kind}/${row.year}`;
    if (logged.has(k)) return json({ code: '23505', message: 'duplicate key' }, 409);
    logged.add(k); return json(null, 201);
  }
  if (url.pathname === '/rest/v1/push_subscriptions') return json([]);
  throw new Error(`unexpected ${method} ${url}`);
}) as typeof fetch;

const mailer = await import('../src/lib/mailer');
const { fallsOn, findToday } = await import('../src/lib/celebrations');

// helpers
assert.equal(mailer.formatFrom('EditSimple HR', 'hr@editsimple.in'), 'EditSimple HR <hr@editsimple.in>');
assert.deepEqual(mailer.parseFrom(process.env.EMAIL_FROM), { name: 'EditSimple HR', address: 'no-reply@editsimple.in' });
const s = await mailer.allowedSenders();
assert.deepEqual(s.addresses.sort(), ['hr@editsimple.in', 'no-reply@editsimple.in']); assert.equal(s.domain, 'editsimple.in');
ok('senders: EMAIL_FROM + saved addresses, other domains dropped (ops@other.com)');

const html = mailer.textToHtml('Hi <b>team</b>,\n\nSee https://hrportal.editsimple.in/holidays.\nThanks');
assert.ok(html.includes('&lt;b&gt;team&lt;/b&gt;') && !html.includes('<b>'));
assert.ok(html.includes('<a href="https://hrportal.editsimple.in/holidays"'), 'link without trailing dot');
assert.equal((html.match(/<p /g) ?? []).length, 2); assert.ok(html.includes('<br>'));
assert.equal(mailer.personalise('Hi {first_name} ({ name })', 'Asha Rao'), 'Hi Asha (Asha Rao)');
ok('message: HTML escaped, links clickable, paragraphs/line breaks kept, {first_name} personalised');

const many = Array.from({ length: 230 }, (_, i) => ({ to: `p${i}@editsimple.in`, subject: 's', html: 'h' }));
batches.length = 0;
const r = await mailer.sendBatch(many, { from: 'X <hr@editsimple.in>', replyTo: 'hr@editsimple.in' });
assert.deepEqual(batches.map((b) => b.length), [100, 100, 30]); assert.equal(r.delivered, 230);
assert.ok(batches.flat().every((m) => m.to.length === 1 && m.reply_to === 'hr@editsimple.in'));
ok('batch: 230 recipients → 3 Resend calls (100/100/30), one address per email, reply-to set');

// dates
assert.ok(fallsOn('2000-02-29', '2027-02-28') && !fallsOn('2000-02-29', '2028-02-28') && fallsOn('2000-02-29', '2028-02-29'));
const hits = findToday(emps, '2026-12-14');
assert.deepEqual(hits.map((h) => `${h.emp.id}:${h.kind}:${h.years}`), ['e1:birthday:0', 'e2:anniversary:3']);
ok('dates: 29 Feb → 28 Feb in non-leap years; joining day itself (year 0) is not an anniversary');

// cron route
const { GET } = await import('../src/app/api/cron/celebrations/route');
const { NextRequest } = await import('next/server');
const call = (auth?: string, date = '2026-12-14') => GET(new NextRequest(`https://hr.test/api/cron/celebrations?date=${date}`, { headers: auth ? { authorization: auth } : {} }));
assert.equal((await call()).status, 401); assert.equal((await call('Bearer nope')).status, 401);
batches.length = 0;
const res = await call('Bearer cron-secret'); const out = await res.json();
assert.equal(res.status, 200);
assert.deepEqual(out.celebrations, ['Asha Rao: birthday', 'Kabir Mehta: 3rd work anniversary']);
const [personal, team] = batches;
assert.deepEqual(personal.map((m) => m.to[0]), ['asha@editsimple.in', 'kabir@editsimple.in']);
assert.equal(personal[0].from, 'EditSimple HR <hr@editsimple.in>');
assert.match(personal[0].subject, /Happy birthday, Asha!/); assert.match(personal[1].subject, /3rd work anniversary, Kabir/);
assert.deepEqual(team.map((m) => m.to[0]), ['meera@editsimple.in'], 'team email skips the people being celebrated');
assert.ok(team[0].html.includes('Asha Rao: birthday'));
ok('cron: wrong secret → 401; wishes each person from hr@, tells the rest of the team');

batches.length = 0;
const again = await (await call('Bearer cron-secret')).json();
assert.equal(again.sent, 0); assert.equal(batches.length, 0);
ok('cron re-run the same day sends nothing (celebration_log)');

settings = { ...settings, celebrate_email_person: false, celebrate_email_team: false };
batches.length = 0; logged.clear();
await call('Bearer cron-secret');
assert.equal(batches.length, 0);
ok('both email settings off → no emails (HR push only)');

console.log(`\nAll ${n} email checks passed.`);
