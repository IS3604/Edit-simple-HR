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
