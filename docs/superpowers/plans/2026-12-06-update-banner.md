# Update Available Banner Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Show "Update available" on Today when the App Store has a newer Gamut, and ship it over the air to the live 1.2.0 and 1.1.0 apps.

**Architecture:** A pure version compare (tested), a launch-once lookup against Apple's public endpoint, a small hook with a per-launch dismiss flag, and one banner component placed under the header on Today. Delivered by cherry-picking the same commit onto a 1.2.0 branch and the 1.1.0 legacy branch, each fingerprint-checked before `eas update`.

**Tech Stack:** Expo SDK 54, React Native 0.81, expo-constants, expo-linking, node:test.

**Spec:** docs/superpowers/specs/2026-12-06-update-banner-design.md

## Global Constraints
- No new dependencies, no native changes. Only files under lib/, hooks/, components/ and app/(tabs)/index.tsx.
- App Store page: `https://apps.apple.com/app/id6791673520`. Lookup: `https://itunes.apple.com/lookup?id=6791673520`.
- Copy: "Update available", the version in smaller muted text, "Update", close X (accessibilityLabel "Hide").
- Never em dashes or double hyphens in copy or comments.
- OTA only after `npx expo-updates fingerprint:generate --platform ios` equals the target runtime: 1.2.0 = 1de4ed521dcef89994e5cde5ae75a537703b349c, 1.1.0 = 9d1662c296bdd8c5d4c7bf9734bfcd9d81826560. Always `--branch production`.
- Commit by explicit path. Never edit eas.json on the OTA branches.

## Review Focus
- Lookup fails, times out, or returns resultCount 0: no banner, no crash, no warning box.
- Version strings with different lengths ("1.3" vs "1.3.0") or non-numeric parts: no false banner.
- The X state must not survive a cold launch, but must survive switching tabs.
- The banner must not push Today's content off small screens (iPhone SE height): check the layout.
- The legacy 1.1.0 branch has an older Today screen: the cherry-pick must not drag in later code.

---

### Task 1: Version compare and store lookup

**Files:**
- Create: `lib/appStoreVersion.ts`
- Test: `lib/appStoreVersion.test.ts` (add to the `test` script in package.json)

**Interfaces:**
- Produces: `isNewerVersion(store: string, current: string): boolean`, `fetchStoreVersion(): Promise<string | null>`, `APP_STORE_URL: string`.

- [ ] Step 1: tests: `isNewerVersion('1.3.0','1.2.0')` true; `('1.2.0','1.2.0')` false; `('1.2.0','1.3.0')` false; `('1.10.0','1.9.0')` true; `('1.3','1.3.0')` false; `('1.3.1','1.3')` true; `('abc','1.2.0')` false; `('','1.2.0')` false.
- [ ] Step 2: run `node --import tsx --test lib/appStoreVersion.test.ts`, expect FAIL (module missing).
- [ ] Step 3: implement. Missing parts count as 0; any non-numeric part makes it false. `fetchStoreVersion` uses fetch with an 8 s AbortController timeout, returns `results[0].version` or null, never throws.
- [ ] Step 4: run the test, expect PASS; `npm test` green.

### Task 2: Hook and banner on Today

**Files:**
- Create: `hooks/useStoreUpdate.ts`, `components/UpdateBanner.tsx`
- Modify: `app/(tabs)/index.tsx` (render `<UpdateBanner />` right after `<AppHeader />`)

**Interfaces:**
- Consumes: Task 1.
- Produces: `useStoreUpdate(): { version: string | null; dismiss: () => void }` (version is set only when the store is newer and not dismissed this launch).

- [ ] Step 1: one lookup per launch (module-level promise), dismissed flag at module level (resets on cold launch, survives tab switches).
- [ ] Step 2: banner: GlassSurface strip, margin 22 like Today, "Update available" plus muted version, "Update" text button, X. Fades in (respects reduce motion). Opens APP_STORE_URL with Linking.openURL.
- [ ] Step 3: tsc 0 errors, lint clean, npm test, cycle and leaderboard tests.
- [ ] Step 4: phone check in Gamut Dev with a temporary, uncommitted fake store version: banner shows, X hides, tab switch keeps it hidden, reload brings it back, Update opens the App Store. Check on Today before and after the round. Remove the fake.
- [ ] Step 5: commit on main (not published).

### Task 3: OTA to 1.2.0 players

- [ ] Step 1: new worktree on branch `ota-1.2.0` from 4473b26, copy .env, `npm ci`.
- [ ] Step 2: cherry-pick the Task 1 and 2 commit. tsc, tests.
- [ ] Step 3: fingerprint must be 1de4ed52... or stop.
- [ ] Step 4: push branch, tag `ota-2026-12-06-update-banner`, `npx eas-cli update --branch production --platform ios --message "Update available banner"`.

### Task 4: OTA to 1.1.0 players

- [ ] Step 1: worktree on `ota-legacy-1.1.0`, `npm ci`, cherry-pick, tsc.
- [ ] Step 2: fingerprint must be 9d1662... or stop.
- [ ] Step 3: push, tag `ota-2026-12-06-update-banner-legacy-1.1.0`, `eas update --branch production --platform ios`.
- [ ] Step 4: update CLAUDE.md (OTA line, banner), commit and push on main.
