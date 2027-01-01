import crypto from 'node:crypto';
// Local stand-in for Supabase (Auth + PostgREST subset) with sample data, for
// viewing every page without a real project. Dev/visual checks only.
// Usage: node scripts/fake-supabase.mjs   (listens on :54321)
// Sign in by setting the cookie from /_fake/login?as=super|admin|emp on the app.
import http from 'node:http';

const T = '2026-12-24';
const d = (n) => { const x = new Date(`${T}T00:00:00Z`); x.setUTCDate(x.getUTCDate() + n); return x.toISOString().slice(0, 10); };
const uid = (n) => `00000000-0000-0000-0000-${String(n).padStart(12, '0')}`;

const people = [
  ['Animesh Kumar', 'Management', 'Founder', 'office', 'superadmin', '1990-03-02', '2021-04-01'],
  ['Ishita Verma', 'HR', 'HR Manager', 'office', 'admin', '1994-12-27', '2022-06-13'],
  ['Asha Rao', 'Design', 'Designer', 'office', 'employee', '1996-12-26', '2025-01-02'],
  ['Kabir Mehta', 'Video', 'Video Editor', 'office', 'employee', '2000-02-29', '2023-12-24'],
  ['Meera Iyer', 'Video', 'Senior Editor', 'permanent_wfh', 'employee', null, '2023-03-10'],
  ['Rohan Das', 'Design', 'Motion Designer', 'office', 'employee', '1998-07-14', '2024-08-19'],
  ['Priya Nair', 'Video', 'Colorist', 'office', 'employee', '1997-05-21', '2024-02-05'],
  ['Neha Gupta', 'Accounts', 'Accountant', 'office', 'employee', '1993-10-02', '2022-11-01'],
  ['Vikram Shah', 'Design', 'Junior Designer', 'office', 'employee', '2001-01-11', '2025-12-29'],
  ['Sara Khan', 'Video', 'Editor', 'permanent_wfh', 'employee', '1999-09-09', '2024-05-06'],
];
const profiles = people.map(([n, , , , role], i) => ({ id: uid(i + 1), email: `${n.split(' ')[0].toLowerCase()}@editsimple.in`, full_name: n, role, is_active: true, created_at: '2025-01-01T00:00:00Z' }));
const employees = people.map(([n, dept, des, cat, , dob, join], i) => ({
  id: uid(100 + i), profile_id: uid(i + 1), employee_code: `ES${String(i + 1).padStart(3, '0')}`, full_name: n,
  email: `${n.split(' ')[0].toLowerCase()}@editsimple.in`, department: dept, designation: des, joining_date: join,
  date_of_birth: dob, category: cat, status: 'active', created_at: '2025-01-01T00:00:00Z',
  phone: i === 2 ? '+91 98765 43210' : '', emergency_name: i === 2 ? 'Sunita Rao' : '', emergency_relation: i === 2 ? 'Mother' : '', emergency_phone: i === 2 ? '+91 98111 22233' : '',
}));
const E = (i) => employees[i].id;
const bal = [[0, 0, 0], [2, 9, 3], [3, 12.5, 2], [1, 6, 0], [4, 15, 0], [0, 4, 1], [2, 8, 3], [5, 18, 4], [1, 1, 4], [2, 7, 0]];
const leave_balances = employees.map((e, i) => ({ employee_id: e.id, casual: bal[i][0], earned: bal[i][1], wfh: e.category === 'permanent_wfh' ? 0 : bal[i][2], casual_year: 2026, wfh_month: '2026-12-01' }));
const leave_allocations = employees.map((e) => ({ employee_id: e.id, casual_per_month: 1, earned_per_month: 1, wfh_per_month: e.category === 'permanent_wfh' ? 0 : 4 }));
let rid = 0;
const req = (i, type, s, e, days, status, extra = {}) => ({
  id: uid(500 + ++rid), employee_id: E(i), leave_type: type, start_date: s, end_date: e, days, reason: extra.reason ?? '',
  status, decision_note: '', created_at: `${d(extra.ago ?? -2)}T09:12:00Z`, decided_at: status === 'pending' ? null : `${d(-1)}T10:00:00Z`,
  half_day: !!extra.half, half_day_session: extra.half ?? null, is_extra: !!extra.isExtra, extra_days: extra.extraDays ?? 0,
  auto_approved: status === 'approved' && !extra.isExtra, cancelled_by: null, decided_by: status === 'pending' ? null : uid(1),
});
const leave_requests = [
  req(3, 'unpaid', d(4), d(6), 3, 'pending', { reason: 'Family function in Jaipur', ago: -2 }),
  req(2, 'wfh', d(6), d(7), 2, 'pending', { reason: 'Plumber visit at home', isExtra: true, ago: -1 }),
  req(4, 'unpaid', d(11), d(11), 1, 'pending', { reason: 'Personal work', ago: 0 }),
  req(5, 'earned', d(0), d(2), 3, 'approved'),
  req(6, 'casual', d(0), d(0), 1, 'approved'),
  req(2, 'wfh', d(0), d(0), 1, 'approved'),
  req(3, 'wfh', d(0), d(0), 0.5, 'approved', { half: 'first' }),
  req(7, 'casual', d(2), d(2), 1, 'approved'),
  req(2, 'casual', d(7), d(7), 1, 'approved'),
  req(2, 'earned', d(12), d(16), 5, 'approved'),
  req(8, 'wfh', d(-3), d(-3), 0.5, 'cancelled', { half: 'second' }),
  req(3, 'unpaid', d(-10), d(-10), 1, 'rejected'),
  req(1, 'earned', d(-20), d(-18), 3, 'approved'),
];
const leave_transactions = [
  { id: 9, employee_id: E(2), leave_type: 'wfh', kind: 'debit', amount: -1, balance_after: 2, note: 'WFH, 24 Dec', created_at: `${d(-1)}T09:00:00Z`, period: '2026-12-01' },
  { id: 8, employee_id: E(2), leave_type: 'wfh', kind: 'monthly_credit', amount: 4, balance_after: 4, note: 'Monthly credit', created_at: '2026-12-01T00:05:00Z', period: '2026-12-01' },
  { id: 7, employee_id: E(2), leave_type: 'casual', kind: 'monthly_credit', amount: 1, balance_after: 3, note: 'Monthly credit', created_at: '2026-12-01T00:05:00Z', period: '2026-12-01' },
  { id: 6, employee_id: E(2), leave_type: 'earned', kind: 'monthly_credit', amount: 1, balance_after: 12.5, note: 'Monthly credit', created_at: '2026-12-01T00:05:00Z', period: '2026-12-01' },
  { id: 5, employee_id: E(2), leave_type: 'casual', kind: 'debit', amount: -1, balance_after: 2, note: 'Casual leave, 28 Nov', created_at: '2026-11-27T10:00:00Z', period: '2026-11-01' },
];
const special_grants = [
  { id: uid(900), employee_id: E(3), leave_type: 'earned', days: 2, reason: 'Weekend shoot for client launch', granted_on: d(-6), granted_by: uid(1), revoked_at: null, revoked_days: 0, revoke_owed: 0, updated_at: null },
  { id: uid(901), employee_id: E(2), leave_type: 'wfh', days: 1, reason: 'Home internet install', granted_on: d(-12), granted_by: uid(1), revoked_at: null, revoked_days: 0, revoke_owed: 0, updated_at: null },
  { id: uid(902), employee_id: E(6), leave_type: 'casual', days: -1, reason: 'Unreported absence on 3 Dec', granted_on: d(-18), granted_by: uid(1), revoked_at: null, revoked_days: 0, revoke_owed: 0, updated_at: null },
];
const holidays = [
  ['2026-12-25', 'Christmas'], ['2027-01-01', 'New Year’s Day'], ['2027-01-26', 'Republic Day'], ['2027-03-22', 'Holi'], ['2026-11-08', 'Diwali'], ['2026-10-02', 'Gandhi Jayanti'],
].map(([holiday_date, name], i) => ({ id: uid(800 + i), holiday_date, name }));
const app_settings = [{ id: 1, weekend_days: [0, 6], timezone: 'Asia/Kolkata', el_cap: 20, ai_mode: 'smart', celebrate_email_person: true, celebrate_email_team: false, email_senders: ['hr@editsimple.in'], profile_prompt: { enabled: true, roles: ['employee', 'admin'], fields: ['date_of_birth', 'phone', 'emergency'] }, updated_at: null }];
const announcements = [
  { id: uid(950), created_at: `${d(-2)}T06:30:00Z`, subject: 'Office closed on 25 December', from_address: 'hr@editsimple.in', reply_to: '', audience: { label: 'Everyone (8)' }, recipients: 8, delivered: 8, failed: 0, status: 'sent', scheduled_for: null, cc: ['founder@editsimple.in'], attachments: [{ name: 'Holiday-list-2027.pdf', size: 184320, path: 'x/holiday.pdf' }], body: 'Hi {first_name},\n\nThe office will be closed on 25 December for Christmas.\n\nRegards,\nHR' },
  { id: uid(951), created_at: `${d(-9)}T05:10:00Z`, subject: 'Salary for November has been credited', from_address: 'hr@editsimple.in', reply_to: '', audience: { label: 'Everyone (8)' }, recipients: 8, delivered: 8, failed: 0, status: 'sent', scheduled_for: null, cc: [], attachments: [], body: 'Hi {first_name},\n\nYour salary for November has been credited.' },
  { id: uid(952), created_at: `${d(-1)}T05:10:00Z`, subject: 'Happy New Year, {first_name}!', from_address: 'hr@editsimple.in', reply_to: '', audience: { label: 'Everyone (8)' }, recipients: 8, delivered: 8, failed: 0, status: 'scheduled', scheduled_for: '2027-01-01T03:30:00Z', cc: [], attachments: [], body: 'Hi {first_name},\n\nHappy New Year!' },
];
const announcement_recipients = [
  ...employees.slice(0, 8).map((e, i) => ({ id: uid(1100 + i), announcement_id: uid(950), employee_id: e.id, name: e.full_name, email: e.email, kind: 'to', token: uid(1200 + i), provider_id: 'r' + i, delivered: true,
    opened_at: i < 6 ? `${d(-2)}T0${7 + (i % 3)}:1${i}:00Z` : null, last_opened_at: i < 6 ? `${d(-1)}T09:00:00Z` : null, open_count: i < 6 ? 1 + (i % 3) : 0 })),
  { id: uid(1150), announcement_id: uid(950), employee_id: null, name: '', email: 'founder@editsimple.in', kind: 'cc', token: uid(1250), provider_id: 'c1', delivered: true, opened_at: `${d(-2)}T07:00:00Z`, last_opened_at: `${d(-2)}T07:00:00Z`, open_count: 1 },
  ...employees.slice(0, 8).map((e, i) => ({ id: uid(1300 + i), announcement_id: uid(951), employee_id: e.id, name: e.full_name, email: e.email, kind: 'to', token: uid(1400 + i), provider_id: 's' + i, delivered: true,
    opened_at: i < 7 ? `${d(-9)}T06:00:00Z` : null, last_opened_at: null, open_count: i < 7 ? 1 : 0 })),
  ...employees.slice(0, 8).map((e, i) => ({ id: uid(1500 + i), announcement_id: uid(952), employee_id: e.id, name: e.full_name, email: e.email, kind: 'to', token: uid(1600 + i), provider_id: 'n' + i, delivered: true, opened_at: null, last_opened_at: null, open_count: 0 })),
];
const email_templates = [
  { id: uid(1700), name: 'Monthly town hall', subject: 'Town hall on [Date]', body: 'Hi {first_name},\n\nOur monthly town hall is on [Date] at 4 pm.\n\nRegards,\nHR', created_by: uid(1), created_at: `${d(-20)}T06:00:00Z`, updated_at: `${d(-20)}T06:00:00Z` },
];
const storage = new Map();
const assistant_chats = [
  { id: uid(970), user_id: uid(1), title: 'Who is on leave next week?', created_at: `${d(-1)}T08:00:00Z`, updated_at: `${d(-1)}T08:01:00Z` },
  { id: uid(971), user_id: uid(1), title: 'Unpaid days in November', created_at: `${d(-4)}T08:00:00Z`, updated_at: `${d(-4)}T08:01:00Z` },
];
const tables = { profiles, employees, leave_balances, leave_allocations, leave_requests, leave_transactions, special_grants, holidays, app_settings, announcements, announcement_recipients, email_templates, assistant_chats, assistant_messages: [], assistant_cache: [], push_subscriptions: [], celebration_log: [] };

// leave_overview view
const overview = () => employees.map((e, i) => {
  const a = leave_allocations[i], b = leave_balances[i];
  const pend = (t) => leave_requests.filter((r) => r.employee_id === e.id && r.status === 'pending' && r.leave_type === t).reduce((s, r) => s + r.days, 0);
  return { employee_id: e.id, full_name: e.full_name, employee_code: e.employee_code, email: e.email, department: e.department, category: e.category, status: e.status,
    casual_per_month: a.casual_per_month, earned_per_month: a.earned_per_month, wfh_per_month: a.wfh_per_month, casual: b.casual, earned: b.earned, wfh: b.wfh,
    pending_casual: pend('casual'), pending_earned: pend('earned'), pending_wfh: pend('wfh'), pending_unpaid: pend('unpaid'), unpaid_month: i === 3 ? 1 : 0, unpaid_year: i === 3 ? 2 : 0, wfh_granted_month: i === 2 ? 1 : 0 };
});

const FK = { employee: { employees: (row) => row.employee_id ? ['id', row.employee_id] : ['profile_id', row.id] }, profile: { profiles: (row) => ['id', row.profile_id] }, granter: { profiles: (row) => ['id', row.granted_by] } };

function splitTop(s) { const out = []; let depth = 0, cur = ''; for (const ch of s) { if (ch === '(') depth++; if (ch === ')') depth--; if (ch === ',' && depth === 0) { out.push(cur.trim()); cur = ''; } else cur += ch; } if (cur.trim()) out.push(cur.trim()); return out; }
function project(row, select, tableName) {
  if (!select || select === '*') return { ...row };
  const o = {};
  for (const part of splitTop(select)) {
    const m = part.match(/^(?:(\w+):)?(\w+)(?:!\w+)?\((.*)\)$/s);
    if (m) {
      const alias = m[1] ?? m[2], table = m[2];
      const rule = FK[alias]?.[table] ?? FK[table.replace(/s$/, '')]?.[table];
      const src = tables[table] ?? [];
      let rel = null;
      if (rule) { const [col, val] = rule(row); const hits = src.filter((r) => r[col] === val); rel = hits[0] ? project(hits[0], m[3], table) : null; if (tableName === 'profiles' && alias === 'employee') rel = hits.map((h) => project(h, m[3], table)); }
      o[alias] = rel;
    } else if (part === '*') Object.assign(o, row);
    else { const [name, alias] = part.split(':').reverse(); o[alias && part.includes(':') ? part.split(':')[0] : name] = row[name.split('::')[0]]; }
  }
  return o;
}
const cast = (v) => (v === 'null' ? null : v === 'true' ? true : v === 'false' ? false : v);
function test(row, col, expr) {
  const [op, ...rest] = expr.split('.'); const raw = rest.join('.'); const v = row[col];
  switch (op) {
    case 'eq': return String(v) === raw; case 'neq': return String(v) !== raw;
    case 'gt': return v > raw; case 'gte': return v >= raw; case 'lt': return v < raw; case 'lte': return v <= raw;
    case 'is': return v === cast(raw) || (raw === 'null' && v == null);
    case 'in': return raw.replace(/^\(|\)$/g, '').split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(v));
    case 'ilike': case 'like': return String(v ?? '').toLowerCase().includes(raw.replace(/[%*]/g, '').toLowerCase());
    case 'not': return !test(row, col, raw);
    default: return true;
  }
}
function orFilter(row, expr) { return splitTop(expr.replace(/^\(|\)$/g, '')).some((c) => { const [col, ...r] = c.split('.'); return test(row, col, r.join('.')); }); }

function query(table, params) {
  let rows = table === 'leave_overview' ? overview() : [...(tables[table] ?? [])];
  for (const [k, v] of params) {
    if (['select', 'order', 'limit', 'offset', 'on_conflict', 'columns'].includes(k)) continue;
    if (k === 'or') rows = rows.filter((r) => orFilter(r, v));
    else if (!k.includes('.')) rows = rows.filter((r) => test(r, k, v));
  }
  const order = params.get('order');
  if (order) for (const o of order.split(',').reverse()) { const [c, dir] = o.split('.'); rows.sort((a, b) => (a[c] > b[c] ? 1 : a[c] < b[c] ? -1 : 0) * (dir === 'desc' ? -1 : 1)); }
  const total = rows.length; const off = Number(params.get('offset') ?? 0); const lim = params.get('limit');
  rows = rows.slice(off, lim ? off + Number(lim) : undefined);
  return { rows: rows.map((r) => project(r, params.get('select'), table)), total };
}

const rpc = {
  hr_overview: () => ({ total: 10, permanent_wfh: 2, office: 8, hybrid: 0, on_leave_today: 2, wfh_today: 2, pending_leave: 2, pending_wfh: 1, pending_unpaid: 2, unpaid_month: 1, today: T }),
  team_calendar: (b) => leave_requests.filter((r) => r.status === 'approved' && r.end_date >= b.p_from && r.start_date <= b.p_to)
    .map((r) => ({ employee_id: r.employee_id, full_name: employees.find((e) => e.id === r.employee_id).full_name, leave_type: r.leave_type, start_date: r.start_date, end_date: r.end_date, half_day: r.half_day, half_day_session: r.half_day_session })),
  upcoming_celebrations: () => [
    { employee_id: E(3), full_name: 'Kabir Mehta', department: 'Video', kind: 'anniversary', on_date: T, years: 3 },
    { employee_id: E(2), full_name: 'Asha Rao', department: 'Design', kind: 'birthday', on_date: d(2), years: null },
    { employee_id: E(1), full_name: 'Ishita Verma', department: 'HR', kind: 'birthday', on_date: d(3), years: null },
    { employee_id: E(8), full_name: 'Vikram Shah', department: 'Design', kind: 'anniversary', on_date: d(5), years: 1 },
  ],
  hr_data_version: () => 1,
  update_my_details: () => null,
  record_email_open: (b) => { const r = announcement_recipients.find((x) => x.token === b.p_token); if (r) { r.opened_at ??= new Date().toISOString(); r.open_count++; } return null; },
};

const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
export const tokenFor = (who) => { const p = profiles[{ super: 0, admin: 1, emp: 2 }[who] ?? 0]; return `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: p.id, email: p.email, role: 'authenticated', aud: 'authenticated', exp: 4102444800, iat: 1700000000 })}.c2ln`; };
const whoFromAuth = (h) => { try { return JSON.parse(Buffer.from((h ?? '').replace('Bearer ', '').split('.')[1], 'base64url').toString()).sub; } catch { return null; } };

http.createServer(async (req, res) => {
  const url = new URL(req.url, 'http://x');
  const chunks = []; for await (const c of req) chunks.push(c); const raw = Buffer.concat(chunks); const body = raw.toString();
  const cors = { 'access-control-allow-origin': req.headers.origin ?? '*', 'access-control-allow-credentials': 'true', 'access-control-allow-headers': req.headers['access-control-request-headers'] ?? '*', 'access-control-allow-methods': 'GET,POST,PUT,PATCH,DELETE,OPTIONS' };
  if (req.method === 'OPTIONS') { res.writeHead(204, cors); return res.end(); }
  const send = (status, data, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...cors, ...headers }); res.end(data === undefined ? '' : JSON.stringify(data)); };
  if (url.pathname === '/auth/v1/user') {
    const sub = whoFromAuth(req.headers.authorization); const p = profiles.find((x) => x.id === sub);
    return p ? send(200, { id: p.id, email: p.email, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: p.created_at }) : send(401, { msg: 'no user' });
  }
  if (url.pathname.startsWith('/auth/v1/.well-known')) return send(200, { keys: [] });
  const au = url.pathname.match(/^\/auth\/v1\/admin\/users\/([\w-]+)$/);
  if (au && req.method === 'GET') return send(200, { id: au[1], email: 'x@editsimple.in', last_sign_in_at: au[1].endsWith('8') ? null : '2026-12-01T05:00:00Z' });
  if (url.pathname === '/auth/v1/admin/generate_link') return send(200, { action_link: 'https://x', hashed_token: 'hash123', properties: { hashed_token: 'hash123', action_link: 'https://x' } });
  if (url.pathname.startsWith('/auth/v1/')) return send(200, {});
  const st = url.pathname.match(/^\/storage\/v1\/object\/(?:authenticated\/)?([\w-]+)\/?(.*)$/);
  if (st) {
    const key = `${st[1]}/${decodeURIComponent(st[2])}`;
    if (req.method === 'POST' || req.method === 'PUT') { storage.set(key, { raw, type: req.headers['content-type'] }); return send(200, { Key: key, Id: key }); }
    if (req.method === 'DELETE') { for (const pfx of JSON.parse(body || '{}').prefixes ?? []) storage.delete(`${st[1]}/${pfx}`); return send(200, []); }
    const f = storage.get(key); if (!f) return send(404, { message: 'Object not found', statusCode: '404' });
    res.writeHead(200, { 'content-type': f.type ?? 'application/octet-stream', ...cors }); return res.end(f.raw);
  }
  const m = url.pathname.match(/^\/rest\/v1\/(rpc\/)?(\w+)$/);
  if (!m) return send(404, { message: 'not found' });
  if (m[1]) { const fn = rpc[m[2]]; return fn ? send(200, fn(body ? JSON.parse(body) : Object.fromEntries(url.searchParams))) : send(200, null); }
  if (['email_templates', 'announcements', 'announcement_recipients', 'app_settings'].includes(m[2]) && req.method !== 'GET' && req.method !== 'HEAD') {
    const t = tables[m[2]];
    const match = (r) => [...url.searchParams].every(([k, v]) => ['select', 'on_conflict', 'columns'].includes(k) || test(r, k, v));
    if (req.method === 'DELETE') { for (let i = t.length - 1; i >= 0; i--) if (match(t[i])) t.splice(i, 1); return send(200, []); }
    const one = (req.headers.accept ?? '').includes('vnd.pgrst.object');
    if (req.method === 'PATCH') { const p = JSON.parse(body); const hit = t.filter(match); hit.forEach((r) => Object.assign(r, p)); return send(200, one ? hit[0] : hit); }
    const items = [].concat(JSON.parse(body || '[]')); const out = [];
    for (const it of items) { const ex = it.id && t.find((r) => r.id === it.id); if (ex) { Object.assign(ex, it); out.push(ex); } else { const row = { id: it.id ?? crypto.randomUUID(), created_at: new Date().toISOString(), ...it }; t.unshift(row); out.push(row); } }
    return send(201, one ? out[0] : out);
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(201, []);
  const { rows, total } = query(m[2], url.searchParams);
  const single = (req.headers.accept ?? '').includes('vnd.pgrst.object');
  const headers = { 'content-range': `0-${Math.max(0, rows.length - 1)}/${total}` };
  if (req.method === 'HEAD') return send(200, undefined, headers);
  if (single) return rows.length ? send(200, rows[0], headers) : send(406, { code: 'PGRST116', message: 'no rows', details: '', hint: '' });
  return send(200, rows, headers);
}).listen(54321, () => console.log('fake supabase on :54321'));
