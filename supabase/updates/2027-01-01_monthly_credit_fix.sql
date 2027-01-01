-- Run once in Supabase → SQL Editor (existing project). Safe to run again.
-- 0023: monthly 1 CL / 1 EL / 4 WFH for everyone, WFH grant fixes, posts this month's missed credits.
-- Run 2026-12-31_profile_prompt.sql first if you haven't.

-- =====================================================================
-- EditSimple HR — 0023 Monthly credits for everyone + WFH grant fixes (1 Jan 2027)
--
-- Bugs fixed:
--   1. New employees started with a 0 / 0 / 0 allocation that was never "configured",
--      so the monthly job skipped them: only people whose allocation HR had saved by
--      hand got 1 CL + 1 EL + 4 WFH. Now every employee gets the standard allocation
--      (1 CL, 1 EL, 4 WFH; no WFH for Permanent WFH) from the day they're added, and
--      existing unconfigured employees are set to it.
--   2. Granting WFH to someone whose WFH was still on an older month put the days on
--      that old month, so they didn't show or couldn't be used ("WFH grant doesn't work").
--      And a WFH grant made before the month's credit blocked that month's 4 WFH.
--      WFH now always rolls to the current month first.
--   3. The balances page showed e.g. "9 of 8" after a WFH grant. The overview now
--      reports the WFH granted this month so it reads "9 of 8 + 1 granted".
--   4. Moving someone from Permanent WFH to Office / Hybrid left them with 0 WFH a month.
--      Category changes now keep the WFH allocation in line.
--   5. Credits missed this month are posted now (safe to re-run: never doubles up).
-- =====================================================================

-- ---------- 1. Standard allocation for everyone ---------------------------
alter table public.leave_allocations alter column casual_per_month set default 1;
alter table public.leave_allocations alter column earned_per_month set default 1;
alter table public.leave_allocations alter column wfh_per_month    set default 4;
alter table public.leave_allocations alter column configured_at    set default now();

create or replace function public.init_employee_rows()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.leave_allocations (employee_id, casual_per_month, earned_per_month, wfh_per_month, configured_at)
  values (new.id, 1, 1, case when new.category = 'permanent_wfh' then 0 else 4 end, now())
  on conflict do nothing;
  insert into public.leave_balances (employee_id) values (new.id) on conflict do nothing;
  return new;
end $$;

-- Existing employees whose allocation was never saved: give them the standard one.
update public.leave_allocations a
   set casual_per_month = case when a.casual_per_month = 0 and a.earned_per_month = 0 and a.wfh_per_month = 0 then 1 else a.casual_per_month end,
       earned_per_month = case when a.casual_per_month = 0 and a.earned_per_month = 0 and a.wfh_per_month = 0 then 1 else a.earned_per_month end,
       wfh_per_month    = case when a.casual_per_month = 0 and a.earned_per_month = 0 and a.wfh_per_month = 0
                               then case when e.category = 'permanent_wfh' then 0 else 4 end else a.wfh_per_month end,
       configured_at    = now()
  from public.employees e
 where e.id = a.employee_id and a.configured_at is null;

-- Changing someone's category keeps their WFH allocation in line:
-- Permanent WFH → no WFH days; back to Office / Hybrid → the standard 4 (if it was 0).
create or replace function public.sync_allocation_category()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  if new.category is distinct from old.category then
    if new.category = 'permanent_wfh' then
      update public.leave_allocations set wfh_per_month = 0 where employee_id = new.id;
    else
      update public.leave_allocations set wfh_per_month = 4 where employee_id = new.id and wfh_per_month = 0;
    end if;
  end if;
  return new;
end $$;
drop trigger if exists employees_category_alloc on public.employees;
create trigger employees_category_alloc after update of category on public.employees
  for each row execute function public.sync_allocation_category();

-- Office / Hybrid employees left with 0 WFH from an earlier Permanent WFH period get the standard 4.
update public.leave_allocations a set wfh_per_month = 4
  from public.employees e
 where e.id = a.employee_id and e.category <> 'permanent_wfh' and a.wfh_per_month = 0
   and a.casual_per_month = 1 and a.earned_per_month = 1 and a.updated_by is null;

-- ---------- 2. WFH month roll-over ---------------------------------------
-- Moves an employee's WFH to p_month: unused days from an older month expire
-- (a shortfall, i.e. a negative balance, is carried over as before).
create or replace function public._roll_wfh(p_emp uuid, p_month date)
returns void
language plpgsql security definer set search_path = public as $$
declare b public.leave_balances;
begin
  select * into b from public.leave_balances where employee_id = p_emp for update;
  if not found then return; end if;
  if b.wfh_month is null or b.wfh_month < p_month then
    if b.wfh > 0 then
      perform public._post_txn(p_emp, 'wfh', 'expiry', -b.wfh,
        coalesce(b.wfh_month, (p_month - interval '1 month')::date), null, null, 'Unused WFH expired at month end', null);
    end if;
    update public.leave_balances set wfh_month = p_month where employee_id = p_emp;
  end if;
end $$;
revoke all on function public._roll_wfh(uuid, date) from public, anon, authenticated;

create or replace function public.credit_monthly(p_emp uuid, p_month date)
returns void
language plpgsql security definer set search_path = public as $$
declare
  a public.leave_allocations;
  b public.leave_balances;
  v_month date := date_trunc('month', p_month)::date;
  v_year  int  := extract(year from p_month)::int;
  v_cap   numeric;
  v_amt   numeric;
begin
  select * into b from public.leave_balances where employee_id = p_emp for update;
  if not found then return; end if;
  select * into a from public.leave_allocations where employee_id = p_emp;
  select el_cap into v_cap from public.app_settings where id = 1;

  -- Close any earlier CL year first (covers a missed 31-Dec run).
  if b.casual_year is not null and b.casual_year < v_year then
    perform public.expire_casual(p_emp, b.casual_year);
  end if;

  -- Casual: accumulates within the calendar year.
  if not public._has_txn(p_emp, 'casual', 'monthly_credit', v_month) then
    select * into b from public.leave_balances where employee_id = p_emp;
    if b.casual_year is null or b.casual_year = v_year then
      perform public._post_txn(p_emp, 'casual', 'monthly_credit', a.casual_per_month, v_month, null, null,
                               'Monthly CL credit', null);
      update public.leave_balances set casual_year = v_year where employee_id = p_emp;
    end if;
  end if;

  -- Earned: accumulates, monthly credit stops at the cap (partial fill allowed).
  if not public._has_txn(p_emp, 'earned', 'monthly_credit', v_month) then
    select * into b from public.leave_balances where employee_id = p_emp;
    v_amt := least(a.earned_per_month, greatest(0, v_cap - b.earned));
    perform public._post_txn(p_emp, 'earned', 'monthly_credit', v_amt, v_month, null, null,
      case when v_amt < a.earned_per_month then format('Monthly EL credit (capped at %s)', v_cap)
           else 'Monthly EL credit' end, null);
  end if;

  -- WFH: no carry-forward. Roll to this month (expiring last month's leftover),
  -- then add this month's allocation once, even if a grant already arrived this month.
  if not public._has_txn(p_emp, 'wfh', 'monthly_credit', v_month) then
    select * into b from public.leave_balances where employee_id = p_emp;
    if b.wfh_month is null or b.wfh_month <= v_month then
      perform public._roll_wfh(p_emp, v_month);
      perform public._post_txn(p_emp, 'wfh', 'monthly_credit', a.wfh_per_month, v_month, null, null,
                               'Monthly WFH allocation', null);
    end if;
  end if;
end $$;

create or replace function public.grant_special(p_emp uuid, p_type public.leave_type, p_days numeric, p_reason text)
returns uuid
language plpgsql security definer set search_path = public as $$
declare
  e       public.employees;
  a       public.leave_allocations;
  b       public.leave_balances;
  v_today date := public.today_local();
  v_month date := date_trunc('month', public.today_local())::date;
  v_bal   numeric;
  v_gid   uuid;
begin
  if not public.is_superadmin() then
    raise exception 'Only a Superadmin can grant or deduct days' using errcode = '42501';
  end if;
  if p_type::text = 'unpaid' then raise exception 'Unpaid leave has no balance to grant' using errcode = 'P0001'; end if;
  if p_days is null or p_days = 0 or abs(p_days) > 31 or p_days * 2 <> trunc(p_days * 2) then
    raise exception 'Days must be between 0.5 and 31, in steps of 0.5' using errcode = 'P0001';
  end if;
  if length(trim(coalesce(p_reason, ''))) = 0 then raise exception 'Add a reason' using errcode = 'P0001'; end if;
  if length(p_reason) > 500 then raise exception 'Reason must be under 500 characters' using errcode = 'P0001'; end if;

  select * into e from public.employees where id = p_emp;
  if not found then raise exception 'Employee not found' using errcode = 'P0001'; end if;
  if e.status <> 'active' then raise exception 'Employee is inactive' using errcode = 'P0001'; end if;
  if p_type = 'wfh' and e.category = 'permanent_wfh' then
    raise exception 'Permanent WFH employees don''t use WFH days' using errcode = 'P0001';
  end if;

  -- Bring balances to the current period first (idempotent).
  select * into a from public.leave_allocations where employee_id = p_emp;
  if a.configured_at is not null and e.joining_date <= (v_month + interval '1 month - 1 day')::date then
    perform public.credit_monthly(p_emp, v_month);
  end if;
  -- WFH lives in the current month only: close an older month first, so the grant
  -- lands in (and shows as) this month's WFH.
  if p_type = 'wfh' then perform public._roll_wfh(p_emp, v_month); end if;
  select * into b from public.leave_balances where employee_id = p_emp for update;

  if p_days < 0 then
    v_bal := public._usable_balance(b, p_type, v_today);
    if v_bal + p_days < 0 then
      raise exception 'Can''t deduct % day(s): only % available', trim_scale(-p_days), trim_scale(greatest(v_bal, 0))
        using errcode = 'P0001';
    end if;
  end if;

  insert into public.special_grants (employee_id, leave_type, days, reason, granted_by, granted_on)
  values (p_emp, p_type, p_days, trim(p_reason), auth.uid(), v_today)
  returning id into v_gid;

  perform public._post_txn(p_emp, p_type, 'special_grant', p_days, null, null, v_gid,
    case when p_days < 0 then 'Deducted: ' else '' end || trim(p_reason), auth.uid());

  if p_type = 'casual' then
    -- If this year's CL is already closed (31 Dec after the year-end run), leave the
    -- year open-ended so the next month's credit still rolls into the new year.
    update public.leave_balances
       set casual_year = coalesce(casual_year,
             case when public._has_txn(p_emp, 'casual', 'expiry', make_date(extract(year from v_today)::int, 1, 1)) then null
                  else extract(year from v_today)::int end)
     where employee_id = p_emp;
  end if;
  return v_gid;
end $$;

-- ---------- 3. Overview: WFH granted this month --------------------------
create or replace view public.leave_overview with (security_invoker = true) as
select
  e.id as employee_id, e.full_name, e.employee_code, e.email, e.department, e.category, e.status,
  a.casual_per_month, a.earned_per_month, a.wfh_per_month,
  b.casual,
  b.earned,
  case when b.wfh_month = date_trunc('month', public.today_local())::date then b.wfh else 0 end as wfh,
  coalesce(p.casual, 0) as pending_casual,
  coalesce(p.earned, 0) as pending_earned,
  coalesce(p.wfh, 0)    as pending_wfh,
  coalesce(p.unpaid, 0) as pending_unpaid,
  coalesce(u.month, 0)  as unpaid_month,
  coalesce(u.year, 0)   as unpaid_year,
  coalesce(g.wfh, 0)    as wfh_granted_month
from public.employees e
join public.leave_allocations a on a.employee_id = e.id
join public.leave_balances    b on b.employee_id = e.id
left join lateral (
  select sum(days) filter (where leave_type = 'casual') as casual,
         sum(days) filter (where leave_type = 'earned') as earned,
         sum(days) filter (where leave_type = 'wfh'
                             and start_date >= date_trunc('month', public.today_local())::date) as wfh,
         sum(days) filter (where leave_type::text = 'unpaid') as unpaid
  from public.leave_requests r
  where r.employee_id = e.id and r.status = 'pending'
) p on true
left join lateral (
  select sum(days) filter (where date_trunc('month', start_date) = date_trunc('month', public.today_local())) as month,
         sum(days) filter (where extract(year from start_date) = extract(year from public.today_local())) as year
  from public.leave_requests r
  where r.employee_id = e.id and r.status = 'approved' and r.leave_type::text = 'unpaid'
) u on true
left join lateral (
  -- Net WFH days granted / deducted this month (revocations included).
  select sum(t.amount) as wfh
  from public.leave_transactions t
  join public.special_grants sg on sg.id = t.grant_id
  where t.employee_id = e.id and t.leave_type = 'wfh'
    and sg.granted_on >= date_trunc('month', public.today_local())::date
) g on true;

-- ---------- 5. Post this month's missed credits now ------------------------
select public.run_monthly_accrual();
