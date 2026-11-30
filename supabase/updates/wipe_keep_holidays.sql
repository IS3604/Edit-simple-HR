-- EditSimple HR — wipe ALL data except holidays (and settings).
-- Keeps Superadmin logins so you can still sign in. Irreversible: take a backup first.
-- Paste into Supabase → SQL Editor → Run.
begin;
delete from public.assistant_messages;
delete from public.assistant_chats;
delete from public.assistant_cache;
delete from public.push_subscriptions;
delete from public.leave_transactions;
delete from public.leave_requests;
delete from public.special_grants;
delete from public.leave_balances;
delete from public.leave_allocations;
-- Superadmins keep their login but lose their employee record (re-add it from Employees if needed).
delete from public.employees;
delete from auth.users u
 where not exists (select 1 from public.profiles p where p.id = u.id and p.role = 'superadmin');
delete from public.profiles where role <> 'superadmin';   -- normally already gone via cascade
commit;

-- Check: everything 0 except holidays and superadmin profiles.
select 'employees' t, count(*) from public.employees
union all select 'leave_requests', count(*) from public.leave_requests
union all select 'leave_transactions', count(*) from public.leave_transactions
union all select 'special_grants', count(*) from public.special_grants
union all select 'assistant_chats', count(*) from public.assistant_chats
union all select 'superadmin logins', count(*) from public.profiles
union all select 'holidays (kept)', count(*) from public.holidays;
