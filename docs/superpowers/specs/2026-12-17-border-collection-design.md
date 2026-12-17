# Border collection: design

Date: 2026-12-17. Follows the cycle winner crown work
(`2026-12-17-cycle-winner-crown-design.md`) on branch liquid-glass, and
replaces its "winner picks one of several borders" part.

## Intent

Today only a cycle's winner gets anything to wear. Hadrien wants every
player to have a reason to care about borders: borders you see on your own
profile, some locked, unlocked by playing well over time. Winning a cycle
stays the top prize, with one border of its own.

## Goals

- One winner border, called **Winner** (today's Starlight: gold ring,
  stars, inscription). A cycle's winner wears it automatically for the next
  cycle. Nobody chooses it and nobody else can wear it.
- Five **achievement borders**, unlocked for good by playing:
  Halo, Laurel, Spectrum (today's designs, without the inscription), and
  two new medal borders, Gold and Diamond.
- A profile photo screen in Settings: your photo large, wearing your
  border, and every border below it. Unlocked ones you can wear; locked
  ones are dimmed with a lock and how to unlock them, with your progress.
- Friends see the border you wear wherever your avatar appears.

## Non-goals

- A shop, or spending points (Hadrien chose achievements, 2026-12-17).
- Unlocks checked by the server. A player who knows how could set their own
  border; among friends this is low stakes.
- Achievements that need other players' data.

## Anti-goals

- Pop-ups, banners or nudges about achievements. No hand-holding: an unlock
  shows as "New" on its tile the next time you open your borders.
- Anything needing a store build: this ships over the air on 1.4.0.

## Approaches

1. **Shop: spend points on borders.** Rejected: buying would lower your
   rank, or need a second currency.
2. **Achievements worked out on the phone (chosen).** Unlocks come from your
   own play history, which the app already keeps in the cloud. Only the
   border you wear goes to the server.
3. **Achievements checked by the server.** Cheat-proof but needs database
   functions. Deferred.

## The borders and how to unlock them

| Border | How you get it | Look |
| --- | --- | --- |
| Winner | Win a cycle; worn the whole next cycle, then it ends | Starlight as built, inscription on large avatars |
| Halo | A 7-day streak (best streak ever) | As built, no inscription |
| Laurel | A 30-day streak | As built, no inscription |
| Spectrum | 100 days played | As built, no inscription; shows the day colors of the cycle just finished |
| Gold | A Gold medal (or better) in any cycle | New: a broad ring in the Gold medal's metal with a milled coin edge |
| Diamond | A Diamond medal | New: a fine icy ring in the Diamond medal's color set with eight cut stones that sparkle |

All borders keep the slow circling light and the sharp drawing already
built.

What you wear: the Winner border while it is yours (the cycle after your
win); otherwise the achievement border you chose; otherwise none.

## The winner moment

With nothing to choose, the cycle results moment ends on one button,
Continue, and its last line becomes "You wear the Winner border all of
Cycle N+1." The border picker no longer opens from it.

## The profile photo screen (Settings)

- Tapping your photo in Settings opens Apple's page sheet: your photo at
  about 160 pt wearing your border, the existing photo actions (take photo,
  choose from library, remove), and a "Borders" grid.
- Tiles reuse the picker's tile. Winner shows first: "Yours all of Cycle N"
  for the current winner, otherwise locked with "Win a cycle". Then the five
  achievement borders, plus None.
- Tap an unlocked border to wear it (saved straight away). Locked tiles show
  the rule and progress, for example "30-day streak · 12/30".

## Data

- Unlock rules in `lib/achievements.ts`: plain functions over your play
  history (one row per day: date and average score), with tests. Best
  streak, days played, and best medal per cycle come from that history.
- The profile columns. The migration
  `20261217120000_crown_borders.sql` had not been run, so it is
  rewritten (now `20261217120000_profile_borders.sql`) rather than added
  to:
  - `border`: the achievement border you chose (one of the five names, or
    empty).
  - `winner_cycle`: the cycle you wear the Winner border in. Set by your
    own app when the cycle results moment shows you won.
  - The same column-level select grant so friends can read both.
  The SQL is shown in chat before it is run.

## Decided by Hadrien

- Achievements, not a shop.
- Only one winner border, Starlight, renamed Winner.
- Halo, Laurel and Spectrum become the first achievement borders.
- Gold and Diamond medal borders are added.
- Locked borders visible to everyone, with how to unlock them.

## My calls (to check)

- Which achievement unlocks which border (table above). The 20,000-point
  Collector achievement is dropped, leaving one achievement per border.
- "New" on the tile as the only unlock signal.
- Spectrum shows the colors of the cycle just finished, so it changes
  every cycle. (Not the current cycle: its coming days' colors are still
  secret.)
- Gold and Diamond were drawn straight in the app as first versions, to
  review in Gamut Dev (Settings, "Wear border"), instead of a separate
  mockup page.
- The winner moment ends on Continue, with no picker.

## Order

1. Borders and data: rename, drop the inscription from Halo, Laurel and
   Spectrum, achievements with tests, the rewritten migration.
2. The profile photo screen and the winner moment change.
3. Gold and Diamond borders: first versions in the app, refined after
   Hadrien reviews them in Gamut Dev.

## Left to the builder

- Tile, lock and "New" styling, matching the existing picker tile.
- Refining the Gold and Diamond drawings after review.
