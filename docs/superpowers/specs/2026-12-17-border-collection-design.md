# Border collection: design

Date: 2026-12-17. Follows the cycle winner crown work
(`2026-12-17-cycle-winner-crown-design.md`) on branch liquid-glass.

## Intent

Today only a cycle's winner gets anything to wear. Hadrien wants every
player to have a reason to care about borders: borders you see on your own
profile, some locked, unlocked by playing well over time. Winning a cycle
must stay the top prize.

## Goals

- A profile photo screen in Settings where you see your photo large,
  wearing your border, and choose your border.
- Every border is shown there, locked or not. Locked ones say how to unlock
  them, with your progress.
- Two families of border:
  - **Winner borders** (Starlight, Halo, Laurel, Spectrum): gold, with the
    inscription, earned by winning a cycle, worn for the next cycle only.
  - **Collection borders**: new, silver and white metal, no inscription,
    unlocked for good by achievements.
- Friends see the border you wear, wherever your avatar appears.

## Non-goals

- A shop, or spending points. Points stay the leaderboard score only.
  (Hadrien chose achievements over a shop on 2026-12-17.)
- Unlocks checked by the server. A player who knows how could set their own
  border; among friends this is low stakes. Can be added later.
- Achievements that need other players' data (for example "win 3 cycles").

## Anti-goals

- Gold anywhere outside the winner borders: gold must keep meaning "won".
- Pop-ups, banners or nudges about achievements. No hand-holding: an unlock
  shows as "New" on its tile the next time you open your borders, nothing
  more.
- Anything that leaves Expo Go compatibility or needs a store build: both
  phases ship over the air on 1.4.0.

## Approaches

1. **Shop: spend points on borders.** Rejected: buying would lower your
   rank, or need a second currency to balance.
2. **Achievements worked out on the phone (chosen).** Your unlocks come from
   your own play history, which the app already keeps in the cloud. Only the
   border you wear goes to the server. Simple, no new server logic.
3. **Achievements checked by the server.** Cheat-proof, but needs database
   functions and more SQL for a game among friends. Deferred.

## Phase 1: the profile photo screen (ships with the crown update)

- In Settings, tapping your photo opens Apple's page sheet (like the border
  picker): your photo at about 160 pt wearing your current border, the
  existing photo actions (take photo, choose from library, remove), and a
  "Borders" grid below.
- The grid reuses the picker's tiles. In phase 1 it holds the four winner
  borders.
  - The cycle's winner can tap one and Select it (saved as today).
  - Everyone else sees them dimmed with a small lock and "Win a cycle to
    wear".
- No new SQL in this phase.

## Phase 2: collection borders and achievements (its own update)

Six collection borders, one per achievement. Their look is designed with a
mockup first (silver or white metal, the same slow circling light as the
winner borders, no inscription), then built.

The achievements, all worked out from your play history (one row per day
played, with its average score):

| Achievement | Rule |
| --- | --- |
| Week streak | Best streak ever of 7 days or more |
| Month streak | Best streak ever of 30 days or more |
| Gold | Earned at least one Gold medal (or better) in a cycle |
| Diamond | Earned at least one Diamond medal |
| Hundred days | 100 days played in all |
| Collector | 20,000 points in all time (about 165 days of play) |

- Locked tiles show the rule and your progress, for example "30-day streak ·
  12/30".
- Unlock rules live in `lib/achievements.ts` as plain functions with tests.
- Wearing: a new profile column, `collection_border`, holds your chosen
  collection border for good. What others see: your winner border while it
  is active (its cycle), otherwise your collection border, otherwise none.
- SQL (shown in chat before it is run): add `collection_border`, a check
  that it is one of the six names, and the same column-level select grant
  friends need for `crown_border`.

## Decided by Hadrien

- Achievements, not a shop.
- Locked borders visible to everyone, with how to unlock them.
- The winner chooses their border on this screen; others see winner borders
  locked.

## My calls (to check)

- The six achievements and their numbers above.
- "New" on the tile as the only unlock signal.
- A winner border, while active, shows instead of the collection border.
- Collection borders in silver and white, never gold.

## Left to the builder

- The tile and lock styling, matching the picker's existing tile.
- The collection border drawings, after the mockup is approved.
