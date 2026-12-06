# Gamut in-app camera: implementation plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the iPhone system camera behind "Take a photo" with Gamut's own camera (real lenses, brightness dial, day's color dot, in-camera Retake/Keep review), testable in a new Gamut Dev build.

**Architecture:** A new full-screen route `app/camera.tsx` built from the look-only spike `app/camera-spike.tsx`, with the stand-in scene swapped for VisionCamera 5's `<Camera>`. Zoom and exposure are Reanimated shared values passed straight to `<Camera zoom exposure>`, driven by react-native-gesture-handler gestures on the UI thread. Pure math lives in `lib/cameraMath.ts` (unit tested); look-only pieces move to `components/camera/`.

**Tech Stack:** Expo SDK 54, RN 0.81.5, react-native-vision-camera 5.2.5 (+ react-native-nitro-modules, react-native-nitro-image), react-native-gesture-handler, expo-media-library, Reanimated 4.1, expo-haptics, AsyncStorage.

**Spec:** `docs/superpowers/specs/2026-12-06-in-app-camera-design.md`. The spike `app/camera-spike.tsx` is the visual and motion reference: every value not restated here (springs, sizes, timings, colors) is copied from it unchanged.

## Global Constraints

- Install packages only with `npx expo install <name>`.
- Never edit `eas.json`.
- Never use em dashes or double hyphens in any text, comment or copy.
- Comment non-obvious code in plain language (Hadrien is learning).
- Every animation passes `reduceMotion: motionReduceMotion`.
- Gradients via `experimental_backgroundImage`, never react-native-svg.
- Camera screen is always dark (`darkColors`), whatever the app theme.
- The only yellow is the tap-to-focus ring `#F2D24A`. No other decorative color besides the day's color.
- No commits. Hadrien commits when he asks.
- Checks: `npx tsc --noEmit` (0 errors), `npx eslint <changed files>` (clean), `node --import tsx --test lib/cameraMath.test.ts lib/cycle.test.ts lib/leaderboard.test.ts` (pass).

## Review Focus

1. Camera permission turned off in Settings while the camera is open: coming back must show "Camera access is off", not a black frame (AppState recheck, Task 4).
2. Phone with fewer lenses (iPhone SE: one back lens; front camera): zoom capsule shows a single "1×" and pinch still works up to the device max (tested in Task 2, `lensButtons`).
3. `capturePhotoToFile` rejects (phone call starts, camera interrupted): stay on the live camera, error haptic, no review, no crash (Task 4).
4. Library permission refused or the "Save photos" switch off: Keep still fills the frame and returns to Today; nothing is written to the library (Task 3, `saveKeptPhoto` never throws).
5. `setSlot` throws on Keep: "Photo not saved" alert, stay in review so Retake or Keep can be tried again, no fly animation (Task 4).

---

### Task 1: Native libraries and config

**Files:**
- Modify: `package.json`, `package-lock.json` (via expo install)
- Modify: `app.json` (plugins)

**Interfaces:**
- Produces: importable `react-native-vision-camera`, `react-native-gesture-handler`, `expo-media-library`.

- [ ] **Step 1:** Run `npx expo install react-native-vision-camera@5.2.5 react-native-nitro-modules react-native-nitro-image react-native-gesture-handler expo-media-library`. Expected: installs without peer errors; `expo-media-library` resolves to 18.2.x, gesture-handler to 2.28.x.
- [ ] **Step 2:** In `app.json` plugins, add after the expo-image-picker entry:
  ```json
  ["expo-media-library", {
    "photosPermission": "Gamut needs your photo library to pick a photo of today's color.",
    "savePhotosPermission": "Gamut saves the photos you keep to your library.",
    "isAccessMediaLocationEnabled": false
  }]
  ```
  (`photosPermission` repeats the image-picker text so neither plugin overwrites the other with a different string.)
- [ ] **Step 3:** Wrap the root in `app/_layout.tsx` with `GestureHandlerRootView` (style `flex: 1`) as the outermost element of `RootLayout`.
- [ ] **Step 4:** Run `npx expo config --type prebuild --json` and check the output contains `NSCameraUsageDescription` "Gamut needs your camera to photograph today's color." and `NSPhotoLibraryAddUsageDescription` "Gamut saves the photos you keep to your library.". Then `npx tsc --noEmit`: 0 errors.

### Task 2: Camera math (pure, tested)

**Files:**
- Create: `lib/cameraMath.ts`
- Test: `lib/cameraMath.test.ts` (node:test + node:assert, like `lib/cycle.test.ts`)

**Interfaces:**
- Produces:
  - `lensButtons(minZoom: number, switchFactors: number[]): number[]`: sorted, unique (after rounding to 1 decimal), starting with `minZoom`.
  - `formatZoom(z: number): string`: moved from the spike unchanged (`.5`, `1`, `2.4`).
  - `EV_LIMIT = 2`, `DETENT = 0.15`: from the spike.
  - `rawToEv(raw: number): number`, `evToRaw(ev: number): number`, `formatEv(ev: number): string`: moved from the spike, keep the `'worklet'` directive.
  - `evRange(minBias: number, maxBias: number): { min: number; max: number }`: device limits clamped to ±`EV_LIMIT`.

- [ ] **Step 1: Write the failing tests**
  ```ts
  test('lensButtons: triple camera', () => assert.deepEqual(lensButtons(0.5, [1, 5]), [0.5, 1, 5]));
  test('lensButtons: dual wide', () => assert.deepEqual(lensButtons(0.5, [1]), [0.5, 1]));
  test('lensButtons: single lens', () => assert.deepEqual(lensButtons(1, []), [1]));
  test('lensButtons: rounds and dedupes', () => assert.deepEqual(lensButtons(0.4999, [1.0001, 3]), [0.5, 1, 3]));
  test('formatZoom', () => { assert.equal(formatZoom(0.5), '.5'); assert.equal(formatZoom(1), '1'); assert.equal(formatZoom(2.44), '2.4'); });
  test('ev round trip', () => { for (const ev of [-2, -0.5, 0, 0.3, 2]) assert.ok(Math.abs(rawToEv(evToRaw(ev)) - ev) < 1e-9); });
  test('ev detent snaps near zero', () => assert.equal(rawToEv(DETENT / 2), 0));
  test('formatEv', () => { assert.equal(formatEv(0), 'EV 0.0'); assert.equal(formatEv(0.3), 'EV +0.3'); assert.equal(formatEv(-1), 'EV -1.0'); });
  test('evRange clamps', () => { assert.deepEqual(evRange(-8, 8), { min: -2, max: 2 }); assert.deepEqual(evRange(-1.5, 1.5), { min: -1.5, max: 1.5 }); });
  ```
  (Check `formatEv` and the detent against the spike's actual output first and use those exact strings if they differ.)
- [ ] **Step 2:** Run `node --import tsx --test lib/cameraMath.test.ts`. Expected: FAIL, module not found.
- [ ] **Step 3:** Implement `lib/cameraMath.ts` (move the spike's functions; write `lensButtons` and `evRange`).
- [ ] **Step 4:** Run the same command. Expected: all pass. Add `lib/cameraMath.test.ts` to the `test` script in `package.json`.

### Task 3: Preferences, library saving, Settings switch

**Files:**
- Create: `lib/cameraPrefs.ts`, `lib/saveKeptPhoto.ts`
- Modify: `app/(tabs)/settings.tsx`

**Interfaces:**
- Produces:
  - `cameraPrefs`: `getGrid(): Promise<boolean>` (default false, key `camera.grid`, same key as the spike), `setGrid(on: boolean)`, `getShowDot()` (default true, key `camera.dot`), `setShowDot(on)`, `getSaveToLibrary()` (default true, key `camera.saveToLibrary`), `setSaveToLibrary(on)`. Values stored as `'on'`/`'off'`; any read error returns the default.
  - `saveKeptPhoto(uri: string): Promise<void>`: if `getSaveToLibrary()` is false, return. Else `MediaLibrary.requestPermissionsAsync(true)` (write only); if not granted, return; else `MediaLibrary.createAssetAsync(uri)`. Catches everything, never throws (a library failure must never block the game).

- [ ] **Step 1:** Implement both files.
- [ ] **Step 2:** In Settings, add a "Save photos to library" row with a `Switch` in the same section style and with the existing `switchColors`, reading `getSaveToLibrary()` on mount and writing `setSaveToLibrary()` on change. Subtitle: "Photos you keep with Gamut's camera". Place it near the other app preferences (read the file to pick the section).
- [ ] **Step 3:** `npx tsc --noEmit` and `npx eslint lib/cameraPrefs.ts lib/saveKeptPhoto.ts "app/(tabs)/settings.tsx"`: clean.

### Task 4: The camera screen

**Files:**
- Create: `components/camera/cameraStyle.ts` (C, ACTIVE, FOCUS_YELLOW, GLASS, LIQUID, SETTLE, PRESS_IN, enterRise, ZOOM_TIMING, VF_RADIUS, FOCUS_BOX, CORNER, LINE, DOT, LOCK_SPREAD, SHUTTER_SIZE, FLASH_OPTIONS)
- Create: `components/camera/Buttons.tsx` (`SpringPress`, `GlassIconButton`, `FlashOption`)
- Create: `components/camera/ZoomSelector.tsx`, `components/camera/ExposureDial.tsx`, `components/camera/FrameProgress.tsx` (with `FlyingShot`), `components/camera/ViewfinderMarks.tsx` (`Corner`, `GridLines`, `FocusRing`), `components/camera/AccessOff.tsx`, `components/camera/ReviewBar.tsx` (Retake/Keep pills and the color card)
- Create: `app/camera.tsx`

**Interfaces:**
- Consumes: Task 2 math, Task 3 prefs and `saveKeptPhoto`, `useRound().setSlot(index, uri)`, `getDailyTarget()`, `nameColor()`.
- Route params: `{ slot: string }` (same as `/preview`).
- `ExposureDial({ evRaw, width, range }: { evRaw: SharedValue<number>; width: number; range: { min: number; max: number } })`
- `FrameProgress` and `FlyingShot` take `photoUri: string | null` instead of the spike's stand-in scene.
- `ReviewBar({ progress, keepProgress, colorName, hex, onRetake, onKeep })`, progress values are `SharedValue<number>`.

- [ ] **Step 1: Move the look-only pieces.** Copy each component from the spike into its file unchanged except: stand-in scenes become `<Image source={{ uri: photoUri }} />` (cover) or nothing; `ExposureDial` replaces its PanResponder with `Gesture.Pan()` from gesture-handler, all logic in worklets (decay with `withDecay`, rubber band at `range` ends, `withSpring(SETTLE)` snap, haptics through `runOnJS(evHaptic)`), double tap via `Gesture.Tap().numberOfTaps(2)` composed with `Gesture.Exclusive`. Tapping the EV reading resets to 0 as in the spike.
- [ ] **Step 2: Camera and devices in `app/camera.tsx`.**
  - `const device = useCameraDevice(front ? 'front' : 'back', { physicalDevices: ['ultra-wide-angle', 'wide-angle', 'telephoto'] })` for back, no filter for front.
  - `const photoOutput = usePhotoOutput({ qualityPrioritization: 'quality', quality: 1 })`.
  - `<Camera ref={cameraRef} style={StyleSheet.absoluteFill} resizeMode="cover" isActive={isActive} device={device} outputs={[photoOutput]} zoom={zoom} exposure={exposure} orientationSource="device" onUIRotationChanged={setUiRotation} onError={...} />` inside the 3:4 viewfinder (`width - 16`, radius 12).
  - `isActive` = screen focused (`useIsFocused`) and AppState `active`.
  - `zoom`: shared value, starts at 1, clamped to `[device.minZoom, min(device.maxZoom, front ? 3 : 10)]`. Lenses: `lensButtons(device.minZoom, device.zoomLensSwitchFactors)` (front: `[1]` if empty).
  - `exposure`: `useDerivedValue(() => device.supportsExposureBias ? rawToEv(evRaw.value) : 0)`, clamped to `evRange(device.minExposureBias, device.maxExposureBias)`. Hide the dial if `!device.supportsExposureBias`.
  - `uiRotation` (degrees) rotates every icon and label (close, flash, dot, grid, flip, zoom labels, EV text) with a 250 ms `withTiming` on `rotate`.
- [ ] **Step 3: Viewfinder gestures** (gesture-handler, replacing the spike's PanResponder; same feel):
  - `Gesture.Tap()`: `cameraRef.current?.focusTo({ x, y }, { modes: ['AE', 'AF'], adaptiveness: 'continuous' })`, yellow ring at the point, closes the flash menu.
  - `Gesture.LongPress().minDuration(500)`: `focusTo(point, { modes: ['AE', 'AF'], adaptiveness: 'locked', autoResetAfter: null })`, medium haptic, corners lock-on, "AE/AF LOCK" badge. Next tap unlocks (normal tap focus).
  - `Gesture.Pinch()`: `zoom.value = clamp(startZoom * scale)` on the UI thread; zoom capsule shows the live value (spike's `tappedLens = null` behaviour).
  - Compose with `Gesture.Race(pinch, Gesture.Exclusive(longPress, tap))`. Disabled while reviewing.
- [ ] **Step 4: Controls** exactly as the spike: lens tap animates `zoom` with `withTiming(lens, ZOOM_TIMING)`; flash button only if `device.hasFlash` (state `'off' | 'on' | 'auto'`, fade menu); dot and grid toggles read and write `cameraPrefs`; flip = flat squeeze then swap `front`, reset zoom to 1 and EV to 0.
- [ ] **Step 5: Shutter and review.**
  - Shutter: blink as the spike, then `const file = await photoOutput.capturePhotoToFile({ flashMode: device.hasFlash ? flash : 'off' }, {})`; `uri = 'file://' + file.filePath`. On reject: `Haptics.notificationAsync(Error)`, stay live.
  - Review: show `<Image source={{ uri }} />` (cover) over the preview inside the viewfinder, fade live controls with `liveStyle`, show `ReviewBar` (spike timings: in 240 ms after 60 ms delay, out 180 ms).
  - Retake: as spike; clear `uri`.
  - Keep: `try { setSlot(slotIndex, uri) } catch { Alert.alert('Photo not saved', "That photo couldn't be saved. Try again."); return; }`, then `saveKeptPhoto(uri)` (not awaited), fade the bar, fly the real photo into the pane, pane pop and light haptic, after 450 ms `router.replace('/')`.
  - Invalid `slot` param: same guard as `app/preview.tsx` (alert, back to Today).
  - Close (X): `router.replace({ pathname: '/capture', params: { slot } })`, back to Add a photo, like cancelling the system camera today. The stack stays Today then one round screen.
- [ ] **Step 6: Camera access and closing.** Read `ImagePicker.getCameraPermissionsAsync()` on mount and on every AppState `active` (as the spike does); status `'denied'` or `'restricted'` shows `AccessOff` (Open Settings via `Linking.openSettings()`), hides controls and does not mount `<Camera>`.
- [ ] **Step 7:** `npx tsc --noEmit`, `npx eslint app/camera.tsx components/camera`: clean.

### Task 5: Wire it in, remove the spike

**Files:**
- Modify: `app/capture.tsx`
- Delete: `app/camera-spike.tsx`

- [ ] **Step 1:** In `handleTakePhoto`, delete the `__DEV__` spike redirect. Keep the existing `ImagePicker.requestCameraPermissionsAsync()` check (same iOS permission, unchanged prompt), then `router.replace({ pathname: '/camera', params: { slot } })` instead of `launchCameraAsync`. Update the component's top comment (it no longer uses the system camera). Library path unchanged.
- [ ] **Step 2:** Delete `app/camera-spike.tsx`. `grep -rn "camera-spike" app components lib` returns nothing.
- [ ] **Step 3:** Run all Global Constraints checks: tsc 0 errors, lint clean, tests pass.

### Task 6: Gamut Dev build and phone test

- [ ] **Step 1:** Run `npx eas-cli build --profile development --platform ios` (cloud, about 20 to 40 minutes). If it fails on VisionCamera 5 or Nitro, report the error and stop: the fallback (VisionCamera 4.7.3) is a design change to bring back to Hadrien.
- [ ] **Step 2:** Hadrien installs the build from the EAS link, runs `npx expo start --dev-client`, and checks on the phone:
  1. Take a photo opens Gamut's camera, live picture, dot in the square.
  2. Zoom buttons match the phone's lenses; tap glides, pinch works.
  3. Dial changes brightness; snaps at 0; double tap resets.
  4. Tap focus ring; long press shows AE/AF LOCK.
  5. Flash AUTO/ON/OFF fires correctly; front camera has no flash button.
  6. Turn the phone sideways: icons turn upright.
  7. Shutter, review with color card; Retake returns live; Keep flies into the pane and lands on Today with the photo in its slot.
  8. Photo appears in the iPhone Photos app; with the Settings switch off, it does not.
  9. Turn camera access off in iPhone Settings, come back: "Camera access is off".
  10. Play a full round to the result screen (scoring path unchanged).
