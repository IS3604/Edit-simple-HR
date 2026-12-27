-- Run once in Supabase → SQL Editor (existing project). Safe to run again.
-- 0020: phone, emergency contact; employees can update their own details.

-- =====================================================================
-- EditSimple HR — 0020 Personal details (27 Dec 2026)
--
-- Employees can keep their own phone, date of birth and emergency contact
-- up to date from My account. They change only these fields, only on their
-- own record, through update_my_details(); everything else stays HR-only.
-- =====================================================================

alter table public.employees
  add column if not exists phone                   text not null default '',
  add column if not exists emergency_name          text not null default '',
  add column if not exists emergency_relation      text not null default '',
  add column if not exists emergency_phone         text not null default '';

do $$ begin
  alter table public.employees add constraint employees_phone_fmt
    check (phone = '' or phone ~ '^\+?[0-9 ()-]{7,20}$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.employees add constraint employees_emergency_phone_fmt
    check (emergency_phone = '' or emergency_phone ~ '^\+?[0-9 ()-]{7,20}$');
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.employees add constraint employees_emergency_len
    check (char_length(emergency_name) <= 80 and char_length(emergency_relation) <= 40);
exception when duplicate_object then null; end $$;

create or replace function public.update_my_details(
  p_phone text, p_date_of_birth date, p_emergency_name text, p_emergency_relation text, p_emergency_phone text
) returns void
language plpgsql security definer set search_path = public as $$
declare
  v_emp uuid := public.my_employee_id();
  v_phone text := trim(coalesce(p_phone, ''));
  v_ephone text := trim(coalesce(p_emergency_phone, ''));
  v_ename text := trim(coalesce(p_emergency_name, ''));
  v_erel text := trim(coalesce(p_emergency_relation, ''));
begin
  if v_emp is null then
    raise exception 'Your login isn''t linked to an employee record. Ask a Superadmin.' using errcode = '42501';
  end if;
  if v_phone <> '' and v_phone !~ '^\+?[0-9 ()-]{7,20}$' then
    raise exception 'Enter a valid phone number (digits, spaces, + ( ) - only).' using errcode = '22023';
  end if;
  if v_ephone <> '' and v_ephone !~ '^\+?[0-9 ()-]{7,20}$' then
    raise exception 'Enter a valid emergency contact number.' using errcode = '22023';
  end if;
  if p_date_of_birth is not null and (p_date_of_birth < date '1940-01-01' or p_date_of_birth > date '2015-12-31') then
    raise exception 'Enter a valid date of birth.' using errcode = '22023';
  end if;
  if (v_ename = '') <> (v_ephone = '') then
    raise exception 'Give both a name and a phone number for your emergency contact (or leave both empty).' using errcode = '22023';
  end if;
  if char_length(v_ename) > 80 or char_length(v_erel) > 40 then
    raise exception 'Emergency contact name or relation is too long.' using errcode = '22023';
  end if;

  update public.employees
     set phone = v_phone, date_of_birth = p_date_of_birth,
         emergency_name = v_ename, emergency_relation = v_erel, emergency_phone = v_ephone
   where id = v_emp and status = 'active';
  if not found then
    raise exception 'Your employee record is inactive.' using errcode = '42501';
  end if;
end $$;
revoke execute on function public.update_my_details(text, date, text, text, text) from public, anon;
grant  execute on function public.update_my_details(text, date, text, text, text) to authenticated;
