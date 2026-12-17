-- Borders around players' photos (run before the app update ships).
-- See docs/superpowers/specs/2026-12-17-border-collection-design.md.

-- border: the border a player chose, one of the five unlocked by playing.
-- winner_cycle: the cycle a player wears the Winner border in (the cycle
-- after the one they won). The app shows Winner only while winner_cycle is
-- the current cycle, so it simply stops showing; nothing needs clearing.
alter table public.profiles
  add column if not exists border text,
  add column if not exists winner_cycle integer;

-- Only the borders the app knows how to draw (lib/borders.ts). Winner is
-- never stored here: it comes from winner_cycle.
alter table public.profiles drop constraint if exists profiles_border_check;
alter table public.profiles
  add constraint profiles_border_check
  check (border is null or border in ('halo', 'laurel', 'spectrum', 'gold', 'diamond'));

-- SELECT on profiles is granted column by column (see
-- 20260729120000_document_manual_security_changes.sql), so friends can only
-- see these two new columns once they are added to that list. Which rows a
-- player can read is unchanged: the "Read own and connected profiles"
-- policy still applies. Writing them needs no new grant: players can
-- already update their own row (table-level UPDATE plus the "Users can
-- update their own profile" policy), like app_version.
grant select (border, winner_cycle) on public.profiles to authenticated;
