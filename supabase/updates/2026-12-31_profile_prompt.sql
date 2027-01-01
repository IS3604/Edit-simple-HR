-- Run once in Supabase → SQL Editor (existing project). Safe to run again.
-- 0022: profile-completion reminder settings.

-- =====================================================================
-- EditSimple HR — 0022 Profile-completion reminder (31 Dec 2026)
--
-- A popup asks people to fill in missing personal details (date of birth,
-- phone, emergency contact) each time they open the portal, until done.
-- The Superadmin decides whether it runs, who sees it and which details count.
-- =====================================================================

alter table public.app_settings
  add column if not exists profile_prompt jsonb not null
    default '{"enabled": true, "roles": ["employee", "admin"], "fields": ["date_of_birth", "phone", "emergency"]}'::jsonb;

do $$ begin
  alter table public.app_settings add constraint app_settings_profile_prompt_shape check (
    jsonb_typeof(profile_prompt -> 'enabled') = 'boolean'
    and jsonb_typeof(profile_prompt -> 'roles') = 'array'
    and jsonb_typeof(profile_prompt -> 'fields') = 'array'
    and (profile_prompt -> 'roles') <@ '["employee", "admin", "superadmin"]'::jsonb
    and (profile_prompt -> 'fields') <@ '["date_of_birth", "phone", "emergency"]'::jsonb
  );
exception when duplicate_object then null; end $$;
