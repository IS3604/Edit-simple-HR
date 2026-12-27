// Email suite: CC / schedule / attachment parsing, Resend delivery (batch ids, scheduled_at,
// attachments one by one with 429 retry), cancelling, tracking pixel.
// Usage: npx tsx --conditions=react-server tests/email-suite.sim.mts
import assert from 'node:assert/strict';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://proj.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
process.env.RESEND_API_KEY = 're_test';
let n = 0; const ok = (m: string) => console.log(`  ✓ ${++n}. ${m}`);

type Call = { url: string; method: string; body: unknown };
const calls: Call[] = [];
let rateLimitOnce = true;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  const method = init?.method ?? 'GET';
  const body = init?.body ? JSON.parse(String(init.body)) : undefined;
  calls.push({ url, method, body });
  const json = (d: unknown, status = 200) => new Response(JSON.stringify(d), { status, headers: { 'content-type': 'application/json' } });
  if (url === 'https://api.resend.com/emails/batch') return json({ data: (body as unknown[]).map((_, i) => ({ id: `b${i}` })) });
  if (url === 'https://api.resend.com/emails') {
    if (rateLimitOnce) { rateLimitOnce = false; return json({ message: 'rate limit' }, 429); }
    return json({ id: `s${calls.length}` });
  }
  if (url.startsWith('https://api.resend.com/emails/') && url.endsWith('/cancel')) return url.includes('gone') ? json({ message: 'nope' }, 422) : json({ object: 'email' });
  if (url.includes('/rest/v1/rpc/record_email_open')) return json(null);
  if (url === 'https://api.openai.com/v1/responses') {
    const b = body as { input: string; text: { format: { type: string } } };
    if (b.input.includes('BROKEN')) return json({ output: [{ type: 'message', content: [{ type: 'output_text', text: 'not json' }] }] });
    return json({ output: [{ type: 'message', content: [{ type: 'output_text', text: JSON.stringify({ subject: 'Office closed on 1 January', body: 'Hi {first_name},\n\nThe office is **closed** on 1 January.\n\nRegards,\nHR, EditSimple', echo: b.text.format.type }) }] }] });
  }
  throw new Error(`unexpected ${method} ${url}`);
}) as typeof fetch;

const { parseCc, parseSchedule, parseAttachments } = await import('../src/lib/email-parse');
const mailer = await import('../src/lib/mailer');
const fd = (o: Record<string, string | string[]>) => { const f = new FormData(); for (const [k, v] of Object.entries(o)) [].concat(v as never).forEach((x) => f.append(k, x)); return f; };

assert.deepEqual(parseCc(fd({ cc: 'A@x.com, b@y.in;  a@x.com\nc@z.org' })), ['a@x.com', 'b@y.in', 'c@z.org']);
assert.match(String(parseCc(fd({ cc: 'a@x.com, nope' }))), /nope/);
assert.match(String(parseCc(fd({ cc: Array.from({ length: 21 }, (_, i) => `p${i}@x.com`).join(',') }))), /Up to 20/);
assert.deepEqual(parseCc(fd({})), []);
ok('CC: trims, lowercases, de-duplicates; rejects bad addresses and more than 20');

const now = Date.parse('2026-12-28T04:30:00Z'); // 10:00 IST
assert.deepEqual(parseSchedule(fd({ when: 'now' }), now), { at: null });
assert.deepEqual(parseSchedule(fd({ when: 'later', scheduled_at: '2026-12-29T09:00' }), now), { at: '2026-12-29T03:30:00.000Z' });
assert.ok('error' in parseSchedule(fd({ when: 'later', scheduled_at: '2026-12-28T10:03' }), now), 'under 5 minutes');
assert.ok('error' in parseSchedule(fd({ when: 'later', scheduled_at: '2027-02-10T09:00' }), now), 'over 30 days');
assert.ok('error' in parseSchedule(fd({ when: 'later', scheduled_at: 'tomorrow' }), now));
ok('schedule: IST time → UTC; must be 5 min – 30 days ahead');

const me = 'user-1';
const att = (o: object) => JSON.stringify({ path: `${me}/2026-12/a.pdf`, name: 'a.pdf', size: 1000, ...o });
assert.equal((parseAttachments(fd({ attachment: [att({})] }), me) as unknown[]).length, 1);
assert.match(String(parseAttachments(fd({ attachment: [att({ path: 'someone-else/x.pdf' })] }), me)), /not recognised/);
assert.match(String(parseAttachments(fd({ attachment: [att({ path: `${me}/../x` })] }), me)), /not recognised/);
assert.match(String(parseAttachments(fd({ attachment: [att({ name: 'setup.exe' })] }), me)), /blocked/);
assert.match(String(parseAttachments(fd({ attachment: Array(6).fill(att({})) }), me)), /Up to 5/);
assert.match(String(parseAttachments(fd({ attachment: [att({ size: 11 * 1024 * 1024 })] }), me)), /10 MB/);
ok('attachments: only your own uploads, no program files, max 5 files / 10 MB');

const msgs = Array.from({ length: 3 }, (_, i) => ({ to: `p${i}@x.in`, subject: 's', html: mailer.messageLayout({ bodyText: 'Hi', pixel: `https://hr.test/api/e/tok${i}` }) }));
assert.ok(msgs[1].html.includes('src="https://hr.test/api/e/tok1"') && msgs[1].html.includes('width="1"'));
calls.length = 0;
const b = await mailer.deliver(msgs, { from: 'HR <hr@x.in>', scheduledAt: '2026-12-29T03:30:00.000Z' });
assert.deepEqual(b.ids, ['b0', 'b1', 'b2']); assert.equal(calls.length, 1);
assert.ok((calls[0].body as { scheduled_at: string }[]).every((m) => m.scheduled_at === '2026-12-29T03:30:00.000Z'));
ok('no attachments: one batch call, scheduled_at on every email, provider ids kept in order, pixel in HTML');

calls.length = 0;
const t0 = Date.now();
const a = await mailer.deliver(msgs.slice(0, 2), { from: 'HR <hr@x.in>', attachments: [{ filename: 'a.pdf', content: 'JVBERi0=' }] });
const single = calls.filter((c) => c.url === 'https://api.resend.com/emails');
assert.equal(a.delivered, 2); assert.equal(single.length, 3, '429 retried once');
assert.ok(single.every((c) => (c.body as { attachments: unknown[] }).attachments.length === 1));
assert.ok(Date.now() - t0 >= 1400, 'paced under the rate limit');
ok('attachments: one email at a time, paced, 429 retried, file on every copy');

calls.length = 0;
const c = await mailer.cancelScheduled(['x1', 'gone2']);
assert.equal(c.cancelled, 1); assert.match(String(c.error), /could not be cancelled/);
ok('cancel: each held email cancelled; ones already gone reported');

const { GET } = await import('../src/app/api/e/[token]/route');
calls.length = 0;
const res = await GET(new Request('https://hr.test/api/e/x'), { params: Promise.resolve({ token: '0f8fad5b-d9cb-469f-a165-70867728950e' }) });
assert.equal(res.headers.get('content-type'), 'image/gif'); assert.match(String(res.headers.get('cache-control')), /no-store/);
assert.equal(calls.filter((x) => x.url.includes('record_email_open')).length, 1);
calls.length = 0;
const bad = await GET(new Request('https://hr.test/api/e/x'), { params: Promise.resolve({ token: 'not-a-token' }) });
assert.equal(bad.status, 200); assert.equal(calls.length, 0);
ok('pixel: records the open, never cached; junk tokens still get an image but touch nothing');

process.env.OPENAI_API_KEY = 'sk-test';
const { draftEmail } = await import('../src/lib/email-draft');
calls.length = 0;
const d = await draftEmail('Office closed on 1 Jan', { subject: 'Old', body: 'Old body' });
assert.equal(d.subject, 'Office closed on 1 January'); assert.ok(d.body.startsWith('Hi {first_name},') && !d.body.includes('**'));
const sent = calls[0].body as { input: string; text: { format: { type: string; strict: boolean } } };
assert.ok(sent.input.includes('Existing draft') && sent.text.format.type === 'json_schema' && sent.text.format.strict);
await assert.rejects(draftEmail('BROKEN'), /unreadable/);
ok('AI draft: structured JSON, rewrites the existing draft, markdown stripped, bad output rejected');

console.log(`\nAll ${n} email-suite checks passed.`);
