-- Cycle winner's border (run before the app update ships).
-- See docs/superpowers/specs/2026-12-17-cycle-winner-crown-design.md.

-- Which victory border a cycle winner wears (crown_border) and the cycle
-- they wear it in (crown_border_cycle, the cycle after the one they won).
-- The app shows a border only while crown_border_cycle is the current
-- cycle, so old borders simply stop showing; nothing needs clearing.
alter table public.profiles
  add column if not exists crown_border text,
  add column if not exists crown_border_cycle integer;

-- Only the six borders the app knows how to draw (lib/winnerBorders.ts).
alter table public.profiles drop constraint if exists profiles_crown_border_check;
alter table public.profiles
  add constraint profiles_crown_border_check
  check (crown_border is null or crown_border in ('gilded', 'halo', 'laurel', 'starlight', 'spectrum', 'prism'));

-- SELECT on profiles is granted column by column (see
-- 20260729120000_document_manual_security_changes.sql), so friends can only
-- see these two new columns once they are added to that list. Which rows a
-- player can read is unchanged: the "Read own and connected profiles"
-- policy still applies. Writing them needs no new grant: players can
-- already update their own row (table-level UPDATE plus the "Users can
-- update their own profile" policy), like app_version.
grant select (crown_border, crown_border_cycle) on public.profiles to authenticated;
