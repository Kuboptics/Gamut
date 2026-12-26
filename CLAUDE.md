# Gamut: handoff for Claude Code

Built from the Project's saved notes, last updated 2026-10-14 (backlog 2026-10-13). Where this file and the code disagree, trust the code and ask for a fresh read-only snapshot first.

## What Gamut is
- Daily color-hunting photo game for iOS, built solo by Hadrien under the Kuboptics brand
- Each day one target color. Player photographs 3 real-world things, gets a scored result, compares with friends
- Live on the App Store: https://apps.apple.com/app/id6791673520 (v1.2.0 build 16, approved and live by 2026-11-30, confirmed on the phone with update 01a22c64; players not yet updated stay on 1.1.0 build 13. Latest OTA 2026-11-30 on both runtimes: tab bar fade and GPU gradients, tags ota-2026-11-30-smooth-tabs and ota-2026-11-30-legacy-1.1.0)

- 1.4.1 build 20 submitted for App Review 2026-12-26 (automatic release to all users once approved). Same app as 1.4.0 plus the distinct colors calendar; made because Apple only allows new screenshots with a new version. Six new App Store banners (brag-output/appstore/banners-1.4.0/upload in the main folder, not in git), placed under iPhone with Dynamic Island (large display); smaller sizes copy them. Same runtime 58b46a, so OTAs reach 1.4.0 and 1.4.1 together. Apple warning ITMS-90725 on this build: from April 2027 uploads need the iOS 27 SDK (Xcode 27); eas.json now builds with Xcode 26.6
- Age rating answers updated 2026-12-26 (Apple's 2027-01-15 deadline): Shared Location No, Dating and Relationships No, Contests changed from None to Frequent (leaderboard, medals, cycle winner). Rating stays 13+, now calculated by Apple instead of a manual override. Contests Frequent means Apple stops selling Gamut in Afghanistan and Morocco (Hadrien accepted). If the app ever gets chat, location or ads, update these answers
- 1.4.0 build 19 submitted for App Review 2026-12-12 from branch liquid-glass (commit 783ba66, automatic release to all users once approved). Contents: Apple liquid glass (iOS 26), camera shutter and exposure dial, photo paths that survive app updates (lib/photoPaths.ts), smooth closing of explainer cards, Instagram Story and share sheet sharing (components/ShareCard.tsx, components/ShareActions.tsx, lib/shareResult.ts). Runtime 58b46a1883197948e4bf2c62c225872dbeaf3883 (new native libraries: react-native-share, react-native-view-shot). Review notes have a SHARING section. Instagram needs Meta App ID 2342674379889840 (constants/links.ts). Story cards print kuboptics.github.io/gamut-app, the share page in the public repo Kuboptics/gamut-app (GitHub Pages; source in web/share/). Instagram ignores links from other apps and empties the clipboard, so players type the address into a Link sticker. No OTA from this folder to production until 1.4.0 is live
- 1.3.0 build 18 (Gamut's own camera) approved and live by 2026-12-06 (Apple lookup shows 1.3.0 released 2026-12-06). Review notes updated with a camera section. Runtime f49b2e070ee2fab76e8fa900a59a83ead55b6874 (new native libraries: VisionCamera, Nitro, gesture handler, media library). Tag v1.3.0-in-app-camera. No OTA from this folder to production until 1.3.0 is live: an OTA would only reach 1.3.0, and older runtimes need their legacy branches

- OTA 2026-12-06 on both old runtimes: "Update available!" banner on Today (components/UpdateBanner.tsx, lib/appStoreVersion.ts). It asks Apple's public lookup (itunes.apple.com/lookup?id=6791673520) at each launch and shows when the store version is newer than Constants.expoConfig.version, so it lights up by itself when Apple releases 1.3.0. X hides it until the next full launch; skipped on screens under 700 pt (iPhone SE). Published from branch ota-1.2.0 (cut from 4473b26, runtime 1de4ed, tag ota-2026-12-06-update-banner) and ota-legacy-1.1.0 (runtime 9d1662, tag ota-2026-12-06-update-banner-legacy-1.1.0). Main has it too, for 1.3.0 players at the next version
- OTA 2026-12-17 to 1.4.0 (runtime 58b46a, update group 744244ea, tag ota-2026-12-17-share-sticker): the share card is now a small rounded card (components/ShareCard.tsx, components/ShareFrames.tsx) sent to Instagram as a movable sticker over a gradient of the day's color, footer "GAMUT · DAILY COLOR HUNT" with Apple's official App Store badge (components/AppStoreBadge.tsx), More saves a 4:5 picture, and a third Link button copies the share page link (turns green with a check for 10 s). No automatic copy: Hadrien wants nothing done without a tap. Instagram blocks the music sticker on Stories sent from another app; the workaround is More > Save Image, then a Story from the camera roll. Design: docs/superpowers/specs/2026-12-17-share-card-sticker-design.md
- OTA 2026-12-17 to 1.4.0 (runtime 58b46a, update group faa1a91c, commit 75d3db4, tag ota-2026-12-17-cycle-borders): cycle results moment (hooks/useCycleResults.ts: plays once per cycle, only while Today is in front, re-checks when the day changes, 4 s server check in lib/winnerStatus.ts), Winner border saved by the winner's own phone (profiles.winner_cycle) and shown on the leaderboard from the board's own crown until then (lib/borders.ts, withBoardCrown), Creator border for Hadrien and Faith only (enforced by the database trigger only_creators_wear_creator, migration 20261217130000), borders loaded with the leaderboard and friend profiles (primeBorders) so nothing jumps, Progress medals redesign (components/PastMedals.tsx, components/Medal.tsx). winner_cycle and other borders are written by the client: a player could give themselves Winner (accepted trade-off)
- OTA 2026-12-17 to 1.4.0 (runtime 58b46a, update group 24bace09, commit 27ed046, tag ota-2026-12-17-winner-switch): winners can wear another border instead of Winner. Picking another border saves winner_cycle as minus the cycle (-5 = won Cycle 5, wearing the chosen border), so Winner stays pickable until the cycle ends (lib/borders.ts, isWinnerOf; lib/borderData.ts, saveChosenBorder). The leaderboard crown fallback only applies before the winner's phone has saved the win. Known edge: the medal moment on a second phone puts Winner back on once
- OTA 2026-12-26 to all four live runtimes: ten distinct colors per cycle from 2027-01-25 (cycle 9). Only assets/dailyColorTable.json changed; every earlier date is identical (hash test in scripts/dailyColorTableCore.test.ts). Update groups: 1.4.0 fd09d237, 1.3.0 d94c70b2, 1.2.0 725efc4a, 1.1.0 990ea060. Tags ota-2026-12-26-distinct-colors, plus -1.3.0, -1.2.0 and -legacy-1.1.0. Plan and rollback rules: docs/superpowers/plans/2026-12-26-distinct-cycle-colors.md. Never change a played day. Replaced the same day by the next entry
- OTA 2026-12-26 (second one, replaces the one above) to all four live runtimes: distinct colors now start 2027-01-05 (cycle 7), at Hadrien's request. The first 161 table entries (through 2027-01-04) are unchanged (hash test). Update groups: 1.4.0 and 1.4.1 d6d86513, 1.3.0 06dc2816, 1.2.0 f6f42e83, 1.1.0 3e70158b. Tags ota-2026-12-26-distinct-colors-jan5, plus -1.3.0, -1.2.0 and -legacy-1.1.0. Build 20 (1.4.1) still has the 25 January calendar built in and gets this one by OTA at first launch. Check adoption about 2026-12-31. Day 1 is #DF7A51. The What's New text of 1.4.1 was edited while waiting for review (allowed, no resubmission needed)
- OTA 2026-12-26 (third, latest) to all four live runtimes: the "Update available" banner shows only when the phone's iOS meets the store version's minimumOsVersion (canInstall in lib/appStoreVersion.ts), ready for 1.5.0 needing iOS 16.4. Update groups: 1.4.0 and 1.4.1 31095d9c, 1.3.0 3b58924b, 1.2.0 01d91d86, 1.1.0 8deb8979. Tags ota-2026-12-26-banner-ios-check, plus -1.3.0, -1.2.0 and -legacy-1.1.0. The notify-app-update push does not check iOS: decide before 1.5.0
- Update notice for every release, live 2026-12-13: the banner re-asks Apple when Gamut returns to the front (5 min throttle), the app saves its version to profiles.app_version, and Edge Function notify-app-update (pg_cron job notify-app-update, every 15 min, deployed --no-verify-jwt) pushes each new store version once to players with notifications on whose app_version is missing or older (table app_update_notices). Push tap (data type app-update) opens the App Store. Nothing to do at release: it fires by itself. 1.4.0 announced to 13 players. OTAs: runtime 58b46a from liquid-glass (tag ota-2026-12-13-update-notice) and runtime f49b2e from branch ota-1.3.0 (cut from 195681a, tag ota-2026-12-13-update-notice-1.3.0; needed both eas.json and .gitignore converted to LF). Stop it: select cron.unschedule('notify-app-update');

## How to work with Hadrien
- Beginner coder on Windows (PowerShell). Plain language, define jargon in one line, short answers, step by step, one change at a time
- Label every command as "for Claude Code" or "for PowerShell"
- Never use em dashes or double hyphens
- Be honest, push back on bad ideas, check assumptions, do not carry unverified assumptions forward
- Reports before fixes. Read-only diagnosis first, diffs reviewed before applying
- Response format he approved: short recommendation with reasons, then one Claude Code prompt in a fenced block (read and report first, numbered changes, a do-not-touch list, checks, short report back, no commit unless asked), then a short phone check list, then one closing question
- Reply in the language he writes in (French, English, Turkish)
- "Done" means live and working in the App Store version, not just committed
- Any Supabase SQL or RLS change must be reviewed in chat before running

## Stack and identifiers
- Expo SDK 54, React Native 0.81.5, React 19.1, TypeScript, expo-router
- Supabase: Auth, RLS, Storage (private thumbnails bucket), Edge Functions (notify-friends, delete-account). Tables: profiles, friend_requests, blocks, reports, round_results
- EAS project e637dc1d-4880-4605-a507-d6cc10a6b2b1, Expo team kubopticss-team, bundle com.kuboptics.gamut
- Apple Team VHUYB3B4JK, App Store Connect App ID 6791673520
- Supabase project zcmeamkeabxhlwkjhbmg, GitHub Kuboptics/Gamut
- Project folder: C:\Users\Hadrien\Documents\colorhunt\.claude\worktrees\vectorized-jumping-hellman, branch worktree-vectorized-jumping-hellman
- runtimeVersion uses the fingerprint policy, with fingerprint.config.js ignoring version and build numbers (so a version bump alone keeps the runtime). EAS channels: development, preview, production
- Runtimes: 1.1.0 store build is 9d1662c296bdd8c5d4c7bf9734bfcd9d81826560. It can still get OTAs from branch ota-legacy-1.1.0: today's code merged in, with app.json, app.config.js restored and fingerprint.config.js removed as at tag ota-2026-11-26-afterlight, then check the fingerprint is 9d1662 and run eas update --branch production --platform ios from that branch (done 2026-11-27, tag ota-2026-11-27-legacy-1.1.0). Only safe while no native library has been added since 1.1.0. The launch moment is skipped on that runtime (old launch screen). 1.2.0 onward is 1de4ed521dcef89994e5cde5ae75a537703b349c (new launch screen) until a real native change. The earlier 1.2.0 build 15 (ec93cc4) was only on TestFlight and was pulled from review
- Never store keys or passwords in files

## Shipping workflow
1. Pre-flight: git status, runtimeVersion, recent log
2. Commit by explicit path only, never git add . (quote paths with parentheses in PowerShell)
3. Push, tag descriptively (example: ota-2026-10-08-cycle-points)
4. git status must be clean, because eas update publishes the working tree
5. Read-only reach check (fingerprint against the live build)
6. npx eas-cli update --branch production (always name the branch)
7. Test on a phone running the store build, play one full round
- Native changes (new module, app.json, eas.json, icon) need eas build plus eas submit, not an OTA
- From 1.2.0, hooks/useLaunchUpdate.ts checks for an update behind the splash (2.5 s cap, then up to 6 s download) and restarts into it, so an OTA shows on the first launch. On 1.1.0 an OTA applies on the next launch
- Standard checks: TypeScript (clean, 0 errors), lint, node --import tsx --test lib/cycle.test.ts lib/leaderboard.test.ts
- Dev testing: npx expo start --dev-client (Expo Go is SDK 57, project is SDK 54). Development builds are a separate app, "Gamut Dev" (com.kuboptics.gamut.dev, scheme colorhunt-dev), via APP_VARIANT=development set as an EAS environment variable on the development environment (not in eas.json). It installs next to the store or TestFlight app

## Build lessons
- Silent "nothing changes, no error" in the UI: suspect a missing or wrong RLS policy first
- Policy-before-code ordering caused a live regression once: narrowing RLS before the OTA code shipped
- The submit and scoring path (app/summary.tsx) is fragile. A rewrite once hung it and needed a rollback. Small changes, diagnose first, play a full round before shipping
- Diagnose by measuring (log real layout values), not guessing
- Icons: PNG RGB, no alpha, no baked rounded corners, full square. EAS servers are case-sensitive
- Use eas-build-post-install, not pre-install
- eas.json is part of the fingerprint, byte for byte: editing it, or git rewriting its line endings to CRLF, changes the runtime and cuts off OTA reach. Keep it LF and leave it alone unless a new store build is planned
- Do not change CYCLE_ANCHOR (2026-10-08)
- Gradients: use React Native's built-in experimental_backgroundImage (linear-gradient, radial-gradient, drawn by the GPU), not react-native-svg. SVG gradients paint on the main thread and froze each tab's first open for about 120 ms (measured 2026-11-30, about 20 ms after the switch). Keep react-native-svg for real shapes (medals, icons)
- Measure speed with the dev server in production mode (npx expo start --dev-client --no-dev --minify) and components/FpsMeter.tsx

## Game rules as built (code check 2026-10-08)
- 3 photos per round, pass mark 50%. Gamut's own camera from 1.3.0 (system iOS camera before), or gallery. Slots retakeable before submit, round can span the day. One round per day, lock is local only
- Score per photo = max(0, round(100 x (1 - deltaE76 / 62))). No Hard mode. Photo resized to 200 px, hidden WebView samples a 32x32 grid over the whole frame, uses the 16th closest tile (lib/bestPatch.ts). Result is the rounded mean of the 3
- Daily color is generated on the phone: seeded mulberry32 until 2026-07-27, then assets/dailyColorTable.json (runs out about 2036-07). Hue 0-360, sat 45-85, light 42-64, CIEDE2000 variety guard, hue guard v2 from 2026-07-30. 89 name anchors (lib/colorName.ts). From 2027-01-05 colors are picked one whole cycle at a time: all ten at least 18 apart (CIEDE2000)
- Streak: any played day counts, pass or fail
- Friend codes: 6 characters, request via lookup_profile_id_by_code RPC, mutual accept

## Cycle points system (10-day cycles from 2026-11-26, shipped by OTA 2026-11-26)
- Two eras, all computed on each phone (no server logic). Cycle 1: 2026-10-08 to 2026-11-06 (30 days). Cycle 2: 2026-11-07 to 2026-11-25 (cut short to 19 days). From SHORT_CYCLES_START 2026-11-26, every cycle is 10 days (cycle 3 = 2026-11-26 to 2026-12-05). SHORT_CYCLES_START is permanent like CYCLE_ANCHOR
- Played day = 50 plus day average (50 to 150), missed day = 0, failed day still earns
- Medals (called badges in code), 10-day cycles: Bronze 300, Silver 650, Gold 950, Diamond 1,250 (max 1,500). Cycles 1 and 2 keep the old thresholds 950, 1,900, 2,800, 3,750 (LEGACY_BADGE_THRESHOLDS)
- Leaderboard order: cycle points, streak, today's score, name A to Z, user id. Crown for previous cycle winner, computed on each phone, none in cycle 1
- Files: lib/cycle.ts, lib/pointsExplainer.ts, lib/leaderboardRanking.ts, components/MedalProgress.tsx, components/Medal.tsx
- Friends: "Cycle N" title, one circle per cycle day. Progress ("Your archive"): next-medal showcase with ring and estimate, scaled medal track with a You marker, contact sheet of real day colors, streak, glass "How points work" with medal designs
- Players on an older version still compute 30-day cycles until they get the update

## Design
- Quiet dark precision-instrument look, photo is the hero. Dark #121212 / #1B1B1B / #262626 / #303030, light and dark and system themes
- SF system font, Fugaz One only for the wordmark and large rank numerals. Radii 10-20
- Daily-color accent is tamed, text stays on neutral cards, auth and camera screens stay neutral
- Impeccable is the kept design skill (web oriented, translate to React Native)

## Open issues
- Shipped 2026-11-26: scoring now times out after 15 s per photo with "Couldn't develop frame" and Try again (was the cause of the July rollback)
- Replayed day (clock change or reinstall) overwrites the earlier result via upsert. Server-side block enforcement unconfirmed
- Score forgery accepted for v1, real fix is server-side scoring in an Edge Function before any wide launch
- Launch screen: the colour ring cut from the icon (assets/images/splash-ring.png, made by scripts/make-splash-ring.js, rerun it when the icon changes) on #F3F0E8 light / #10100E dark, then components/LaunchMoment.tsx turns it into a glow of the day's colour. Changing app.json splash settings is native (new build). The app icon itself is unchanged and due for a rework later
- Afterlight redesign (all screens), friend profile, profile photos: shipped by OTA 2026-11-26 (tag ota-2026-11-26-afterlight), delete-account deployed. Dated friend photos (userId/YYYY-MM-DD/slot.jpg) and the thumbnails_delete_own policy are in place; delete-account needs redeploying for dated folders
- Resetting a played day needs every signed-in device cleared first (each device re-uploads a day the server is missing). A proper server-respected reset is a future task
- Unchecked: leaderboard layout on device, short-screen overflow on day-detail and PhotoViewerModal, swipe-to-dismiss vs paging in the photo viewer, 1080px upload end to end
- Players on 1.0.0 still see the old streak ranking
- Supabase free-tier limits are a concern before a bigger launch
- Apple ITMS-90725: from April 2027 uploads must be built with the iOS 27 SDK (Xcode 27), so upgrade the Expo SDK before then (a native change, new store build)
- eas submit --non-interactive needs submit.production.ios.ascAppId (6791673520). Since 1.3.0 it is committed in eas.json, so no temporary edit is needed
- OTAs to old runtimes: use a separate worktree per branch (ota-1.2.0, ota-legacy-1.1.0) with npm ci and a copy of .env. A fresh Windows checkout writes eas.json and .gitignore with CRLF, which changes the fingerprint: convert both to LF in the working copy (do not commit) and check the fingerprint before eas update
- package.json scripts are part of the fingerprint: adding a test to the "test" script changes the runtime. Run new test files by name instead, unless a store build is planned
- Production iOS builds use the EAS image macos-tahoe-26.5-xcode-26.6 (set in eas.json). The SDK 54 default, Xcode 26.0, crashes the Swift compiler on VisionCamera in release ("Global is external, but doesn't have external or weak linkage", build 17 failed 2026-12-06)
- Monetization later means switching DSA status to trader
- CLAUDE.md and NEXT.md in the repo are stale (they wrongly say Expo Go only, server-driven daily color, central 60% sampling, Hard mode, single daily attempt). Replace them with this file

## Backlog (as of 2026-10-13)
1. Remove the "Gamut by Kuboptics" intro (OTA, do first)
2. Remove the welcome screen text under the color (OTA, do first)
3. Rework the all-time score panel and friend profile (cycle badge seal)
4. Instagram share feature
5. Lock screen widget showing the day's color
6. Streak recovery token (sold)
7. Android release
- Done in 1.3.0: Gamut's own camera (VisionCamera 5), replacing the stock iOS camera for Take a photo

## First thing to do in Claude Code
Run a read-only snapshot of the repo (git status, version, runtimeVersion, recent log, the open issues above) and report before changing anything.
