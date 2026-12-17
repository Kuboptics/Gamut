# Cycle winner: winner moment and victory borders: design

Date: 2026-12-17. Ships as an OTA to 1.4.0 (runtime 58b46a) after a
Supabase migration. Mockup: docs/mockups/crown-winner.html (sections 1-3;
section 2 is the final border set minus Daylight).

## Why
Winning a cycle is barely felt today: a small gold crown icon replaces
the winner's rank number on the Friends leaderboard, and nothing else
happens. Hadrien wants the winner to feel satisfied that they scored well
and won the cycle, and wants friends to notice. The reward is a short
winner moment and a victory border around the winner's avatar for the
whole next cycle.

## How the crown works today (unchanged)
- `crownedUserIds(userIds, rowsByUserId, today)` in lib/leaderboardRanking.ts:
  the player(s) with the most cycle points in the cycle before today's, on
  the viewer's own board (the viewer plus their accepted friends). Ties
  share it; nobody gets it when the best total is 0 or no cycle has ended.
  Computed from round_results every time; nothing stored.
- Cycles are 10 days from 2026-11-26 (lib/cycle.ts; never change
  CYCLE_ANCHOR). Cycle 5 is 2026-12-16 to 2026-12-25.
- Shown only in app/(tabs)/friends.tsx: `MaterialCommunityIcons` "crown",
  `colors.medalGold`, in place of the rank number.

## Approaches
- **A. The border belongs to the winner (chosen by Hadrien).** If you top
  your own board you get the winner moment and choose a border; it is
  saved on your profile and everyone who can see your profile sees it
  around your avatar for that cycle. Simple, shows everywhere. Trade-off:
  with partly overlapping friend circles a friend may see your border
  while their own board crowns someone else (rare with ~13 players).
- B. Show the border only where the viewer's own board also crowns you.
  Always consistent with the crown icon, but every avatar screen would
  have to compute the crown. Rejected.
- Local-only choice. Friends would never see it. Rejected.

## The winner moment (Hadrien; details are my calls)
- **When:** the first time a crowned player opens the app in a new cycle,
  once per cycle, over the Today tab, after any launch update has applied.
  "Seen for cycle N" is remembered on the phone (AsyncStorage), so it does
  not replay; on a second phone it can play once more, which is fine.
- **Who:** every crowned player, ties included.
- **What (about 1.6 s, mockup section 1):** Today dims; a gold crown draws
  its outline, then fills with gold; "WINNER · CYCLE {N}" in the mono label
  style in gold; their cycle-N points count up in the big thin score style
  ("1,240 pts"); "Good luck in Cycle {N+1}."; a success haptic; then a
  **Choose your border** button and a quiet **Later**. Reduce Motion shows
  the final frame at once, no count-up.
- **Default:** when the moment first shows, a border is saved for cycle
  N+1 straight away, so a winner who taps Later still wears one: Gilded
  for a first win, or the border they wore last time for a returning
  winner (my call: a repeat winner keeps their pick).
- **Choosing later:** while crowned, the player can change the border from
  their own profile area in Settings (a "Winner's border" row with their
  current border), until the cycle ends.

## The border picker (mockup section 2)
- Title "Your winner's border", subtitle "Around your photo for all of
  Cycle {N+1}", five options with their own avatar previewed in each, the
  current one marked, and a **Wear it** button that saves and closes.
- **The five borders:**
  - **Gilded (default):** solid medal-gold ring with a lit edge; every few
    seconds a glint of light runs once around it.
  - **Halo:** thin light-gold ring with a gold glow that slowly breathes in
    and out (about 3 s per breath).
  - **Spectrum:** a ring of the ten day colors of the cycle they won
    (`getDailyTargetForKey` for each day of cycle N), slowly turning (about
    14 s per turn) with a soft glow of the same colors.
  - **Laurel:** fine gold laurel branches curving up both sides of the
    avatar from beneath it, plus a faint gold hairline ring. Still.
  - **Prism:** a white ring with red and blue fringes at its edges, like
    chromatic aberration in a lens. Still.
- Reduce Motion: the moving borders stay still (Gilded without glint, Halo
  at mid glow, Spectrum not turning).
- The day color ring on your own avatar ("You") stays as it is; a winner's
  border replaces it on their own avatar while they wear one.

## Where borders and the crown show
- Everywhere the shared `Avatar` component draws a player who wears a
  border this cycle: Friends leaderboard, a friend's profile, the photo
  viewer, Manage friends, Settings, the profile photo preview.
- A small gold crown sits on top of the avatar with the border (mockup
  section 3). On the Friends leaderboard the crown moves from the rank
  column onto the avatar and the rank number shows again.
- **Crown on the leaderboard (my call):** a player gets the crown on their
  avatar if they wear a border this cycle OR the viewer's own board crowns
  them (`hasCrown`, as today). So nobody loses the crown they have today
  (for example a winner who hasn't opened the app yet this cycle, and so
  has no border saved: crown, no border), and a border always comes with
  its crown. In the rare partly-overlapping-friends case two players can
  both show a crown on one board; that is accepted.
- A border shows only while `crown_border_cycle` equals the current cycle
  number, so it disappears by itself when the cycle ends.

## Data (Supabase)
- New columns on `public.profiles`: `crown_border text null` (one of
  `gilded`, `halo`, `spectrum`, `laurel`, `prism`, enforced by a check
  constraint) and `crown_border_cycle integer null`.
- Profiles has column-level SELECT grants
  (supabase/migrations/20260729120000_document_manual_security_changes.sql):
  the migration must `grant select (crown_border, crown_border_cycle)` to
  authenticated, or every read of them fails. The existing row policies
  (read own and connected profiles; players update their own row, as
  app_version and avatar_updated_at already do) cover the rest.
- Read alongside avatar data: lib/avatars.ts already fetches profile rows
  for a list of user ids (`fetchAvatarUrls`, `useAvatarUrls`) and notifies
  screens when your own avatar changes (`notifyAvatarsChanged`); borders
  follow the same path, so a border you pick shows everywhere at once.
- Migration first, then the OTA (CLAUDE.md lesson: database before code).
  Old app versions never read the new columns.

## Dev preview (Hadrien)
So the whole feature can be reviewed in Gamut Dev before a real cycle
ends, Settings gets a "Winner preview" tool next to the existing
`DevResetToday`, shown only when the app runs from the dev server
(`isServedFromDevServer` in lib/devServer.ts), so players never see it:
- **Play winner moment:** plays the moment as if you won the previous
  cycle, with your real points for it (or a sample total if you had
  none), every time it is tapped, ignoring the "seen" flag.
- **Pretend I'm the winner:** a switch that makes your own app treat you
  as crowned and wearing the border picked in the preview, so the crown
  and border show on your avatar on the Friends leaderboard, your
  profile and every other avatar screen.
- Everything in the preview stays on this phone: the picker opened from
  the preview does not write to Supabase, so friends never see a border
  that wasn't won. Turning the switch off removes it.

## Constraints
- OTA only: no new packages, no app.json, eas.json, metro config or
  package.json changes. Draw with React Native views, built-in gradients
  (`experimental_backgroundImage`, linear and radial only), react-native-svg
  for shapes and rings that need angles (Spectrum, Laurel, the crown), and
  Reanimated for motion.
- Gold is `medalGold` (#B3944F) with a lighter highlight; no new
  decorative colors beyond Spectrum's day colors and Prism's fringes.
- Comment non-obvious code for beginners.
- Performance: borders animate only while on screen; at most a few
  winners per board. Measure the Friends tab's first open in production
  mode (CLAUDE.md) before and after.

## Non-goals
- No announcement to friends that someone won (no push, no banner).
- No server-side check that a stored border was earned (a player would
  have to tamper with the API; friends-only app, low stakes).
- No history of past wins (the Past medals shelf already covers history).
- No change to how the crown is decided.

## Left to the builder
- Exact animation timings, easing and sizes, tuned in Gamut Dev.
- How the moment is triggered technically (a hook on Today that loads the
  board), as long as it waits for the launch update and shows once.

## Check
- On a board where you won the previous cycle (seeded data or a dev
  override): the moment plays once, Later saves Gilded, the picker saves
  each border, borders show on every avatar screen for you and for a
  friend's phone, and disappear the next cycle.
- Reduce Motion: no movement anywhere. Friends tab opens as fast as before.

## Changes from Hadrien's first review in Gamut Dev (2026-12-17)

- Six borders, so the picker is a balanced 3 by 2 grid. New: **Starlight**,
  a fine gold ring with small four-point stars around it that twinkle in
  turn (all lit and still with Reduce Motion). Picker order: Gilded, Halo,
  Laurel, Starlight, Spectrum, Prism. `crown_border` allows `starlight`.
- The crown's gold is brighter and metallic (`CROWN_GOLD` in
  components/WinnerBorder.tsx: #FFF3C4, #F4D47C, #DDB04A, #A8781E) instead
  of medalGold, which read as brown. Medals keep medalGold.
- The picker's button says **Select** instead of Wear it.
- The moment is slower (about 3.3 s to the buttons) and more rewarding:
  when the crown turns gold, gold confetti bursts up from it, a ring of
  light spreads out, the glow flares and the success haptic plays, then a
  band of light sweeps across the crown. No confetti with Reduce Motion.
- "Choose your border" turns the moment's own window into the picker
  (cross-fade), with no flash back to the app between them.

## Changes from the second review (2026-12-17)

- The closing line is now "Show off your new border in Cycle {N+1}."
  (was "Good luck in Cycle {N+1}.").
- Bigger crown in the moment (168 pt wide) and bigger previews in the
  picker (84 pt).
- "Choose your border" and "Select" are real Apple glass: the glass forms
  in when the buttons appear instead of fading (a fade switches it off).
- Lighter confetti (24 plain pieces) and a count-up that redraws only its
  own line, so the burst stays smooth.
- Every border now moves, with Starlight as the bar: Gilded's reflections
  travel round the ring with a glint every 3 s and a faint gold light;
  Halo has a point of light and trail circling it; Spectrum has a white
  streak running against its turn and a breathing glow; Laurel has a wave
  of light climbing the leaves; Prism's red and blue fringes circle the
  ring with a glint. All still with Reduce Motion.
- A friend's profile leaves room above a bordered photo equal to the
  border's reach, so Halo's glow is not cut.

## Cycle results: medal and crown in one moment (2026-12-17, third review)

Hadrien: every cycle gives a player a medal, so the medal and the crown
are built together, as one moment (his pick, option A of three: B was a
medal moment then a separate winner moment, C a medal moment with the
winner moment replacing it for winners).

### Why
A medal is earned every cycle but today it just appears on the Progress
tab. The moment that celebrates a win should celebrate the medal too,
for everyone, with the crown as the extra beat for the winner.

### Who sees it, and when
- The first time a player opens Today in a new cycle, once per cycle
  (the same "seen for cycle N" flag on the phone as before, now for the
  whole moment).
- Anyone who earned a medal in the cycle that just ended (Bronze 300,
  Silver 650, Gold 950, Diamond 1,250, from local history with
  `cyclePoints` and `badgeForPoints`, so it works signed out too), and
  anyone crowned.
- No medal and no crown: nothing (my call: nothing to celebrate, and no
  hints by design).
- Winner check needs the network. My call: if it fails or takes over a
  few seconds, nothing shows on that launch and it tries again next
  launch; signed-out players get the medal beat only.

### The sequence
Beat 1, the medal (everyone who earned one):
- The hexagon's outline draws itself in the medal's metal (about 0.8 s),
  then the medal (components/Medal.tsx, the same one as Past medals)
  fills in.
- A small burst in the medal's own metal (its shades plus a little
  white), a few glints on the medal, and a light haptic.
- "GOLD MEDAL · CYCLE 4" (in the medal's color) and the points counting
  up (the result screen's count-up look, counted on the animation thread).
- Not a winner: "Cycle 5 starts now." and one glass button, **Continue**.

Beat 2, the crown (winners only, about a second after beat 1):
- The gold crown drops onto the top of the medal and lands with the big
  gold confetti burst, the ring of light, the glow flare and the success
  haptic (what the winner moment does today).
- The label becomes "WINNER · CYCLE 4", with "Gold medal" as a small
  line under the points, then "Show off your new border in Cycle 5." and
  **Choose your border** / **Later**, the picker opening in the same
  window as now.
- A winner without a medal (under 300 points) gets beat 2 alone: the
  crown moment as it is today.

Gold confetti stays reserved for the crown, so winning still feels
bigger than a medal. Reduce Motion: the final frame at once, haptic kept.

### Dev preview
Settings > Winner preview becomes "Cycle results preview": pick a medal
(none, Bronze, Silver, Gold, Diamond) and whether you won, then play it.
"Pretend I'm the winner" stays for the borders.

### Not changing
Medal thresholds and points, the crown rule, the borders, the picker,
the database step (crown_border, crown_border_cycle).
