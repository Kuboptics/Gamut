-- New version push, part 1 of 2 (run before the app update ships).
-- See docs/superpowers/specs/2026-12-13-update-notice-design.md.

-- Which Gamut version each player runs, written by the app once per
-- launch (lib/pushTokens.ts saveAppVersion). Players can already update
-- their own row (table-level UPDATE plus the "Users can update their own
-- profile" policy), so no new grant is needed. SELECT on profiles is
-- granted column by column and this column is not in that list, so other
-- players can't read it; only the Edge Function (service_role) does.
alter table public.profiles add column if not exists app_version text;

-- One row per version already announced by supabase/functions/
-- notify-app-update, so each version is pushed once. RLS on with no
-- policies, plus revoked grants: only service_role can touch it.
create table if not exists public.app_update_notices (
  version text primary key,
  sent_at timestamptz not null default now(),
  recipients integer
);
alter table public.app_update_notices enable row level security;
revoke all on public.app_update_notices from anon, authenticated;
