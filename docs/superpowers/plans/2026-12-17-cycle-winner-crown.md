# Cycle Winner Crown Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** The winner of a cycle gets a once-per-cycle winner moment and wears a chosen victory border (plus a crown) on their avatar everywhere for the next cycle, with a dev-only preview to review it all in Gamut Dev first.

**Architecture:** Pure rules in `lib/winnerBorders.ts` (tested). Drawing in `components/WinnerBorder.tsx`, used by the shared `Avatar` through two new props. Border data per player comes from two new `profiles` columns through a `useWinnerBorders(ids)` hook that mirrors `useAvatarUrls`, with a local dev preview override layered on top. The moment and picker are modals; Today triggers the moment from a light "am I crowned" check.

**Tech Stack:** Expo SDK 54, React Native 0.81, Reanimated 4, react-native-svg 15, expo-haptics, AsyncStorage, Supabase. Tests: `node --import tsx --test <file>`.

**Spec:** `docs/superpowers/specs/2026-12-17-cycle-winner-crown-design.md` (mockup `docs/mockups/crown-winner.html`)

> Updated after the Task 5 review: six borders (adds `starlight`), metallic CROWN_GOLD, `Select` instead of `Wear it`, slower moment with confetti, picker inside the moment's window. See the spec's last section. Task 6 SQL must allow `starlight`.

## Global Constraints

- OTA only: no new packages; do not edit app.json, app.config.js, eas.json, metro config or package.json. Run new test files by name.
- Border ids exactly: `gilded`, `halo`, `spectrum`, `laurel`, `prism`. Default `gilded`.
- Gold `colors.medalGold` (#B3944F) plus one lighter highlight `#D9BE7E`; no other new decorative colors.
- Copy exactly: `WINNER · CYCLE {N}`, `Good luck in Cycle {N+1}.`, `Choose your border`, `Later`, `Your winner's border`, `Around your photo for all of Cycle {N+1}`, `Wear it`, Settings row `Winner's border`.
- No em dashes or double hyphens in copy, comments or docs (CLAUDE.md).
- Any Supabase SQL is shown to Hadrien in chat and run only after his OK.
- Reduce Motion (`useReducedMotion`): nothing moves.
- Dev-only UI is gated on `isServedFromDevServer()` (lib/devServer.ts).
- Comment non-obvious code for beginners.

## Review Focus

1. Before the migration runs, reading `crown_border` fails: every screen must still show avatars normally (hook swallows the error, returns no borders). Pinned in Task 4.
2. A border saved for an older cycle must not show (`crown_border_cycle` < current cycle). Pinned in Task 1 tests.
3. A tie: two crowned players each get the moment and their own border. Phone check, Task 8 (preview cannot fake a second winner; covered by `shouldShowWinnerMoment` tests in Task 1).
4. Repeat winner keeps last border as the default. Pinned in Task 1 tests.
5. Avatar layout must not shift when a border is added (border drawn outside the avatar's box). Phone check in Task 5.

---

### Task 1: Winner rules (pure, tested)

**Files:** Create `lib/winnerBorders.ts`, Test `lib/winnerBorders.test.ts`

**Interfaces (Produces):**
- `WINNER_BORDERS = ['gilded', 'halo', 'spectrum', 'laurel', 'prism'] as const`; `type WinnerBorderId = (typeof WINNER_BORDERS)[number]`; `isWinnerBorderId(value: unknown): value is WinnerBorderId`.
- `type SavedBorder = { border: string | null; cycle: number | null }` (the two profile columns).
- `activeBorder(saved: SavedBorder, currentCycle: number): WinnerBorderId | null`: the border only when `cycle === currentCycle` and the id is valid.
- `defaultBorderFor(previous: SavedBorder): WinnerBorderId`: the previous valid border, else `'gilded'`.
- `shouldShowWinnerMoment(crowned: boolean, seenCycle: number | null, currentCycle: number): boolean`.
- `cycleColors(cycleNumber: number): string[]`: the day hexes of that cycle in order (from `cycleRangeFor` and `getDailyTargetForKey(...).hex`).

- [ ] Step 1: tests:
  - `activeBorder({border:'halo',cycle:5},5)` = `'halo'`; `({border:'halo',cycle:4},5)` = null; `({border:'bezel',cycle:5},5)` = null; `({border:null,cycle:null},5)` = null.
  - `defaultBorderFor({border:'laurel',cycle:3})` = `'laurel'`; `({border:null,cycle:null})` = `'gilded'`; `({border:'junk',cycle:3})` = `'gilded'`.
  - `shouldShowWinnerMoment(true,null,5)` true; `(true,5,5)` false; `(true,4,5)` true; `(false,null,5)` false.
  - `cycleColors(4)` deep-equals `["#33AB38","#4DCEF0","#ED32ED","#B8A237","#561EC5","#D0594F","#4ED2A9","#6AB5D6","#C073D0","#CBBA56"]`.
- [ ] Step 2: run `node --import tsx --test lib/winnerBorders.test.ts` → FAIL (module missing).
- [ ] Step 3: implement. Step 4: same command → all pass; `npx tsc --noEmit` clean.
- [ ] Step 5: commit `Crown: winner border rules`.

### Task 2: Border drawings and the crown badge

**Files:** Create `components/WinnerBorder.tsx`

**Interfaces:**
- Consumes: `WinnerBorderId`, `cycleColors` (Task 1).
- Produces: `WinnerBorder({ border, size, wonCycle }: { border: WinnerBorderId; size: number; wonCycle: number })`: absolutely positioned layer drawn around a circle of diameter `size` (extends outside it, `pointerEvents="none"`). `CrownBadge({ size }: { size: number })`: small gold crown (same 7-point outline as the mockup, `#D9BE7E` fill, thin background-colored stroke) centered on the avatar's top edge. `GoldCrown({ width, progress })` for the moment: SVG outline whose `strokeDashoffset` follows `progress` 0 to 1 then a fill fade (Reanimated animated props).
- Drawing (scale every width with `size`; values at size 84 from the mockup): Gilded = 3 pt medalGold ring + 1 pt highlight, glint = an SVG arc segment of highlight rotating once every 4 s then pausing. Halo = 1.5 pt highlight ring + radial glow view whose opacity breathes 0.5 to 1 over 3.2 s. Spectrum = 4 pt SVG ring of 10 equal arcs in `cycleColors(wonCycle)`, rotating 360° per 14 s, plus a blurred-looking duplicate (radial gradient glow) at 45%. Laurel = 1 pt highlight ring at 50% opacity + two SVG laurel branches (stem arc 100° to 250° per side, 9 leaf ellipses per side, gold gradient), still. Prism = 2 pt white ring with a red (rgba(255,70,90,.55)) ring offset (-1, -0.5) and a blue (rgba(60,170,255,.55)) ring offset (+1, +0.5), still.
- Motion uses Reanimated `withRepeat`; with Reduce Motion all values are fixed (Gilded no glint, Halo opacity 0.75, Spectrum angle 0).

- [ ] Step 1: implement; `npx tsc --noEmit` and `npx expo lint` clean.
- [ ] Step 2: commit `Crown: border drawings and crown badge`.

### Task 3: Avatar wears borders

**Files:** Modify `components/Avatar.tsx`

**Interfaces:**
- Consumes: `WinnerBorder`, `CrownBadge` (Task 2).
- Produces: `AvatarProps` gains `border?: { id: WinnerBorderId; wonCycle: number } | null` and `crowned?: boolean`. With `border`, `ringColor` is ignored and `WinnerBorder` is drawn around the circle; `crowned` (or a border) adds `CrownBadge` with size `Math.round(size * 0.28)`. The avatar's own box (width/height) is unchanged; the outer view must not clip (`overflow: 'visible'` on a wrapper, photo clipping kept on the inner circle).

- [ ] Step 1: implement; tsc and lint clean.
- [ ] Step 2: commit `Crown: avatars can wear a winner's border`.

### Task 4: Border data, dev preview store, and every avatar screen

**Files:** Create `lib/winnerBorderData.ts`, `lib/winnerPreview.ts`; Modify `app/(tabs)/friends.tsx`, `app/(tabs)/settings.tsx`, `app/friend/[id].tsx`, `app/friends/manage.tsx`, `components/PhotoViewerModal.tsx`, `components/ProfilePhotoModal.tsx`

**Interfaces:**
- `lib/winnerPreview.ts`: `type WinnerPreview = { enabled: boolean; border: WinnerBorderId }`; `getWinnerPreview(): WinnerPreview`; `setWinnerPreview(next: Partial<WinnerPreview>): void` (persists to AsyncStorage key `gamut.dev.winnerPreview`, notifies listeners); `loadWinnerPreview(): Promise<void>`; `useWinnerPreview(): WinnerPreview`. Only ever read when `isServedFromDevServer()`.
- `lib/winnerBorderData.ts`: `fetchWinnerBorders(ids: string[]): Promise<Record<string, SavedBorder>>` (select `id, crown_border, crown_border_cycle` from profiles); `saveWinnerBorder(userId: string, border: WinnerBorderId, cycle: number): Promise<void>` (update own row, `.select('id')`, throw if no row came back, like lib/avatars.ts); `useWinnerBorders(ids: string[], myUserId: string | null, refreshKey?: unknown): Record<string, { id: WinnerBorderId; wonCycle: number }>`: active borders for the current cycle (`activeBorder`, `wonCycle = cycle - 1`); any fetch error logs a warning and returns `{}`; when the dev preview is enabled, `myUserId` gets `{ id: preview.border, wonCycle: currentCycle - 1 }`; re-fetches when `saveWinnerBorder` or the preview changes (own listener set).
- Screens: pass `border={borders[id] ?? null}` to every `<Avatar>` of a player. Friends leaderboard: `crowned={entry.hasCrown || Boolean(borders[entry.userId])}` (dev preview counts for you), the crown leaves the rank column (rank number always shows), row height unchanged.

- [ ] Step 1: tests in `lib/winnerBorders.test.ts` stay green; implement; tsc, lint clean.
- [ ] Step 2: with the columns not yet in Supabase, open Friends, a profile and Settings in Gamut Dev: avatars normal, one `[winnerBorders] fetch failed` warning, no crash (Review Focus 1).
- [ ] Step 3: commit `Crown: borders on every avatar, dev preview store`.

### Task 5: Winner moment, border picker, dev preview tool

**Files:** Create `components/WinnerMoment.tsx`, `components/BorderPicker.tsx`, `components/DevWinnerPreview.tsx`; Modify `app/(tabs)/settings.tsx` (render `DevWinnerPreview` next to `DevResetToday`)

**Interfaces:**
- `WinnerMoment({ visible, wonCycle, points, onChooseBorder, onClose })`: full-screen modal (`Modal` transparent, fade) over a dimmed background with a medalGold radial glow. Sequence (spec, tuned later): crown outline draws 0 to 0.6 s, fills 0.6 to 0.8 s; label `WINNER · CYCLE {wonCycle}` and points counting up from 0 to `points` (formatted with a thousands comma, then ` pts`) 0.8 to 1.4 s; `Good luck in Cycle {wonCycle + 1}.` and `Haptics.notificationAsync(Success)` at 1.6 s; then buttons `Choose your border` (gold-tinted `GlassSurface`, as in the mockup) and `Later`. Reduce Motion: final frame immediately, haptic still plays.
- `BorderPicker({ visible, current, wonCycle, name, url, onWear, onClose })`: modal with title/subtitle copy, a 2-column grid of five `Avatar`s (size 64) each wearing its border with its name, the selected one marked, `Wear it` calls `onWear(selected)`.
- `DevWinnerPreview()`: renders only when `isServedFromDevServer()`. Section title `Winner preview (dev only)`; a switch `Pretend I'm the winner` (`setWinnerPreview({ enabled })`); a row `Border: {name}` opening `BorderPicker` that writes only `setWinnerPreview({ border })`; a button `Play winner moment` opening `WinnerMoment` with `wonCycle = currentCycle - 1` and points = your `cyclePoints` for that cycle from local history (`useHistory`), or 1240 if 0; its `Choose your border` opens the same preview picker. Never calls Supabase.

- [ ] Step 1: implement; tsc, lint clean; `npm test` green.
- [ ] Step 2: commit `Crown: winner moment, border picker, dev preview`.
- [ ] Step 3: **Checkpoint with Hadrien in Gamut Dev**: Settings > Winner preview: play the moment, try all five borders, switch on "Pretend I'm the winner" and look at Friends, profile and photo viewer. Tune timings, sizes and glow from his notes; commit `Crown: tuning from review`. Do not continue to Task 6 without his OK.

### Task 5b: Cycle results moment (medal and crown in one)

Added after the third review (spec: "Cycle results: medal and crown in one moment"). Built and reviewed in Gamut Dev before Task 6.

**Files:** Create `lib/cycleResults.ts`, `lib/cycleResults.test.ts`, `components/CycleResultsMoment.tsx`, `components/DevCycleResultsPreview.tsx`; Delete `components/WinnerMoment.tsx`, `components/DevWinnerPreview.tsx` (their parts move into the new files); Modify `app/(tabs)/settings.tsx`.

**Interfaces:**
- `lib/cycleResults.ts`: `lastCycleResult(rows: { date_key: string; average: number }[], currentCycle: number): { cycle: number; points: number; medal: Badge | null }` (cycle = currentCycle - 1, `cyclePoints` and `badgeForPoints(points, cycle)`); `shouldShowCycleResults(medal: Badge | null, crowned: boolean, seenCycle: number | null, currentCycle: number): boolean` (true when (medal or crowned) and seenCycle !== currentCycle).
- `CycleResultsMoment({ visible, cycle, points, medal, crowned, currentBorder, name, url, onSelect, onClose })`. Medal beat when `medal`: outline of the hexagon draws in the medal's metal (0 to 0.8 s), `Medal` (size 132, earned) fades in, a small burst (14 pieces in the medal color's shades and white, slower than the crown's), glints, `Haptics.impactAsync(Medium)`, kicker `{GOLD} MEDAL · CYCLE {cycle}` in the medal color, `CountUpNumber`. Not crowned: `Cycle {cycle + 1} starts now.` and a glass `Continue` (calls onClose). Crown beat when `crowned` (starts about 1 s after the medal settles, or alone when no medal): crown drops onto the medal's top edge (translateY with a short settle), then today's crown burst, ring, flare and Success haptic; kicker `WINNER · CYCLE {cycle}`, a small `{Gold} medal` line under the points when there is a medal, `Show off your new border in Cycle {cycle + 1}.`, `Choose your border` / `Later`, picker in the same window. Reduce Motion: final frame, haptics kept.
- `DevCycleResultsPreview({ name, url })`: dev only; rows `Medal: {None|Bronze|Silver|Gold|Diamond}` (tap cycles through), switch `I won`, button `Play cycle results` (points: real last-cycle points, or the medal's threshold + 40 when that is 0), plus the existing `Pretend I'm the winner` switch and `Border` row.

- [ ] Step 1: tests: `lastCycleResult` for rows summing to 299 (null), 300 (bronze), 950 (gold) in cycle 4 with currentCycle 5; rows outside cycle 4 ignored. `shouldShowCycleResults('gold', false, null, 5)` true; `(null, true, null, 5)` true; `(null, false, null, 5)` false; `('gold', true, 5, 5)` false.
- [ ] Step 2: run `node --import tsx --test lib/cycleResults.test.ts`, fail, implement, pass.
- [ ] Step 3: build the moment and preview; tsc, lint, `npm test` green; production bundle builds.
- [ ] Step 4: commit `Crown: one cycle results moment for medal and crown`.
- [ ] Step 5: **Checkpoint with Hadrien in Gamut Dev**: every medal with and without the win, Reduce Motion, FPS meter in production mode. Do not continue to Task 6 without his OK.

### Task 6: Database columns (Hadrien runs the SQL)

**Files:** Create `supabase/migrations/20261217120000_crown_borders.sql`

- [ ] Step 1: write the SQL: `alter table public.profiles add column if not exists crown_border text, add column if not exists crown_border_cycle integer;` a check constraint `crown_border is null or crown_border in ('gilded','halo','spectrum','laurel','prism')`; `grant select (crown_border, crown_border_cycle) on public.profiles to authenticated;` with comments (why the grant is needed: column-level SELECT grants, see 20260729120000_document_manual_security_changes.sql; UPDATE of own row already allowed).
- [ ] Step 2: show it to Hadrien in chat; he runs it in the Supabase SQL editor after reviewing.
- [ ] Step 3: verify read-only from the app in Gamut Dev: the `[winnerBorders] fetch failed` warning is gone.
- [ ] Step 4: commit `Crown: profile columns for winner borders`.

### Task 7: The real cycle results flow

**Files:** Create `lib/winnerStatus.ts`, `hooks/useCycleResults.ts`; Modify `lib/leaderboard.ts` (export `fetchAllRounds`), `app/(tabs)/index.tsx`, `app/(tabs)/settings.tsx`

**Interfaces:**
- `fetchMyWinnerStatus(userId: string): Promise<{ crowned: boolean }>`: `fetchFriends(userId)` ids + `fetchAllRounds([me, ...friends])`, then `crownedUserIds` for today.
- `useCycleResults(userId: string | null)`: runs once per app session after auth and history have loaded. Medal from local history (`lastCycleResult`). Seen flag in AsyncStorage `gamut.cycleResultsSeen` (per user id, or `local` when signed out). Signed out: crowned false. Signed in: `withTimeout(fetchMyWinnerStatus)`; on failure show nothing this launch. When `shouldShowCycleResults`: if crowned, `saveWinnerBorder(userId, defaultBorderFor(saved), currentCycle)` first; then mark seen; then show. Returns the props `CycleResultsMoment` needs plus `onSelect` (saves the border) and `onClose`.
- Today renders `CycleResultsMoment` from the hook.
- Settings: while your active border exists, a row `Winner's border` with its name, opening `BorderPicker` that calls `saveWinnerBorder`.

- [ ] Step 1: implement; tsc, lint, `npm test`, `node --import tsx --test lib/winnerBorders.test.ts lib/cycleResults.test.ts lib/cycle.test.ts lib/leaderboard.test.ts` green.
- [ ] Step 2: commit `Crown: cycle results for real players`.

### Task 8: Phone check and OTA

- [ ] Step 1: Gamut Dev: preview off; your cycle 4 medal (and crown if you won) plays once on Today; Later keeps Gilded; Settings row changes it; a friend's phone (or a second account) sees the border and crown.
- [ ] Step 2: Reduce Motion on: nothing moves. Friends tab opens as fast as before (production-mode dev server, FpsMeter).
- [ ] Step 3: OTA per CLAUDE.md shipping workflow (clean tree, fingerprint `58b46a…`, tag, `npx eas-cli update --branch production --platform ios`), record it in CLAUDE.md.
