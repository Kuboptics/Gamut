# Gamut in-app camera: design

Date: 2026-12-06. Ships in a new store build, Gamut 1.3.0.

## Why

Today "Take a photo" opens the iPhone's own camera. Hadrien wants Gamut's own camera so players can:
- pick the phone's real lenses (0.5x, 1x, 2x, 5x, whatever the phone has),
- set brightness on screen before shooting,
- see the day's color as a small dot in the middle of the frame, to hold it up against the subject.

It should feel like part of Gamut, not a system sheet, while keeping everything the system camera does today.

## Goals

- A full-screen Gamut camera opened by "Take a photo" on the Add a photo screen (`app/capture.tsx`).
- Feature parity with the iPhone camera Gamut opens today: flash auto/on/off, front/back flip, per-lens zoom buttons plus pinch, tap to focus and expose, long press to lock focus and exposure (AE/AF lock).
- Brightness (exposure) dial on screen.
- Day's color dot inside the fixed focus square, switchable, on by default, remembered.
- Photos taken with the Gamut camera are also saved to the phone's photo library.

## Non-goals (rejected, do not re-propose)

- Live match readout or any score preview before the shot. The surprise of the grade is part of the game.
- Library access inside the camera. "Take a photo" and "Choose from library" stay two separate choices.
- First-time hints or tips.
- VoiceOver work.
- A compare panel or color chip button, a long press for a test backdrop.

## Anti-goals

- Worse photo quality than the system camera.
- A camera that feels laggy: the dial, zoom and pinch must track the finger.
- Breaking the existing scoring path (`app/preview.tsx`, `app/summary.tsx`). The camera only hands over a photo file, like `launchCameraAsync` does now.

## Constraints

- Expo SDK 54, React Native 0.81.5, new architecture (the SDK 54 default). Dev builds via "Gamut Dev" (`APP_VARIANT=development`).
- New native libraries mean a new runtime (fingerprint). 1.2.0 and 1.1.0 players keep the system camera until they update the app. OTAs to those runtimes keep working from their own branches, but code that imports the new libraries must not be published to them.
- `eas.json` stays untouched (part of the fingerprint, LF line endings).
- Gradients through `experimental_backgroundImage`, not SVG.
- Every animation respects Reduce Motion (`motionReduceMotion`).

## Approaches considered

1. **VisionCamera 5 (chosen).** Native camera library built on Nitro modules. Gives the phone's real lens switch points (`device.zoomLensSwitchFactors`), exposure bias with real limits (`minExposureBias`, `maxExposureBias`), flash, focus and exposure points, smooth native zoom animation. Needs `react-native-nitro-modules` and `react-native-nitro-image`. No Expo config plugin, so the camera permission text comes from the existing expo-image-picker plugin entry in `app.json` (`NSCameraUsageDescription`, "Gamut needs your camera to photograph today's color."). Compatibility with RN 0.81 is not confirmed by its own docs; a companion library built for v5 lists Expo 54 as supported. The first dev build is the real test.
2. **VisionCamera 4.7 (fallback).** Older, widely used on SDK 54, has an Expo plugin. Lacks the lens switch list, so zoom buttons would come from our own table of iPhone models. Used only if v5 fails to build.
3. **expo-camera (ruled out).** No native exposure control on iOS (`exposureCompensation` is web only), so no brightness dial.

## How it looks and moves

Everything below was settled in the look-only spike (`app/camera-spike.tsx`) and is carried over as is. The spike is the visual reference.

### Layout (portrait)
- Background `darkColors.background` (#10100E) whatever the app theme: a camera is always dark.
- **Top bar:** close button left; flash button and dot toggle right; frame progress centered (three small glass panes plus "01 / 03" in Space Mono, the current pane highlighted).
- **Viewfinder:** width minus 16 px, 3:4, corners radius 12, hairline edge. The live camera image fills it.
- **Inside the viewfinder:** white focus corners, 104 px square, 18 px arms, 1 px lines, fixed in the center (they never move). The day's color dot, 14 px, in the middle of that square. Optional thirds grid.
- **Bottom:** zoom capsule (glass, sliding bead), exposure dial, then the shutter row: grid button left, shutter (76 px, 2 px ring, 62 px disc) center, flip button right.
- Glass style: hairline `rgba(255,255,255,0.14)`, sheen `linear-gradient(to bottom right, rgba(255,255,255,0.11), rgba(255,255,255,0.025))`.
- Entrance: controls rise in (`FadeInDown` 360 ms, staggered).

### Controls
- **Zoom:** one button per real lens of the current camera. Tapping a button glides the zoom there (native zoom animation, about 450 ms) while the bead slides with a slight pop; the label jumps straight to the new value, no counting. Pinch on the viewfinder zooms freely between the phone's min and max (capped at 10x back, 3x front); while pinching, the bead shows the live value.
- **Exposure dial:** range is the device's own limits, capped at ±2 EV. Drag with momentum, rubber band at the ends, soft snap at 0 (detent), double-tap the dial or tap the EV reading to reset to 0. A light haptic on each tick and at 0.
- **Tap the viewfinder:** sets focus and exposure at that point; a yellow ring (#F2D24A, the only yellow) appears there and fades after 900 ms. The white corners stay centered.
- **Long press (500 ms):** locks focus and exposure; the corners slide in a little ("lock-on") and the ring stays. Another tap unlocks.
- **Flash:** button opens a small AUTO / ON / OFF menu that fades in and out (160 ms / 140 ms). Hidden when the current camera has no hardware flash, so the front camera has none (the iPhone camera's screen flash for selfies is left out, my call).
- **Dot toggle:** shows or hides the day's color dot. On by default, remembered.
- **Grid:** thirds grid, off by default, remembered.
- **Flip:** flat squeeze and dim of the viewfinder (no 3D rotate, it made the corners blink), then the other camera.
- **Shutter:** short dim blink, then the photo freezes in the viewfinder (review, below).

### Review inside the camera (chosen over going to the Preview screen)
Today the player confirms twice: the iPhone's "Retake / Use Photo", then Gamut's Preview screen. With Gamut's camera there is one review, inside the camera:
- After the shutter, the photo stays frozen in the viewfinder. Everything live fades out (zoom, dial, shutter row, flash and dot buttons, centre square, grid, focus ring). The frozen photo ignores touches. The close button stays (closing throws the shot away).
- **Retake** (glass pill) and **Keep** (solid off-white pill) fade and rise in exactly where the shutter row was, so nothing else moves.
- **Today's color card** fades in where the zoom and dial were: a small 3:4 pane of the color (42 x 56, hairline glass edge), its name in Inter 24, the hex in Space Mono 12, muted. Centred.
- **Retake:** buttons and card fade out, the live camera is back at once, zoom and brightness kept. Nothing is saved.
- **Keep:** buttons and card fade, the shot flies into its frame pane (420 ms), the pane pops with a haptic, a short beat (about 450 ms), then back to Today. Keep does what the Preview screen's Keep does now: `setSlot(slot, uri)` from `RoundContext`, with the same "Photo not saved" alert if it fails, then `router.replace('/')`.
- The Preview screen (`app/preview.tsx`) stays as it is, for photos chosen from the library.

### Icons rotate with the phone
The screen stays portrait. When the phone is turned sideways, the icons and labels (close, flash, dot, grid, flip, zoom labels, EV reading) rotate to stay upright, like the iPhone camera. VisionCamera reports this itself (`orientationSource="device"` and `onUIRotationChanged`, the degrees to turn the controls), so no extra sensor library. The photo is saved the right way up by the same setting.

### Camera access is off
If camera permission is denied, the viewfinder shows a glass camera icon, "Camera access is off", one line of text and an "Open Settings" button. Controls are hidden. Permission is checked again when the app comes back to the foreground. First time: the system permission prompt, as today.

## Saving to the photo library

- Every photo kept with the Gamut camera is saved to the phone's library when Keep is tapped, full quality. Retaken shots are not saved.
- Uses `expo-media-library`, asking only for "add photos" permission (no reading the library). iOS does not let add-only apps create albums, so the photos go into Recents, not a "Gamut" album. An album would need full library access, a heavier permission prompt, which is not worth it.
- New switch in Settings: "Save photos to library", on by default. If library permission is refused, the shot still goes to the game; nothing else happens.
- Photos chosen from the library are not saved again.
- Needs a new `app.json` text for the add-only permission (`NSPhotoLibraryAddUsageDescription`), via the expo-media-library plugin.

## Libraries to add (all native, all need the new build)

| Library | Why |
|---|---|
| `react-native-vision-camera` 5.2.5 | The camera itself: lenses, exposure, flash, focus. |
| `react-native-nitro-modules`, `react-native-nitro-image` | Required by VisionCamera 5. |
| `expo-media-library` | Save shots to the photo library. |
| `react-native-gesture-handler` | Runs the dial, pinch and taps on the native side so they track the finger smoothly. The spike used PanResponder, which runs on the JavaScript thread. Added now because adding it later would need yet another build. |

## Files

- New `app/camera.tsx`: the real camera screen, built from the spike.
- Small components split out where it helps reading (dial, zoom capsule, frame progress), in `components/camera/`.
- `app/capture.tsx`: "Take a photo" asks for camera permission as today, then opens `/camera` (replace, so the stack stays short) instead of `launchCameraAsync`. Library path unchanged.
- `app/(tabs)/settings.tsx`: the "Save photos to library" switch.
- `app.json`: version 1.3.0, expo-media-library plugin with the add-only permission text.
- Remove `app/camera-spike.tsx` and the `__DEV__` redirect in `app/capture.tsx`.

## Shipping

1. Dev build first: EAS development profile ("Gamut Dev"), cloud build, about 20 to 40 minutes. Test on the phone with `npx expo start --dev-client`.
2. When it feels right: store build 1.3.0 with `eas build` plus `eas submit`, App Store review.
3. Until 1.3.0 is live, OTAs for 1.2.0 must come from a branch without the camera code.

## Left to the builder

- Exact component split and file names under `components/camera/`.
- How the dial and pinch are wired in gesture-handler, as long as they feel at least as good as the spike.
- Photo format settings in VisionCamera (aim: same quality as `launchCameraAsync` with `quality: 1`).
- Zoom buttons are the phone's real lenses only: `[device.minZoom, ...device.zoomLensSwitchFactors]` (VisionCamera gives these in the same numbers the iPhone camera shows, 0.5, 1, 3...). No extra digital 2x button; pinch reaches it. My call, since Gamut cannot reliably tell which phones have the 48 MP sensor the iPhone camera uses for its 2x.
- The camera session keeps running during review (the frozen photo is drawn over it), so Retake is instant.
