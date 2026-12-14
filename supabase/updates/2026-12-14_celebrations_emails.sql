-- Run once in Supabase → SQL Editor (existing project). Safe to run again.
-- 0018: employees can cancel an approved WFH on the same day.
-- 0019: birthdays & work anniversaries, Emails page (announcements), email settings.

-- >>>>>>>>>> 0018_wfh_cancel_same_day.sql <<<<<<<<<<
-- 0018: employees can cancel an approved WFH on the same day (full refund). Leave still only before it starts.
create or replace function public.cancel_request(p_id uuid)
returns json
language plpgsql security definer set search_path = public as $$
declare
  r        public.leave_requests;
  b        public.leave_balances;
  g        public.special_grants;
  v_today  date := public.today_local();
  v_refund numeric := 0;
  v_left   numeric;
  v_take   numeric;
  v_claw   numeric := 0;
  v_ok     boolean;
begin
  select * into r from public.leave_requests where id = p_id for update;
  if not found or (r.employee_id is distinct from public.my_employee_id() and not public.is_superadmin()) then
    raise exception 'Request not found' using errcode = 'P0001';
  end if;
  if r.status not in ('pending', 'approved') then
    raise exception 'This request is already %', r.status using errcode = 'P0001';
  end if;
  -- WFH can be cancelled on the day itself (e.g. coming to office after all); leave only before it starts.
  if r.status = 'approved' and (r.start_date < v_today or (r.start_date = v_today and r.leave_type::text <> 'wfh')) then
    raise exception '% that has already started can''t be cancelled',
      case when r.leave_type::text = 'wfh' then 'WFH' else 'Leave' end using errcode = 'P0001';
  end if;

  if r.status = 'approved' and r.leave_type::text <> 'unpaid' then
    select * into b from public.leave_balances where employee_id = r.employee_id for update;
    select coalesce(-sum(amount), 0) into v_refund from public.leave_transactions
     where request_id = r.id and kind = 'debit';
    v_ok := case r.leave_type::text
              when 'casual' then b.casual_year is null or b.casual_year = extract(year from r.start_date)::int
              when 'earned' then true
              else b.wfh_month = date_trunc('month', r.start_date)::date
            end;
    if v_refund > 0 and v_ok then
      perform public._post_txn(r.employee_id, r.leave_type, 'adjustment', v_refund, null, r.id, null,
        'Refund: approved leave cancelled', auth.uid());
      -- Revoked grants whose days were booked on leave: take them back from the refund.
      v_left := v_refund;
      for g in select * from public.special_grants
                where employee_id = r.employee_id and leave_type = r.leave_type and revoke_owed > 0
                order by revoked_at for update loop
        exit when v_left <= 0;
        select * into b from public.leave_balances where employee_id = r.employee_id;
        if not public._grant_period_open(g, b) then continue; end if;
        v_take := least(g.revoke_owed, v_left);
        perform public._post_txn(r.employee_id, r.leave_type, 'adjustment', -v_take, null, null, g.id,
          format('Revoked grant: %s day(s) taken back from the refund', trim_scale(v_take)), auth.uid());
        update public.special_grants
           set revoke_owed = revoke_owed - v_take, revoked_days = coalesce(revoked_days, 0) + v_take
         where id = g.id;
        v_left := v_left - v_take;
        v_claw := v_claw + v_take;
      end loop;
    else
      v_refund := 0;
    end if;
  end if;

  update public.leave_requests
     set status = 'cancelled', cancelled_by = auth.uid(), cancelled_at = now()
   where id = p_id;

  return json_build_object('refunded', v_refund - v_claw, 'clawed_back', v_claw, 'was', r.status);
end $$;

-- ---------- Overviews ----------------------------------------------------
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
  coalesce(u.year, 0)   as unpaid_year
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
) u on true;

create or replace function public.hr_overview()
returns json
language plpgsql stable security definer set search_path = public as $$
declare v_today date := public.today_local();
begin
  if not public.is_staff() then raise exception 'Not allowed' using errcode = '42501'; end if;
  return json_build_object(
    'total',          (select count(*) from employees where status = 'active'),
    'permanent_wfh',  (select count(*) from employees where status = 'active' and category = 'permanent_wfh'),
    'office',         (select count(*) from employees where status = 'active' and category <> 'permanent_wfh'),
    'hybrid',         0,
    'on_leave_today', (select count(distinct r.employee_id) from leave_requests r join employees e on e.id = r.employee_id
                        where e.status = 'active' and r.status = 'approved' and r.leave_type::text <> 'wfh'
                          and v_today between r.start_date and r.end_date),
    'wfh_today',      (select count(distinct r.employee_id) from leave_requests r join employees e on e.id = r.employee_id
                        where e.status = 'active' and r.status = 'approved' and r.leave_type = 'wfh'
                          and v_today between r.start_date and r.end_date),
    'pending_leave',  (select count(*) from leave_requests where status = 'pending' and leave_type::text <> 'wfh'),
    'pending_wfh',    (select count(*) from leave_requests where status = 'pending' and leave_type = 'wfh'),
    'pending_unpaid', (select count(*) from leave_requests where status = 'pending' and leave_type::text = 'unpaid'),
    'unpaid_month',   (select coalesce(sum(days), 0) from leave_requests
                        where status = 'approved' and leave_type::text = 'unpaid'
                          and date_trunc('month', start_date) = date_trunc('month', v_today)),
    'today',          v_today
  );
end $$;


-- >>>>>>>>>> 0019_celebrations_announcements.sql <<<<<<<<<<
-- =====================================================================
-- EditSimple HR — 0019 Birthdays, work anniversaries & email announcements (14 Dec 2026)
--
--   1. employees.date_of_birth (optional). Everyone sees upcoming birthdays /
--      anniversaries by day and month only — never the birth year.
--   2. celebration_log: one row per person / kind / year so the daily job
--      never emails twice.
--   3. app_settings: who gets celebration emails + the sender addresses the
--      Superadmin may use for announcements.
--   4. announcements: history of emails sent from the Emails page.
-- =====================================================================

alter table public.employees add column if not exists date_of_birth date
  check (date_of_birth is null or date_of_birth between date '1940-01-01' and date '2015-12-31');

alter table public.app_settings
  add column if not exists celebrate_email_person boolean not null default true,   -- wish the person
  add column if not exists celebrate_email_team   boolean not null default false,  -- tell everyone
  add column if not exists email_senders          text[]  not null default '{}';    -- e.g. {hr@editsimple.in}

create table if not exists public.celebration_log (
  employee_id uuid not null references public.employees (id) on delete cascade,
  kind        text not null check (kind in ('birthday', 'anniversary')),
  year        int  not null,
  sent_at     timestamptz not null default now(),
  primary key (employee_id, kind, year)
);
alter table public.celebration_log enable row level security;   -- server (service role) only

create table if not exists public.announcements (
  id            uuid primary key default gen_random_uuid(),
  sent_by       uuid references public.profiles (id) on delete set null,
  from_address  text not null,
  reply_to      text not null default '',
  subject       text not null,
  body          text not null,
  audience      jsonb not null default '{}',
  recipients    int  not null default 0,
  delivered     int  not null default 0,
  failed        int  not null default 0,
  created_at    timestamptz not null default now()
);
alter table public.announcements enable row level security;
drop policy if exists announcements_superadmin_read on public.announcements;
create policy announcements_superadmin_read on public.announcements for select to authenticated
  using (public.is_superadmin());
revoke insert, update, delete on public.announcements from anon, authenticated;
create index if not exists announcements_created_idx on public.announcements (created_at desc);

-- This year's date for a month/day (29 Feb → 28 Feb in non-leap years).
create or replace function public._celebration_date(p_src date, p_year int)
returns date language sql immutable as $$
  select case
    when extract(month from p_src) = 2 and extract(day from p_src) = 29
         and not (p_year % 4 = 0 and (p_year % 100 <> 0 or p_year % 400 = 0))
      then make_date(p_year, 2, 28)
    else make_date(p_year, extract(month from p_src)::int, extract(day from p_src)::int)
  end
$$;

-- Upcoming birthdays and work anniversaries for every active employee.
-- Visible to any signed-in user (company-wide), but returns no birth year.
create or replace function public.upcoming_celebrations(p_days int default 14)
returns table (employee_id uuid, full_name text, department text, kind text, on_date date, years int)
language sql stable security definer set search_path = public as $$
  with t as (select public.today_local() as d),
  base as (
    select e.id, e.full_name, e.department, 'birthday'::text as kind, e.date_of_birth as src
      from public.employees e where e.status = 'active' and e.date_of_birth is not null
    union all
    select e.id, e.full_name, e.department, 'anniversary', e.joining_date
      from public.employees e where e.status = 'active'
  ),
  dated as (
    select b.*, y.yr, public._celebration_date(b.src, y.yr) as on_date
      from base b, t,
           lateral (values (extract(year from t.d)::int), (extract(year from t.d)::int + 1)) y(yr)
  )
  select x.id, x.full_name, x.department, x.kind, x.on_date,
         case when x.kind = 'anniversary' then x.yr - extract(year from x.src)::int else null end
    from dated x, t
   where x.on_date between t.d and t.d + greatest(0, least(coalesce(p_days, 14), 60))
     and (x.kind = 'birthday' or x.yr - extract(year from x.src)::int >= 1)
     and auth.uid() is not null
   order by x.on_date, x.kind, x.full_name
$$;
revoke execute on function public.upcoming_celebrations(int) from public, anon;
grant  execute on function public.upcoming_celebrations(int) to authenticated;

-- Superadmin settings for celebrations + announcement senders.
create or replace function public.set_email_settings(p_person boolean, p_team boolean, p_senders text[])
returns void language plpgsql security definer set search_path = public as $$
declare s text;
begin
  if not public.is_superadmin() then raise exception 'Only a Superadmin can change this' using errcode = '42501'; end if;
  foreach s in array coalesce(p_senders, '{}') loop
    if s !~* '^[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}$' then
      raise exception '"%" is not a valid email address', s using errcode = '22023';
    end if;
  end loop;
  update public.app_settings
     set celebrate_email_person = coalesce(p_person, true),
         celebrate_email_team   = coalesce(p_team, false),
         email_senders          = (select coalesce(array_agg(distinct lower(trim(x))), '{}') from unnest(p_senders) x where trim(x) <> ''),
         updated_at = now()
   where id = 1;
end $$;
revoke execute on function public.set_email_settings(boolean, boolean, text[]) from public, anon;
grant  execute on function public.set_email_settings(boolean, boolean, text[]) to authenticated;
