# Ten Distinct Colors Per Cycle: Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Update 2026-12-26:** Hadrien moved the start to **2027-01-05** (cycle 7, 161 frozen entries, day 1 `#DF7A51`). Published to all four versions the same day. The dates, colors and entry counts below describe the first version. To delay the start now, ship before 2027-01-05. From that day, never change a day that has been played.

**Goal:** From Monday 25 January 2027 (first day of cycle 9), all ten colors in a cycle look clearly different from each other.

**Architecture:** Only the offline generator changes. It picks colors one cycle at a time from the start date and writes a new `assets/dailyColorTable.json`. The app already reads that file, so no screen, database or server code changes. The new file goes out as an over-the-air update to every live version, well before the start date.

**Tech Stack:** TypeScript, culori (already installed, version pinned), node test runner, EAS Update.

**Spec:** The "Why" and "Decisions" sections below. There is no separate spec.

## Why

Each new color is compared with the previous 5 days, but a cycle lasts 10. A near-repeat can come back in the second half. The app shows all ten colors together on the Progress screen, so it is easy to see.

Measured on the 347 full cycles from 25 January 2027, using a throwaway script (distance is CIEDE2000, higher means more different):

| | Today's calendar | New rule |
|---|---|---|
| Closest pair, worst cycle | 0.7 | 18.5 |
| Closest pair, typical cycle | 4.8 | 20.3 |
| Closest pair within 5 days, worst | 20.0 | 20.0 |
| Closest pair within 5 days, typical | 28.6 | 24.1 |
| Cycles where a color name appears twice | 190 | 2 |
| Cycles that could not be filled | n/a | 0 |

The trade-off: neighboring days are slightly less far apart on average. The worst case stays the same, and the rule of 40 degrees of hue between any day and the 3 before it still holds every day.

## Decisions

**Start date: 2027-01-25.**

| Cycle | Dates | Verdict |
|---|---|---|
| 7 | 5 to 14 Jan | Too soon |
| 8 | 15 to 24 Jan | Possible, but little time for updates to arrive |
| **9** | **25 Jan to 3 Feb** | **Chosen. About three weeks if the update ships by 5 January** |
| 10 | 4 to 13 Feb | Fallback |

- The start must be the first day of a cycle, so no cycle mixes old and new rules.
- Ship by 2027-01-05. If any live version gets the update later than 2027-01-11 (14 days before the start), move the start to 2027-02-04 and regenerate.
- A phone that has not opened Gamut since the update shipped has the old calendar. Versions 1.2.0 and up check at launch, so they normally switch on the first open. The check has a time limit, so on a slow connection it can take another open. Version 1.1.0 switches on the second open.
- A phone that stays offline keeps the old colors and would play a different color from friends. The three weeks make this rare, not impossible.

**Left out on purpose:** no server-driven color, no new screens, no message to players, no rule about repeated names (forcing it made one cycle impossible to fill, and the 2 remaining cases are still visibly different colors).

## Global Constraints

- Every date before 2027-01-25 keeps exactly the same color. That is the first 181 entries (index 0 to 180).
- SHA-256 of `JSON.stringify` of those 181 entries: `2249d4822c804ec9a5c195a1d99e3f380a207a98bfca5051b35a73154f57aa12`
- The table keeps its length: 3653 entries.
- Do not edit `package.json`, `app.json`, `app.config.js`, `eas.json` or `fingerprint.config.js`. They decide which phones can receive the update.
- No new packages. Nothing in app code may import `scripts/dailyColorTableCore.ts`.
- Commit by explicit path, never `git add .`. Push, tag and publish only after Hadrien says yes.

## Review Focus

1. A day already played changes color: must never happen. Pinned by the hash test (Task 1).
2. A cycle straddles the start date: the start must be day 1 of cycle 9. Pinned by the boundary test (Task 1).
3. The table ends mid-cycle (2 days are left over): those days still follow the rule, and extending the table later must not change them. Pinned by the last-days test (Task 1).
4. The first new days sit too close to the last old ones: days 1 to 5 of cycle 9 are still compared with the 5 days before. Pinned by the 5-day test (Task 1).
5. A live version is forgotten and shows different colors: all four runtimes must carry the same file. Pinned by the file comparison (Task 3).

---

### Task 1: The whole-cycle rule and the new calendar

**Files:**
- Modify: `scripts/dailyColorTableCore.ts`
- Modify: `assets/dailyColorTable.json` (generated, never by hand)
- Test: `scripts/dailyColorTableCore.test.ts`

**Interfaces:**
- Consumes: `cycleInfo(dateKey)` and `CYCLE_DAYS` from `lib/cycle.ts`; `baseCandidate(dateStr, attempt)` and `dateToSeedString(date)` from `lib/dailyColor.ts`
- Produces: `export const CYCLE_GUARD_START = '2027-01-25'` and `export const MIN_CYCLE_DELTA_E = 18`; `generateDailyColorTable(): string[]` keeps its signature

- [ ] **Step 1: Write the failing tests**

Read the committed JSON for all of them, so they check what players get. "Cycles" means each block of 10 entries from index 181.

- `days before the cycle guard never change`: the hash of `dailyColorTable.slice(0, 181)` equals the value in Global Constraints.
- `the cycle guard starts on day 1 of cycle 9`: `cycleInfo(CYCLE_GUARD_START)` has `cycleNumber` 9 and `dayInCycle` 1, and that date maps to index 181.
- `every pair in a cycle is clearly different`: for all 347 full cycles and the final 2 days, `deltaE2000 >= MIN_CYCLE_DELTA_E`.
- `each new day is far from the 5 days before it`: from index 181, `deltaE2000 >= 20` against each of the 5 previous entries.
- `each new day has its own hue against the 3 days before it`: from index 181, `oklchHueSeparation >= 40`.
- `the table keeps its length`: 3653.

- [ ] **Step 2: Run them and see the right ones fail**

Run: `node --import tsx --test scripts/dailyColorTableCore.test.ts`
Expected: the file fails on the missing exports. Add the two constants and run again. The pair test now fails, and the hash, boundary and length tests pass.

- [ ] **Step 3: Add the cycle picker**

`function pickCycle(startDate: Date, previousDays: DailyTarget[]): DailyTarget[] | null` returns ten days. The order below decides which colors come out, so follow it exactly:

```
for cycleDistance of [22, 20, 18]:
  for shuffle of 0..29:
    for each of the 10 days:
      take the first candidate, trying attempt (j + shuffle * 37) % 200 for j = 0..199, that is
        >= max(20, cycleDistance) from each of the 5 days before it (deltaE2000)
        >= 40 degrees of hue from each of the 3 days before it (oklchHueSeparation)
        >= cycleDistance from every day already picked in this cycle (deltaE2000)
      no candidate: abandon this shuffle
    all 10 found: return them
return null
```

Dates from `CYCLE_GUARD_START` use this; earlier dates keep their current code untouched. Resolve cycles in order, since each needs the 5 days before it. Always build the final cycle in full, then cut the table to length. If `pickCycle` returns null, throw an error naming the cycle: never fall back to an unchecked color.

Cache distances by color pair and each day's 200 candidates. With both, the test script took about 25 seconds.

- [ ] **Step 4: Generate the calendar**

Run: `npm run generate:daily-colors`
Expected: 3653 days written. Entries 181 to 190 are:
`#E94EB6 #35EE3A #8162D7 #C48A17 #E15F43 #5EBAD3 #3EBB95 #A6B534 #AC2D5D #3E8ADC`
(Fuchsia, Grass, Amethyst, Mustard, Coral, Peacock, Seafoam, Olive, Ruby, Denim)

- [ ] **Step 5: Run all checks**

Run at the same time:
- `node --import tsx --test scripts/dailyColorTableCore.test.ts`
- `node --import tsx --test lib/dailyColor.test.ts lib/cycle.test.ts lib/leaderboard.test.ts lib/borders.test.ts`
- `npx tsc --noEmit`
- `npm run lint`

Expected: all pass. The existing "byte-identically" test passes again because the committed file is now the new one. That is why the hash test is needed.

- [ ] **Step 6: Commit** the three files by path: `Daily colors: ten distinct colors per cycle from 2027-01-25`

### Task 2: See it before players do

**Files:** none changed

- [ ] **Step 1:** Make a picture of cycles 9 to 14, old calendar above new, ten swatches per row with names. Send it to Hadrien.
- [ ] **Step 2:** Open the web preview with the date set to 2027-02-03. The Progress screen shows ten distinct swatches, and Today shows Denim `#3E8ADC`.
- [ ] **Step 3:** Set the date to 2027-01-24. Today shows `#55B8C5`, the same as the current app.
- [ ] **Step 4:** Hadrien approves the colors. Stop here until they do.

### Task 3: Send it to every live version

**Files:**
- Modify: `assets/dailyColorTable.json` on branches `ota-1.3.0`, `ota-1.2.0` and `ota-legacy-1.1.0`
- Modify: `CLAUDE.md` (update record and the daily color line)

All four branches hold the same calendar today, so the old ones need only the new JSON file.

| Version | Folder | Runtime must start with |
|---|---|---|
| 1.4.0 | `vectorized-jumping-hellman` (branch `liquid-glass`) | `58b46a` |
| 1.3.0 | `ota-1.3.0` | `f49b2e` |
| 1.2.0 | `ota-1.2.0` | `1de4ed` |
| 1.1.0 | `ota-legacy-1.1.0` | `9d1662` |

- [ ] **Step 1:** Check the date. After 2027-01-11, stop and move the start to 2027-02-04 (Task 1 again, new expected colors, 191 frozen entries, new hash).
- [ ] **Step 2:** Copy the JSON into each old branch and commit it by path. `git rev-parse <branch>:assets/dailyColorTable.json` must print the same value for all four.
- [ ] **Step 3:** Follow "Shipping workflow" in `CLAUDE.md` for each folder, including the LF line endings note. `npx expo-updates fingerprint:generate --platform ios` must match the table above. If one does not match, do not publish that version.
- [ ] **Step 4:** Ask Hadrien for a yes, then push, tag `ota-<date>-distinct-colors` (with the version added for old ones) and publish 1.4.0 first: `npx eas-cli update --branch production --platform ios --message "Ten distinct colors per cycle from 25 January"`.
- [ ] **Step 5:** On Hadrien's phone, open Gamut and check that Settings shows the new update id, today's color has not changed, and one full round works. Then publish the other three.
- [ ] **Step 6:** Record the update ids in `CLAUDE.md` and commit it by path.

### Task 4: Check before the start date

- [ ] **Step 1 (about 2027-01-18):** Look at the EAS Update page for how many phones run the new update, and which versions still run an old one.
- [ ] **Step 2:** If many active players are still on the old calendar, move the start to 2027-02-04 and ship again before 25 January. This is safe until the 25th because no new color has been shown.
- [ ] **Step 3 (2027-01-25):** Today shows Fuchsia `#E94EB6` on Hadrien's phone and on a friend's.

## If something goes wrong

- **Before 25 January:** publish the old calendar again. Nobody will have seen a new color.
- **From 25 January:** never change a day that has been played. Fix only from the first day of a later cycle, with the same lead time.
