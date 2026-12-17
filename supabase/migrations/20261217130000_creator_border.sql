-- The Creator border: worn only by the two people who made Gamut.
-- Players write their own profiles.border, so the app hiding it is not
-- enough: the database itself refuses 'creator' for anyone else.

-- 1. Allow the new border name.
alter table public.profiles drop constraint if exists profiles_border_check;
alter table public.profiles
  add constraint profiles_border_check
  check (border is null or border in ('halo', 'laurel', 'spectrum', 'gold', 'diamond', 'creator'));

-- 2. Only the creators may wear it: Hadrien and Faith. The same two ids
-- are in the app (lib/borders.ts, CREATOR_IDS) so it unlocks for them.
create or replace function public.only_creators_wear_creator()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.border = 'creator'
     and new.id not in (
       '3415dcd5-d3ff-4310-9fe1-d66ec697963c'::uuid, -- Hadrien
       'e1b6c177-6fb9-4966-b104-e5fbef6be7a3'::uuid  -- Faith
     ) then
    raise exception 'The Creator border is reserved for the creators of Gamut';
  end if;
  return new;
end;
$$;

drop trigger if exists only_creators_wear_creator on public.profiles;
create trigger only_creators_wear_creator
  before insert or update of border on public.profiles
  for each row execute function public.only_creators_wear_creator();
