-- Run once in Supabase → SQL Editor (existing project). Safe to run again.
-- 0021: scheduled emails, CC, attachments, open tracking, saved templates.

-- =====================================================================
-- EditSimple HR — 0021 Email suite (28 Dec 2026)
--
--   1. announcements: scheduled sends, CC, attachments, status.
--   2. announcement_recipients: one row per copy sent, with an open-tracking
--      token. record_email_open() is called by the tracking pixel (server only).
--   3. email_templates: the Superadmin's own reusable emails.
--   4. Storage bucket "email-attachments" (private, Superadmin only).
-- =====================================================================

alter table public.announcements
  add column if not exists status        text not null default 'sent',
  add column if not exists scheduled_for timestamptz,
  add column if not exists cc            text[] not null default '{}',
  add column if not exists attachments   jsonb not null default '[]',
  add column if not exists cancelled_at  timestamptz;

do $$ begin
  alter table public.announcements add constraint announcements_status_chk
    check (status in ('sent', 'scheduled', 'cancelled', 'failed'));
exception when duplicate_object then null; end $$;
do $$ begin
  alter table public.announcements add constraint announcements_cc_max check (cardinality(cc) <= 20);
exception when duplicate_object then null; end $$;

create table if not exists public.announcement_recipients (
  id               uuid primary key default gen_random_uuid(),
  announcement_id  uuid not null references public.announcements (id) on delete cascade,
  employee_id      uuid references public.employees (id) on delete set null,
  name             text not null default '',
  email            text not null,
  kind             text not null default 'to' check (kind in ('to', 'cc')),
  token            uuid not null unique default gen_random_uuid(),
  provider_id      text,
  delivered        boolean not null default false,
  opened_at        timestamptz,
  last_opened_at   timestamptz,
  open_count       int not null default 0
);
create index if not exists announcement_recipients_ann_idx on public.announcement_recipients (announcement_id);
alter table public.announcement_recipients enable row level security;
drop policy if exists announcement_recipients_superadmin_read on public.announcement_recipients;
create policy announcement_recipients_superadmin_read on public.announcement_recipients for select to authenticated
  using (public.is_superadmin());
revoke insert, update, delete on public.announcement_recipients from anon, authenticated;

-- Tracking pixel: first open time, last open time, count. Unknown tokens are ignored.
create or replace function public.record_email_open(p_token uuid)
returns void language sql security definer set search_path = public as $$
  update public.announcement_recipients
     set opened_at = coalesce(opened_at, now()), last_opened_at = now(), open_count = open_count + 1
   where token = p_token;
$$;
revoke all on function public.record_email_open(uuid) from public, anon, authenticated;
do $$ begin
  if exists (select 1 from pg_roles where rolname = 'service_role') then
    grant execute on function public.record_email_open(uuid) to service_role;
  end if;
end $$;

create table if not exists public.email_templates (
  id          uuid primary key default gen_random_uuid(),
  name        text not null check (char_length(name) between 1 and 60),
  subject     text not null check (char_length(subject) between 1 and 150),
  body        text not null check (char_length(body) between 1 and 20000),
  created_by  uuid references public.profiles (id) on delete set null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);
alter table public.email_templates enable row level security;
drop policy if exists email_templates_superadmin on public.email_templates;
create policy email_templates_superadmin on public.email_templates for all to authenticated
  using (public.is_superadmin()) with check (public.is_superadmin());
grant select, insert, update, delete on public.email_templates to authenticated;

-- Attachments bucket (skipped where Supabase Storage isn't installed, e.g. plain Postgres tests).
do $$ begin
  if to_regclass('storage.buckets') is not null then
    insert into storage.buckets (id, name, public, file_size_limit)
    values ('email-attachments', 'email-attachments', false, 10485760)
    on conflict (id) do update set public = false, file_size_limit = 10485760;

    execute 'drop policy if exists email_attachments_superadmin on storage.objects';
    execute $p$create policy email_attachments_superadmin on storage.objects for all to authenticated
      using (bucket_id = 'email-attachments' and public.is_superadmin())
      with check (bucket_id = 'email-attachments' and public.is_superadmin())$p$;
  end if;
end $$;
