# Share Card as a Sticker Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Share a played day as a small floating card (Instagram sticker) instead of a fullscreen image, with a Gamut + App Store footer and an easy-to-paste link.

**Architecture:** `ShareCard` shrinks to a 320 x 480 pt card. Two off-screen wrappers capture it: `ShareSticker` (card plus transparent shadow margin, sent to Instagram as `stickerImage`) and `ShareSheetImage` (card on a 4:5 tinted backdrop, sent to the share sheet). `ShareActions` gets a third "Link" button and copies the link by itself when the player returns from a Story share.

**Tech Stack:** Expo SDK 54, React Native 0.81 (new architecture), react-native-share 12.3.1, react-native-view-shot 4.0.3, react-native-svg 15.12.1, expo-clipboard 8. Tests: `node --import tsx --test`.

**Spec:** `docs/superpowers/specs/2026-12-17-share-card-sticker-design.md` (mockup: `docs/mockups/share-card-sticker.html`)

## Global Constraints

- OTA only: do not add packages, do not edit app.json, app.config.js, eas.json, metro config, or package.json (its `scripts` are part of the runtime fingerprint). Run new test files by name.
- Card is always drawn in `darkColors` (constants/theme.ts).
- The App Store badge is Apple's artwork, unmodified: only `style="fill: X"` attributes may be rewritten to `fill="X"` so react-native-svg reads them.
- Footer text exactly: `GAMUT · DAILY COLOR HUNT`.
- Copied link is `sharePageLink(hex, score)` from lib/shareResult.ts.
- Comment non-obvious code for beginners (project rule).

## Review Focus

1. A day with no photos on this phone (`photoUris` empty): the swatch takes the photo row's space and the footer still sits at the bottom. Phone check in Task 5.
2. A very light or very dark day color: the Story gradient stays dark and the card edge stays visible. Pinned in Task 1 tests (`#FFFFFF`, `#000000`).
3. Instagram not installed or Story cancelled: no automatic copy happens unless Instagram actually opened (pending flag set only after `shareSingle` resolves). Phone check in Task 5.
4. Returning to Gamut later for an unrelated reason: the automatic copy happens once, on the first return after a Story share, then the flag is cleared. Phone check in Task 5.
5. Lowercase hex in history (`#c8643c`): the link and colors still come out right. Pinned in Task 1 tests.

---

### Task 1: Story background colors helper

**Files:**
- Create: `lib/shareColors.ts`
- Test: `lib/shareColors.test.ts`
- Modify: `lib/shareResult.ts` (remove its private `dimmed`, use the helper)

**Interfaces:**
- Produces: `storyBackground(hex: string): { top: string; bottom: string }` — each channel of the day color times 0.35 (top) and 0.15 (bottom), rounded, as lowercase `#rrggbb`.

- [ ] **Step 1: Write the failing tests** in `lib/shareColors.test.ts` (node:test + node:assert/strict, like lib/appStoreVersion.test.ts):

```ts
test('storyBackground: day color dimmed on top, darker at the bottom', () => {
  assert.deepEqual(storyBackground('#C8643C'), { top: '#462315', bottom: '#1e0f09' });
});
test('storyBackground: white stays a dark gray', () => {
  assert.deepEqual(storyBackground('#FFFFFF'), { top: '#595959', bottom: '#262626' });
});
test('storyBackground: black stays black', () => {
  assert.deepEqual(storyBackground('#000000'), { top: '#000000', bottom: '#000000' });
});
test('storyBackground: lowercase hex works the same', () => {
  assert.deepEqual(storyBackground('#c8643c'), storyBackground('#C8643C'));
});
```
(`#C8643C` top: 200×0.35=70, 100×0.35=35, 60×0.35=21 → `#462315`; bottom: 30, 15, 9 → `#1e0f09`.)

- [ ] **Step 2: Run** `node --import tsx --test lib/shareColors.test.ts` — expect FAIL (module not found).
- [ ] **Step 3: Implement** `storyBackground` in `lib/shareColors.ts`; in `lib/shareResult.ts` delete `dimmed` and import the helper.
- [ ] **Step 4: Run** the same command — expect 4 passing. Also `npx tsc --noEmit` — no errors.
- [ ] **Step 5: Commit** `Share: Story background colors helper`.

### Task 2: App Store badge component

**Files:**
- Create: `components/AppStoreBadge.tsx`

**Interfaces:**
- Produces: `AppStoreBadge({ height }: { height: number })` — renders Apple's black "Download on the App Store" badge with `SvgXml` from react-native-svg, width = height × 119.66407 / 40.

- [ ] **Step 1:** Copy the SVG from `C:\Users\Hadrien\AppData\Local\Temp\claude\s\663784983779\scratchpad\badge-dl\badge.svg` (Apple's file, 10 804 bytes, viewBox `0 0 119.66407 40`) into a `const BADGE_XML` string, rewriting only `style="fill: #a6a6a6"` → `fill="#a6a6a6"` and `style="fill: #fff"` → `fill="#fff"`, and dropping the `<title>`. Comment where it came from and that Apple's rules forbid altering it.
- [ ] **Step 2: Run** `npx tsc --noEmit` — no errors.
- [ ] **Step 3: Commit** `Share: Apple's App Store badge`.

### Task 3: Smaller card, sticker and 4:5 wrappers

**Files:**
- Modify: `components/ShareCard.tsx`
- Create: `components/ShareFrames.tsx`

**Interfaces:**
- Consumes: `AppStoreBadge` (Task 2).
- Produces (ShareCard.tsx): `SHARE_CARD_WIDTH = 320`, `SHARE_CARD_HEIGHT = 480`, `ShareCard` (same props as today, no ref needed any more).
- Produces (ShareFrames.tsx):
  - `STICKER_MARGIN = 24`; `ShareSticker = forwardRef<View, ShareCardProps>` — a transparent view of (320 + 2×24) × (480 + 2×24) pt with the card centered and its shadow inside the margin. Captured at `width: 1104, height: 1584`.
  - `SHEET_WIDTH = 432`, `SHEET_HEIGHT = 540`; `ShareSheetImage = forwardRef<View, ShareCardProps>` — `darkColors.background` with the day color's ambient glow (reuse `ambientGlow` logic, exported from ShareCard.tsx), card centered. Captured at `width: 1080, height: 1350`.

- [ ] **Step 1: Card shape.** In ShareCard.tsx: card 320 × 480, `borderRadius: 28`, `borderCurve: 'continuous'`, `overflow: 'hidden'`, hairline `borderColor: SHEEN.dark.edge`, and a sheen layer (`linear-gradient(to bottom right, rgba(255,255,255,0.11), rgba(255,255,255,0.025))`) over the ambient glow. Scale inner sizes to the mockup: padding 20 / 14 bottom, wordmark 15 pt letterSpacing 6, slogan 11.5 / 16, swatch height 96, photo row gap 7, score 64 pt.
- [ ] **Step 2: Footer.** Replace the address line (and remove `PAGE_ADDRESS` and the `SHARE_PAGE_URL` import) with a row after a hairline (`C.textPrimary + '1A'`, marginTop 10, paddingTop 10): left `GAMUT · DAILY COLOR HUNT` in `fonts.mono` 9.5 pt letterSpacing 1.5 `C.textPrimary`; right `<AppStoreBadge height={26} />`.
- [ ] **Step 3: Wrappers.** Write `ShareSticker` and `ShareSheetImage` in ShareFrames.tsx; both `collapsable={false}`. Shadow on the card's outer view: `boxShadow: '0 18px 36px rgba(0,0,0,0.5), 0 4px 10px rgba(0,0,0,0.35)'` — on a parent view without `overflow: 'hidden'` so it is not clipped.
- [ ] **Step 4: Run** `npx tsc --noEmit` and `npx expo lint` — no errors.
- [ ] **Step 5: Commit** `Share card: smaller floating card with App Store footer`.

### Task 4: Sharing as a sticker, Link button, auto-copy

**Files:**
- Modify: `lib/shareResult.ts`
- Modify: `components/ShareActions.tsx`

**Interfaces:**
- Consumes: `ShareSticker`, `ShareSheetImage`, `STICKER_MARGIN`, `SHEET_WIDTH`, `SHEET_HEIGHT`, `SHARE_CARD_*` (Task 3); `storyBackground` (Task 1).
- Produces (lib/shareResult.ts):
  - `shareToInstagramStory(sticker: View, hex: string, score: number): Promise<boolean>` — returns `true` only when Instagram was opened.
  - `shareMore(sheet: View): Promise<void>`
  - `copyShareLink(hex: string, score: number): Promise<void>` — `Clipboard.setStringAsync(sharePageLink(hex, score))` (expo-clipboard).

- [ ] **Step 1: shareResult.ts.** `captureCard(view, result, width, height)`. Story: capture the sticker as base64 PNG at 1104 × 1584 and pass `stickerImage: data:image/png;base64,…`, `backgroundTopColor` / `backgroundBottomColor` from `storyBackground(hex)`; no `backgroundImage`; keep `attributionURL`. Return `false` on every early-out alert. More: capture the sheet at 1080 × 1350. Update the comment about the clipboard: the sticker travels through the iPhone clipboard, so anything copied before is replaced.
- [ ] **Step 2: ShareActions.tsx.** Two refs (`stickerRef`, `sheetRef`), both wrappers rendered off-screen (left: `-(SHEET_WIDTH + 40)`). Third equal-width button: icon `link-outline`, label `Link`, accessibilityLabel `Copy link to this day`. After a tap or an auto-copy, show a muted line under the row for 4 s: `Link copied · paste it in a Link sticker`.
- [ ] **Step 3: Auto-copy on return.** A `useRef(false)` "copy when back" flag, set to `true` only when `shareToInstagramStory` resolved `true`. An `AppState` listener (as in app/(tabs)/friends.tsx:143): on `'active'` with the flag set, clear the flag, then `copyShareLink(record.hex, average)` and show the line. Remove the listener on unmount.
- [ ] **Step 4: Run** `npx tsc --noEmit`, `npx expo lint`, `node --import tsx --test lib/shareColors.test.ts` and `npm test` — all pass.
- [ ] **Step 5: Commit** `Share: Story as a movable sticker, Link button, link copied on return`.

### Task 5: Check on the phone (Gamut Dev)

- [ ] **Step 1:** `npx expo start --dev-client`; Hadrien opens Gamut Dev and a played day.
- [ ] **Step 2:** Story → card is centered and movable, rounded, with shadow and glass edge, on the dimmed gradient; badge crisp. Back to Gamut → "Link copied" line; back to Instagram → Link sticker → paste works.
- [ ] **Step 3:** More → Save Image → 4:5 picture with card on dark tinted backdrop, no transparent corners.
- [ ] **Step 4:** Link button on its own copies; a day with no photos on this phone looks right; cancel the Story and return once (copy happens once), then leave and return again (no second copy).
- [ ] **Step 5:** Tune sizes and shadow from what Hadrien sees; commit `Share card: tuning from phone check`. If the shadow is missing in the captured image, replace `boxShadow` with a radial-gradient shadow layer behind the card.
