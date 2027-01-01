// =====================================================================
// Regression: monthly credits for everyone + WFH grants (bugs reported 1 Jan 2027)
//
// Builds the database as it was up to 0022 (the buggy state), reproduces:
//   A. only employees whose allocation HR saved by hand got the monthly 1 CL / 1 EL / 4 WFH
//   B. a WFH grant to someone whose WFH sat on an older month didn't show / couldn't be used
//   C. a WFH grant made before the month's credit blocked that month's 4 WFH
// then applies 0023 and checks everything is fixed, idempotent and consistent.
//
// Usage:  PGHOST=localhost PGUSER=postgres PGPASSWORD=postgres node tests/monthly-credit.test.mjs
// =====================================================================
import pg from 'pg';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';

const DB = 'hr_monthly_credit';
const admin = new pg.Client({ database: 'postgres' });
await admin.connect();
await admin.query(`do $$ begin
  if not exists (select 1 from pg_roles where rolname='anon') then create role anon nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname='authenticated') then create role authenticated nologin noinherit; end if;
  if not exists (select 1 from pg_roles where rolname='service_role') then create role service_role nologin noinherit bypassrls; end if;
end $$`);
await admin.query(`drop database if exists ${DB} with (force)`);
await admin.query(`create database ${DB}`);
await admin.end();

const db = new pg.Pool({ database: DB, max: 3 });
await db.query(`
  create extension if not exists btree_gist;
  create schema if not exists auth;
  create table auth.users (id uuid primary key, email text, raw_user_meta_data jsonb default '{}', raw_app_meta_data jsonb default '{}');
  create or replace function auth.uid() returns uuid language sql stable as
    $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  grant usage on schema auth to anon, authenticated, service_role;
  grant execute on function auth.uid() to anon, authenticated;
  grant usage on schema public to anon, authenticated, service_role;
  alter default privileges in schema public grant all on tables to anon, authenticated, service_role;
  alter default privileges in schema public grant all on functions to anon, authenticated, service_role;
  alter default privileges in schema public grant all on sequences to anon, authenticated, service_role;
`);
const files = readdirSync('supabase/migrations').sort().filter((f) => !f.includes('cron'));
const FIX = files.find((f) => f.startsWith('0023'));
const timeTravel = `create or replace function public.today_local() returns date language sql stable security definer set search_path = public as
  $$ select coalesce(nullif(current_setting('app.today', true), '')::date, (now() at time zone 'Asia/Kolkata')::date) $$;`;
for (const f of files.filter((f) => f < FIX)) await db.query(readFileSync(`supabase/migrations/${f}`, 'utf8'));
await db.query(timeTravel);

let TODAY = '2026-11-03';
async function as(uid, sql, params = []) {
  const c = await db.connect();
  try {
    await c.query('begin');
    await c.query(`select set_config('app.today', $1, true), set_config('request.jwt.claim.sub', $2, true)`, [TODAY, uid ?? '']);
    if (uid) await c.query('set local role authenticated');
    const r = await c.query(sql, params);
    await c.query('commit');
    return r;
  } catch (e) { await c.query('rollback').catch(() => {}); throw e; } finally { c.release(); }
}
const sys = (sql, p) => as(null, sql, p);
let n = 0; const ok = (m) => console.log(`  ✓ ${++n}. ${m}`);

// People
const SA = '00000000-0000-0000-0000-0000000000a1';
await sys(`insert into auth.users (id, email, raw_app_meta_data) values ($1, 'sa@x.in', '{"role":"superadmin"}')`, [SA]);
const emp = async (code, cat, uid) => {
  if (uid) await sys(`insert into auth.users (id, email) values ($1, $2)`, [uid, `${code.toLowerCase()}@editsimple.in`]);
  return (await as(SA, `insert into employees (profile_id, employee_code, full_name, email, joining_date, category)
    values ($1, $2, $2, $3, '2025-01-01', $4) returning id`, [uid ?? null, code, `${code.toLowerCase()}@editsimple.in`, cat])).rows[0].id;
};
const U1 = '00000000-0000-0000-0000-0000000000b1';
const manual = await emp('MANUAL', 'office');          // HR saved allocation by hand
const legacy = await emp('LEGACY', 'office', U1);      // never configured
const granted = await emp('GRANTED', 'office');        // never configured, gets WFH grants
const perm = await emp('PERM', 'permanent_wfh');       // never configured, permanent WFH
await as(SA, `select set_allocation($1, 1, 1, 4)`, [manual]);
const bal = async (id) => {
  const r = (await sys(`select casual::float c, earned::float e, wfh::float w, wfh_month::text wm, casual_year y from leave_balances where employee_id=$1`, [id])).rows[0];
  return r;
};
const ov = async (id) => (await as(SA, `select wfh::float w, wfh_per_month::float a, wfh_granted_month::float g from leave_overview where employee_id=$1`, [id])).rows[0];

// ---- The buggy state (before 0023) ----
TODAY = '2026-12-01'; await sys(`select run_monthly_accrual()`);
assert.deepEqual([(await bal(manual)).c, (await bal(legacy)).c], [2, 0]); // manual: Nov + Dec; legacy: nothing
TODAY = '2026-12-10';
await as(SA, `select grant_special($1, 'wfh', 2, 'Internet outage')`, [granted]);
TODAY = '2026-12-31'; await sys(`select run_year_end_expiry()`);
TODAY = '2027-01-01'; await sys(`select run_monthly_accrual()`);
assert.equal((await bal(legacy)).w, 0); assert.equal((await bal(legacy)).e, 0);
// Bug C: WFH granted on 1 Jan before anything else for the unconfigured employee pins wfh_month to Jan.
await as(SA, `select grant_special($1, 'wfh', 1, 'New year WFH')`, [legacy]);
ok('reproduced: only the hand-configured employee got monthly credits; grants pinned WFH months');

// ---- Apply the fix on 1 Jan 2027 ----
{
  const c = await db.connect();
  await c.query(`select set_config('app.today', '2027-01-01', false)`);
  await c.query(readFileSync(`supabase/migrations/${FIX}`, 'utf8'));
  await c.query(timeTravel); // the fix file doesn't touch today_local, but keep time travel on
  c.release();
}
const bm = await bal(manual), bl = await bal(legacy), bg = await bal(granted), bp = await bal(perm);
assert.deepEqual([bl.c, bl.e, bl.w], [1, 1, 5], 'legacy: Jan credit 1/1/4 plus the 1 WFH granted that day');
assert.deepEqual([bg.c, bg.e, bg.w, bg.wm], [1, 1, 4, '2027-01-01'], 'December WFH grant expired, January 4 WFH credited');
assert.deepEqual([bp.c, bp.e, bp.w], [1, 1, 0], 'permanent WFH: no WFH allocation');
assert.equal(bm.c, 1, 'manual: December CL expired at year end, January credited');
assert.equal(bm.e, 3, 'manual EL keeps accumulating (Nov + Dec + Jan)');
const al = (await sys(`select e.employee_code, a.casual_per_month::float c, a.earned_per_month::float e, a.wfh_per_month::float w from leave_allocations a join employees e on e.id=a.employee_id where a.configured_at is not null order by 1`)).rows;
assert.equal(al.length, 4);
assert.deepEqual(al.find((r) => r.employee_code === 'PERM'), { employee_code: 'PERM', c: 1, e: 1, w: 0 });
ok('fix: every employee now has the standard allocation and got January 1 CL / 1 EL / 4 WFH (permanent WFH: 0 WFH)');

// Idempotent
const before = (await sys(`select count(*)::int c from leave_transactions`)).rows[0].c;
await sys(`select run_monthly_accrual()`); await sys(`select run_monthly_accrual()`);
assert.equal((await sys(`select count(*)::int c from leave_transactions`)).rows[0].c, before);
ok('running the monthly job again never doubles credits');

// New employees after the fix: standard allocation straight away
TODAY = '2027-01-12';
const fresh = await emp('FRESH', 'office');
await sys(`select run_monthly_accrual()`);
assert.deepEqual([(await bal(fresh)).c, (await bal(fresh)).e, (await bal(fresh)).w], [1, 1, 4]);
ok('a new employee gets 1 / 1 / 4 automatically on the next daily run');

// WFH grant shows as this month's WFH and the overview says how much was granted
await as(SA, `select grant_special($1, 'wfh', 1, 'Plumber visit')`, [fresh]);
let o = await ov(fresh);
assert.deepEqual([o.w, o.a, o.g], [5, 4, 1]);
ok('WFH grant: 5 available = 4 allocation + 1 granted (the page shows "5 of 4 + 1 granted")');

// Employee can actually use granted WFH
const Ufresh = '00000000-0000-0000-0000-0000000000c1';
await sys(`insert into auth.users (id, email) values ($1, 'f2@x.in')`, [Ufresh]);
await sys(`update employees set profile_id=$1 where id=$2`, [Ufresh, fresh]);
const r = (await as(Ufresh, `select apply_leave('wfh', '2027-01-13', '2027-01-15', 'home') j`)).rows[0].j;
assert.equal((await bal(fresh)).w, 2);
ok(`granted WFH can be used: 3 WFH days applied (${r.status ?? 'ok'}), 2 left`);

// Grant to someone whose WFH is on an older month (e.g. missed runs) lands in this month
await sys(`update leave_balances set wfh_month='2026-11-01' where employee_id=$1`, [granted]);
await sys(`delete from leave_transactions where employee_id=$1 and kind='monthly_credit' and leave_type='wfh' and period='2027-02-01'`, [granted]);
TODAY = '2027-02-03';
await as(SA, `select grant_special($1, 'wfh', 2, 'Travel day')`, [granted]);
const g2 = await bal(granted); o = await ov(granted);
assert.equal(g2.wm, '2027-02-01'); assert.deepEqual([o.w, o.g], [6, 2], 'Feb: 4 credited + 2 granted, old leftover expired');
ok('WFH grant when the WFH month was stale: old days expire, grant + this month’s 4 show correctly');

// Deduct WFH and revoke grant keep the overview right
await as(SA, `select grant_special($1, 'wfh', -1, 'Correction')`, [granted]);
o = await ov(granted); assert.deepEqual([o.w, o.g], [5, 1]);
ok('deductions count against "granted this month" too');

// Category change keeps WFH allocation in line
await as(SA, `update employees set category='office' where id=$1`, [perm]);
assert.equal(+(await sys(`select wfh_per_month from leave_allocations where employee_id=$1`, [perm])).rows[0].wfh_per_month, 4);
await as(SA, `update employees set category='permanent_wfh' where id=$1`, [perm]);
assert.equal(+(await sys(`select wfh_per_month from leave_allocations where employee_id=$1`, [perm])).rows[0].wfh_per_month, 0);
ok('switching Permanent WFH ↔ Office updates the monthly WFH allocation (0 ↔ 4)');

// Ledger consistency across everyone
const bad = (await sys(`
  select e.employee_code, t.lt from employees e join leave_balances b on b.employee_id=e.id
  cross join (values ('casual'::leave_type),('earned'),('wfh')) t(lt)
  left join lateral (select sum(amount) s from leave_transactions x where x.employee_id=e.id and x.leave_type=t.lt) s on true
  where coalesce(s.s,0) <> case t.lt when 'casual' then b.casual when 'earned' then b.earned else b.wfh end`)).rows;
assert.deepEqual(bad, []);
ok('every cached balance equals its ledger');

await db.end();
console.log(`\nAll ${n} monthly-credit checks passed.`);
