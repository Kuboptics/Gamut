# Xcode 27 Upgrade (Gamut 1.5.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build Gamut with Xcode 27 so Apple keeps accepting new versions from April 2027, with nothing changed for players.

**Architecture:** Move from Expo SDK 54 to 58, one SDK at a time, on a separate branch. A throwaway build comes first, to prove the camera works on the new system before the real work starts. It ships as its own store version, 1.5.0, with no new features mixed in.

**Tech Stack:** Expo SDK 58 (58.1.5 today), React Native 0.88.2, React 19.3.0, Xcode 27.1 on EAS Build, iOS 16.4 or later.

**Spec:** Apple's ITMS-90725 email on build 20 (uploads need the iOS 27 SDK from April 2027) and the "Facts" section below. There is no separate design doc.

**Status:** Task 1 (trial build) passed on 2026-12-26. Task 2 (update banner) is published; its Step 5 (the push notification) is still to decide. Next is Task 3, after 1.4.1 is live. The real app has not been changed.

## Dates

| When | What |
|---|---|
| Now | Wait until 1.4.1 is live |
| January 2027 | Task 1 (trial build) |
| By 28 February | Go or no-go if the camera is still blocked (see Task 1) |
| By mid March | 1.5.0 submitted |
| April 2027 | Apple's deadline. The exact day was not on Apple's requirements page on 2026-12-26: check it again at the start |

Missing the deadline does not remove Gamut from the store. It only blocks new versions. Quick updates (OTA) keep working.

## Global Constraints

- No new features, redesign or color change in this version.
- `assets/dailyColorTable.json` and `CYCLE_ANCHOR` must not change by a single byte.
- The app is dark only. Never build or test light variants.
- Apple's glass must never sit inside something that fades (`components/GlassSurface.tsx`).
- Commit by explicit path only. Never `git add .`
- `eas.json` stays LF. Changing it changes the runtime.
- Use `npx expo install`, never plain `npm install`, for libraries Expo manages.
- `.npmrc` has `legacy-peer-deps=true`, which hides version conflicts. A quiet install proves nothing: run `npx expo-doctor` every time.
- 1.4.x must stay updatable by OTA during the whole upgrade.

## Facts (checked 2026-12-26)

- SDK 58 is stable (npm: 2026-09-29, announced 2026-10-15) and made for iOS 27. SDK 59 is in beta, stable expected early January. **Decision: target 58**, which has had months of fixes. Do not jump to 59 in this project.
- SDK 57 can use Xcode 27 only with an extra setting (`ios.enableSceneSupport`, expo 57.0.23 or later). That is the fallback. Nothing found says SDK 54 can.
- EAS image for SDK 58: `macos-tahoe-26.6-xcode-27.1`. Production is pinned today to `macos-tahoe-26.5-xcode-26.6`.
- SDK 56 and later need iOS 16.4. Players on older iOS stay on 1.4.1 for good. It keeps working and can still get OTAs.
- iOS 27 needs the "scene life cycle" (a new way for iOS to start apps). SDK 58 adds it. Gamut has no `ios` folder of its own, so there is nothing to change by hand.

### Libraries

| Library | Now | SDK 58 | Risk |
|---|---|---|---|
| react-native-vision-camera | 5.2.5 | not managed by Expo, 5.2.5 is the newest | **High.** Its release notes do not mention RN 0.88 or Xcode 27 |
| nitro-modules / nitro-image | 0.37.2 / 0.15.2 | not managed, already newest | **High.** Only Nitro's nightly notes mention RN 0.88 |
| react-native-share | 12.3.1 | not managed, no release since May 2026 | Medium. Instagram Stories |
| react-native-view-shot | 4.0.3 | 6.1.1 | Medium. Two major versions, makes the share card |
| expo-glass-effect | 0.1.10 | 58.0.6 | Medium. Open bug expo/expo 56020: glass keeps its light look after a switch to dark with 6 or more glass views |
| expo-router | 6.0.24 | 58.1.2 | Medium. Tabs and navigation imports change |
| expo-image-manipulator, webview | 14.0.8, 13.15.0 | 58.0.16, 14.0.1 | Medium. Both are in the scoring path |
| gesture-handler | 2.28 | 3.3 | Medium. Camera pinch, tap, hold and dial |
| reanimated / worklets | 4.1 / 0.5.1 | 4.7.1 / 0.13.3 | Medium. All animation |
| async-storage | 2.2.0 | 2.2.0 | None. Saved rounds and streaks keep the same storage |
| Other Expo libraries, svg, screens, safe-area, datetimepicker | | managed by Expo | Low |

### Gamut code known to need changes

| Where | Why |
|---|---|
| `context/RoundContext.tsx:89` | `File.copy()` stops waiting for the copy to finish from SDK 56. Must become `copySync`, or a banked photo can be missing |
| 8 files importing `@react-navigation/*` (camera, `app/_layout`, tabs layout, friends, settings, friend/[id], friends/manage, `AvatarBorder`) plus `hooks/useCycleResults.ts` | expo-router replaces these imports in SDK 56. Expo has an automatic converter |
| `app/(tabs)/_layout.tsx` | `expo-router/unstable-native-tabs` becomes `expo-router/native-tabs`. Its unused `TabBarButton` can go, with its import |
| 25 files using `@expo/vector-icons` | No longer included with Expo from SDK 56. Must be added to `package.json` |
| `app.json` | `userInterfaceStyle` becomes `"dark"` (already planned for the next native build, and it avoids the light glass bug) |
| `lib/appStoreVersion.ts`, `hooks/useStoreUpdate.ts` | The "Update available" banner would show to players whose iOS is too old to install 1.5.0 |

## Review Focus

1. A player updates over 1.4.1 mid-round: photos, streak, history and sign-in must all survive. (Task 6)
2. The same photo must get the same score as before. (Tasks 1 and 6)
3. A player on iOS below 16.4 must not be told to install an update they can't have. (Task 2)
4. Tapping a notification while Gamut is fully closed must still open the right place, since iOS 27 changes how apps start. (Task 6)
5. Coming back from Instagram or the camera must not leave a black or frozen screen. (Task 6)

## Trial results (Task 1, 2026-12-26)

Build e8663773 (Expo 58.1.5, Xcode 27.1, iOS 27.1 SDK confirmed in the log). Branches `trial-xcode-27` and `trial-baseline`, on this computer only, never to be merged.

- **Builds:** yes, first try, with VisionCamera 5.2.5, Nitro 0.37.2 and react-native-share 12.3.1 unchanged.
- **On Hadrien's iPhone:** camera, return to camera, glass, tabs and Instagram reported working.
- **Scores:** 24 comparisons (6 photos, 4 colors): 13 identical, 9 off by 1, 2 off by 2. Net change is -1 over all 24, so no drift up or down. This missed the original limit of 1.
- **Likely cause:** `expo-image-manipulator` now opens photos directly instead of through React Native's image loader. Its resize code is the same. Read from the source, not proven on the phone. Gamut's scoring code did not change.
- **Decision (Hadrien, 2026-12-26):** differences of up to 2 points are accepted. **Trial passed.** The scoring stays as it is.

Found by the trial, to add to Task 4:
- `StyleSheet.absoluteFillObject` was removed (16 files). It breaks layouts without an error. Use `StyleSheet.absoluteFill`.
- The `@react-navigation/native` imports become `expo-router/react-navigation`. Changing the import was enough.
- Tabs: `NativeTabs.Trigger.Icon` and `NativeTabs.Trigger.Label`. `selectedColor` still works.
- TypeScript 6.0 and `@types/react` 19.3 are expected. TypeScript 6 also needs `@types/node` for the test files.
- About 30 stricter type errors in app code, mostly `useRef<View>` and animated styles. They do not stop the app running.

---

### Task 1: Prove the camera works (throwaway build)

**Files:** none kept. Branch `trial-xcode-27` in its own worktree, never merged.

**Produces:** a go or no-go, and a reference set of 6 scored photos.

- [x] **Step 1:** Recheck Apple's date, the EAS image list, and the newest VisionCamera, Nitro and react-native-share releases. Update "Facts".
- [x] **Step 2: Record today's scores.** Choose 6 photos in the phone's library: bright, dark, one plain color, busy, a portrait and a landscape. With Gamut Dev on today's code, score each against the same target. Write down photo, target hex and score.
- [x] **Step 3:** On the trial branch run `npx expo install expo@^58.0.0 --fix`, then `npx expo-doctor`. Fix only what stops it building.
- [x] **Step 4:** Set the image `macos-tahoe-26.6-xcode-27.1` on the `development` profile and run `npx eas-cli build --profile development --platform ios`. Expected: build finishes, and the log says Xcode 27.1.
- [x] **Step 5: On the phone**, check only: app opens, camera shows a live picture, a photo saves, zoom and exposure work, glass draws, Instagram Stories opens with the sticker, the 6 photos score the same (limit was 1 point, later set to 2).
- [x] **Step 6: Decide.**
  - All pass: go to Task 2.
  - VisionCamera or Nitro fails: look for a fix or newer release and retry every two weeks, until 28 February.
  - Still failing on 28 February: try the fallback, SDK 57 with `ios.enableSceneSupport` and an Xcode 27 image. If the camera fails there too, stop and ask Hadrien.
  - react-native-share fails: ask Hadrien. Nothing else depends on it.
  - Scores differ by more than 2: find which library changed before continuing. Do not adjust the scoring formula to hide it.

### Task 2: Protect players staying on 1.4.x (small OTA, before the upgrade)

**Files:**
- Modify: `lib/appStoreVersion.ts`, `hooks/useStoreUpdate.ts`
- Test: `lib/appStoreVersion.test.ts`

**Interfaces:**
- Produces: `fetchStoreVersion(): Promise<{ version: string; minimumOs: string | null } | null>` and `canInstall(minimumOs: string | null, phoneOs: string): boolean`

- [x] **Step 1: Write the failing tests**

```ts
test('canInstall: the phone must meet the minimum iOS', () => {
  assert.equal(canInstall('16.4', '15.8.3'), false);
  assert.equal(canInstall('16.4', '16.4'), true);
  assert.equal(canInstall('16.4', '26.1'), true);
  assert.equal(canInstall(null, '15.8'), true); // Apple didn't say: behave as today
});
```

- [x] **Step 2:** Run `node --import tsx --test lib/appStoreVersion.test.ts`. Expected: FAIL, `canInstall` missing.
- [x] **Step 3:** Add `canInstall` using the existing `isNewerVersion`. Read `minimumOsVersion` from Apple's lookup answer. Show the banner only when the version is newer and `canInstall` is true, using `Platform.Version` as the phone's iOS.
- [x] **Step 4:** Run the test again. Expected: PASS.
- [ ] **Step 5:** The "Update available" notification is sent automatically by the Edge Function `notify-app-update` (every 15 minutes), and it does not know each phone's iOS version. Before 1.5.0 goes live, decide with Hadrien: pause it for this release (`select cron.unschedule('notify-app-update');`, then schedule it again) or let it go to everyone.
- [x] **Step 6:** Done 2026-12-26, published to all four live runtimes. Original step: ship by the normal OTA steps in `CLAUDE.md` to every live runtime at least a week before 1.5.0.

### Task 3: Keep a way to update 1.4.x

**Files:** none changed.

- [ ] **Step 1:** Tag the last commit before the upgrade and push a branch `ota-1.4` from it, as was done for `ota-1.3.0`.
- [ ] **Step 2:** From `ota-1.4`, compute the fingerprint. Expected: `58b46a1883197948e4bf2c62c225872dbeaf3883`.
- [ ] **Step 3:** Create the working branch `xcode-27` in a new worktree. All later tasks happen there.

### Task 4: Upgrade one SDK at a time (55, 56, 57, 58)

**Files:** `package.json`, `package-lock.json`, and the files in "Gamut code known to need changes".

Do these steps for each SDK, with one commit per SDK, so a problem points at one jump:

- [ ] **Step 1:** Read that SDK's changelog and expo-router migration guide.
- [ ] **Step 2:** `npx expo install expo@^<SDK>.0.0 --fix`, then `npx expo-doctor`. Expected: no failed checks, or each one written down with its reason.
- [ ] **Step 3:** Make the code changes:
  - **55:** add `--environment production` to the OTA command in `CLAUDE.md` (now required). Follow the native tabs guide for `Icon` and `Label`.
  - **56:** `npx expo install @expo/vector-icons`. Run Expo's converter `sdk-56-expo-router-react-navigation-replace`. Change `source.copy(destination)` to `source.copySync(destination)`.
  - **57:** no breaking changes listed.
  - **58:** `expo-router/native-tabs`. Fix type errors from React Native's stricter types. Check `experimental_backgroundImage` still draws the gradients, and that `Gesture.*` and `runOnJS` still work. Replace them only if removed.
- [ ] **Step 4:** Run all checks. Expected: 0 TypeScript errors, 0 lint errors, every test passing.

```bash
npx tsc --noEmit
npm run lint
npm test
node --import tsx --test lib/*.test.ts
npx expo export --platform ios --output-dir <a scratch folder>
git diff --exit-code ota-1.4 -- assets/dailyColorTable.json
```

- [ ] **Step 5:** Commit that SDK by explicit path.

### Task 5: Native settings and version

**Files:** `app.json`, `eas.json`, `fingerprint.config.js`

- [ ] **Step 1:** `app.json`: version `1.5.0`, `userInterfaceStyle` `"dark"`. Keep `Appearance.setColorScheme('dark')`.
- [ ] **Step 2:** `eas.json`: image `macos-tahoe-26.6-xcode-27.1` on development, preview and production, so tests and the store use the same Xcode.
- [ ] **Step 3:** SDK 58 changes how the fingerprint is made. Confirm both skips in `fingerprint.config.js` still exist, then prove they work: compute the fingerprint, change only the version, compute again. Expected: identical. Undo the version change.
- [ ] **Step 4:** Commit. Do not touch `eas.json` again before release.

### Task 6: Full test on the phone

Build Gamut Dev and a preview build. Test on Hadrien's iPhone, plus one phone still on iOS 26 and the oldest iOS available from friends. Any failure in A or B blocks the release.

**A. Updating over the store version**
- [ ] Install 1.4.1 from the store, sign in, take 2 of 3 photos, and leave the round open.
- [ ] Install 1.5.0 over it with TestFlight. Expected: still signed in, both photos there, streak, history, medals and borders unchanged. Finish and submit the round.
- [ ] Delete the app and install 1.5.0 fresh. Expected: sign-in, permissions and first round all work.

**B. The round**
- [ ] The 6 reference photos score within 2 points of the "before" scores (`docs/trial-scores.md` on branch `trial-xcode-27`): pizza 51 74 15 0, cheesecakes 65 76 19 3, roast 31 81 16 0, purple shelf 51 18 15 38, Lipton 33 80 37 40, Cupper 49 18 82 0 (red `#D64545`, yellow `#D6B545`, green `#45B56B`, blue `#4568D6`).
- [ ] A full round with the camera, and one with library photos.
- [ ] Retake a slot, close the app fully mid-round, reopen, submit.
- [ ] Today's color matches a phone on 1.4.1, on the day of the test.

**C. Camera**
- [ ] Zoom by pinch and by buttons, tap to focus, hold, exposure dial, front and back camera.
- [ ] Shutter: fade, corners, timer, scan line, haptic tick, corners back on Retake.
- [ ] Leave to another app and come back, lock and unlock, take a call. Expected: live picture returns.

**D. Look and speed**
- [ ] Glass on every screen that has it, from the first frame, always the dark look. Switch the phone between light and dark with Gamut open.
- [ ] Tab icons keep their own colors, tab switches are instant, no header appears on any screen.
- [ ] Launch screen, gradients, avatar borders and the cycle results moment.
- [ ] Compare `components/FpsMeter.tsx` with 1.4.1 on Today, Friends, the camera and the results moment. Expected: no visible drop.

**E. Everything around the round**
- [ ] Share card: Instagram Stories with the sticker, Link button, save to photos, normal share sheet.
- [ ] Notifications: allow, daily reminder, a friend's notification, and tapping one with the app open, in the background, and fully closed.
- [ ] Friends: add by code, accept, view a friend, thumbnails, block, report.
- [ ] Profile photo change, reminder time picker, sign out, sign in, delete a test account.
- [ ] Airplane mode: play a round, reconnect, check it syncs.

**F. Updates**
- [ ] Publish a small visible test change to the `preview` channel. Expected: it shows on the first launch, and Settings shows the update id.

### Task 7: Release 1.5.0

- [ ] **Step 1:** Fresh-eyes review of the whole branch. Fix anything serious and retest that part.
- [ ] **Step 2:** `npx eas-cli build --profile production --platform ios`. Expected: the log says Xcode 27, and the runtime is new.
- [ ] **Step 3:** Submit to TestFlight. Hadrien and a few friends play at least 3 days. Expected: no ITMS-90725 email for this build.
- [ ] **Step 4:** Hadrien approves the store text and the submission.
- [ ] **Step 5:** Release in phases over 7 days (recommended for this version only). It can be paused if something breaks. Watch crashes in App Store Connect daily.
- [ ] **Step 6:** Merge, tag, and record in `CLAUDE.md`: version, build, runtime, SDK 58, iOS 16.4 minimum, the `ota-1.4` branch, and the new OTA command.

## If something goes wrong

- **Before release:** nothing is lost. 1.4.1 stays live, and `ota-1.4` can still update it.
- **Bug in our code after release:** fix by OTA to the 1.5.0 runtime.
- **Crash in native code after release:** pause the phased release, then submit 1.5.1. Apple does not let you go back to an older version. Before the April deadline, 1.5.1 could be rebuilt from `ota-1.4`. After it, that way is closed. This is the main reason to finish by mid March.

## Decisions for Hadrien

1. Phased release over 7 days for 1.5.0 (recommended), or everyone at once like 1.4.1.
2. Dropping iOS below 16.4 for new versions. Expo gives no choice from SDK 56 on. Check in App Store Connect how many players it affects.
3. Whether to skip the "Update available" notification for 1.5.0 (Task 2, Step 5).
