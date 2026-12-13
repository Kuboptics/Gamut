# Update Notice for Every Release Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Players behind the App Store version see the "Update available" slip as soon as they open or return to Gamut, and get one push per new version.

**Architecture:** The app re-asks Apple on return to the front and saves its own version on the profile. A Supabase Edge Function, run every 15 minutes by pg_cron, announces each new store version once to profiles still behind, through Expo's push API.

**Tech Stack:** Expo SDK 54, expo-notifications, Supabase (Postgres, Edge Functions on Deno, pg_cron, pg_net), node test runner with tsx.

**Spec:** docs/superpowers/specs/2026-12-13-update-notice-design.md

## Global Constraints
- JavaScript only in the app: no new libraries, no app.json, eas.json or package.json changes (all change the fingerprint).
- Re-check throttle: 5 minutes. Timer: every 15 minutes.
- Push data type: "app-update". Title "Gamut", body "Gamut {version} is out. Update from the App Store." Copy has no em dashes.
- Only profiles with expo_push_token set and notifications_enabled true; app_version null or older than the store version.
- SQL is shown in chat and approved before it runs. Nothing is published, deployed or scheduled without the user's go.

## Review Focus
- Apple's lookup briefly returns an older version: no push (version must beat every announced one).
- Two timer runs overlap: only one sends (insert claims the version first).
- Odd version strings ("1.4", "1.4.0b"): compared with the same isNewerVersion rules as the app; non-numeric never counts as newer.
- App opened and closed quickly many times: at most one Apple lookup per 5 minutes.
- Profile row missing when saving the version: silent no-op, no error shown.

---

### Task 1: Recipient selection logic (pure, tested)

**Files:**
- Create: `supabase/functions/notify-app-update/recipients.ts`
- Test: `supabase/functions/notify-app-update/recipients.test.ts`

**Interfaces:**
- Produces: `isNewerVersion(store: string, current: string): boolean` (same rules as lib/appStoreVersion.ts), `shouldAnnounce(storeVersion: string, announced: string[]): boolean`, `pickRecipients(rows: { expo_push_token: string | null; app_version: string | null }[], storeVersion: string): string[]` (tokens).

- [ ] Tests: shouldAnnounce("1.4.0", []) true; ("1.4.0", ["1.4.0"]) false; ("1.3.0", ["1.4.0"]) false; ("1.5.0", ["1.4.0"]) true; ("bad", []) false. pickRecipients keeps null app_version and "1.3.0", drops "1.4.0" and "1.5.0" and null tokens, for store "1.4.0".
- [ ] Run `node --import tsx --test supabase/functions/notify-app-update/recipients.test.ts`, expect fail, implement, expect pass.

### Task 2: Edge Function notify-app-update

**Files:**
- Create: `supabase/functions/notify-app-update/index.ts`

**Interfaces:**
- Consumes: Task 1 functions; table `app_update_notices(version text primary key, sent_at timestamptz, recipients int)`; `profiles.app_version`.

- [ ] Fetch `https://itunes.apple.com/lookup?id=6791673520&t=<now>`; no version means "ok: no store version".
- [ ] Read announced versions; if not shouldAnnounce, return "ok: nothing new".
- [ ] Insert the version with `ignoreDuplicates`; if no row came back, another run claimed it, return.
- [ ] Select profiles (token not null, notifications_enabled true), pickRecipients, send in batches of 100 like notify-friends, prune DeviceNotRegistered tokens, update recipients count.
- [ ] Typecheck with `npx --no-install supabase functions serve` not needed; check with `npx tsc --noEmit` on recipients.ts and a Deno-free read of index.ts.

### Task 3: App changes

**Files:**
- Modify: `hooks/useStoreUpdate.ts` (re-check on AppState "active", 5 min throttle)
- Modify: `lib/pushTokens.ts` (add `saveAppVersion(userId: string, version: string): Promise<void>`, no error on 0 rows)
- Modify: `hooks/useRegisterPushToken.ts` (call saveAppVersion once per user per launch, before the permission check)
- Modify: `hooks/useNotificationTapDeepLink.ts` (type "app-update" opens APP_STORE_APP_URL, falls back to APP_STORE_URL)

- [ ] `npx tsc --noEmit` clean, `npm run lint` clean, existing tests pass.

### Task 4: SQL (shown in chat first)

**Files:**
- Create: `supabase/migrations/20261213120000_app_update_notices.sql`

- [ ] Add `profiles.app_version text`, grant update (app_version) to authenticated if updates are column-limited, keep it unreadable by clients.
- [ ] Create app_update_notices with RLS on and no policies.
- [ ] Separate file `supabase/migrations/20261213120100_schedule_notify_app_update.sql`: pg_cron and pg_net, schedule every 15 minutes, run only after the OTAs are out.

### Task 5: 1.3.0 branch

- [ ] New worktree `ota-1.3.0` from worktree-vectorized-jumping-hellman (1.3.0 plus slip), apply Task 3's diff, npm ci, copy .env, LF eas.json and .gitignore, fingerprint must be f49b2e070ee2fab76e8fa900a59a83ead55b6874.
- [ ] This folder's fingerprint must be 58b46a1883197948e4bf2c62c225872dbeaf3883.

### Task 6: Go live (only on the user's go)
- [ ] Run Task 4 first SQL, commit and push both branches, tag, `npx eas-cli update --branch production --platform ios` from each, deploy the function with `--no-verify-jwt`, then the schedule SQL.
