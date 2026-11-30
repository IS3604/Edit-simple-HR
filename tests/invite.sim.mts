// Invite emails: mocked Supabase admin API + Resend. Checks the link, the email and the fallbacks.
// Usage: npx tsx --conditions=react-server tests/invite.sim.mts
import assert from 'node:assert/strict';
process.env.NEXT_PUBLIC_SUPABASE_URL = 'https://proj.supabase.co';
process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = 'anon';
process.env.SUPABASE_SERVICE_ROLE_KEY = 'service';
process.env.APP_URL = 'https://hrportal.editsimple.in/';
const { sendInvite } = await import('../src/lib/invite');

let n = 0; const ok = (m: string) => console.log(`  ✓ ${++n}. ${m}`);
const calls: { url: string; body: Record<string, unknown> }[] = [];
let resendStatus = 200;
globalThis.fetch = (async (input: string | URL | Request, init?: RequestInit) => {
  const url = String(input instanceof Request ? input.url : input);
  const body = init?.body ? JSON.parse(String(init.body)) : {};
  calls.push({ url, body });
  if (url.includes('/auth/v1/admin/generate_link')) {
    if (body.email === 'nobody@editsimple.in') return new Response(JSON.stringify({ code: 404, msg: 'User not found' }), { status: 404 });
    return new Response(JSON.stringify({ action_link: 'https://proj.supabase.co/auth/v1/verify?token=x', hashed_token: 'abc123+/=', verification_type: 'recovery', email: body.email, id: 'u1' }), { status: 200 });
  }
  if (url.includes('api.resend.com')) return new Response(resendStatus === 200 ? '{"id":"e1"}' : '{"message":"bad"}', { status: resendStatus });
  throw new Error(`unexpected fetch ${url}`);
}) as typeof fetch;

process.env.RESEND_API_KEY = 're_test'; process.env.EMAIL_FROM = 'EditSimple HR <no-reply@editsimple.in>';
let r = await sendInvite({ email: 'aditi@editsimple.in', name: 'Aditi Sharma', role: 'employee' });
assert.equal(r.sent, true);
assert.equal(r.link, 'https://hrportal.editsimple.in/auth/confirm?token_hash=abc123%2B%2F%3D&type=recovery');
const gen = calls.find((c) => c.url.includes('generate_link'))!;
assert.equal(gen.body.type, 'recovery'); assert.equal(gen.body.email, 'aditi@editsimple.in');
const mail = calls.find((c) => c.url.includes('resend'))!;
assert.deepEqual(mail.body.to, ['aditi@editsimple.in']);
assert.match(String(mail.body.subject), /invited to EditSimple HR/);
const html = String(mail.body.html);
assert.ok(html.includes('href="https://hrportal.editsimple.in/auth/confirm?token_hash=abc123%2B%2F%3D&type=recovery"'));
assert.match(html, /Welcome to EditSimple HR, Aditi/); assert.match(html, /Set up my account/); assert.match(html, /Employee/);
assert.ok(!html.includes('supabase.co'), 'link points at our site, not Supabase');
ok('invite: recovery link generated, points to hrportal.editsimple.in/auth/confirm (token URL-encoded), branded email sent to the employee');

delete process.env.RESEND_API_KEY;
r = await sendInvite({ email: 'aditi@editsimple.in', name: 'Aditi', role: 'admin' });
assert.equal(r.sent, false); assert.match(r.error!, /isn’t set up/); assert.ok(r.link?.startsWith('https://hrportal.editsimple.in/auth/confirm?'));
process.env.RESEND_API_KEY = 're_test'; resendStatus = 422;
r = await sendInvite({ email: 'aditi@editsimple.in', name: 'Aditi', role: 'admin' });
assert.equal(r.sent, false); assert.match(r.error!, /refused/); assert.ok(r.link);
ok('fallbacks: email not configured or Resend refuses → not sent, link returned to copy');

r = await sendInvite({ email: 'nobody@editsimple.in', name: 'X', role: 'employee' });
assert.equal(r.sent, false); assert.equal(r.link, undefined);
ok('no login for that email → clear error, no link');

console.log(`\nAll ${n} invite checks passed.`);
