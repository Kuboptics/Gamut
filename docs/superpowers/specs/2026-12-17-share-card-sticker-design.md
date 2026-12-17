# Share card as an Instagram sticker — design

Date: 2026-12-17. Ships as an OTA to 1.4.0 (runtime 58b46a). Small change.
Approved by Hadrien 2026-12-17 after the mockup in
docs/mockups/share-card-sticker.html.

## Why
Today the share card is a full 1080 x 1920 image sent as the Story's
background, so the Story looks like an unclear fullscreen of the app. The
card should read as a proper highlight: a smaller card with rounded
corners and a soft shadow or glass edge, floating on the Story. Nobody
types a web address off a Story, so the card should name the game and
point to the App Store instead, and the link should be easy to paste.

## Approaches
- **A. Card as an Instagram sticker (chosen by Hadrien).** The card is
  captured as a transparent PNG and sent as `stickerImage`; Instagram puts
  it in the middle over a two-color gradient we pick
  (`backgroundTopColor` / `backgroundBottomColor`). Players can move,
  resize and decorate around it. Trade-off: the background can only be two
  flat colors.
- B. Card drawn small inside a fixed 1080 x 1920 image. Full control of the
  backdrop, but it is still one fixed picture. Rejected for Instagram; used
  for the share sheet (below).

## Design
- **Card:** about 320 x 480 pt (2:3), captured at 3x, rounded corners
  (continuous curve, about 28 pt), the app's drawn glass edge (thin lit
  hairline and diagonal sheen, as in `components/GlassSurface.tsx`) and a
  soft drop shadow. Contents: wordmark and date, slogan, swatch with name
  and hex, three photos with scores and meters, score, pass/fail, points.
  Always the dark look.
- **Card footer (Hadrien):** replaces the page address with
  "GAMUT · DAILY COLOR HUNT" on the left and Apple's official black
  "Download on the App Store" badge on the right, after a hairline. The
  badge is Apple's artwork, unmodified (from
  developer.apple.com/assets/elements/badges/download-on-the-app-store.svg),
  drawn with react-native-svg.
- **Instagram:** capture the card plus a transparent margin wide enough for
  the shadow, as PNG, and send it as `stickerImage`; no `backgroundImage`.
  Background gradient: the day's color dimmed at the top, darker at the
  bottom.
- **"More" button** (Messages, Save Image): the same card centered on a
  dark backdrop tinted with the day's color, 1080 x 1350 (4:5), so it has
  no transparent corners in Photos.
- **Copy link (Hadrien):** a third share button, "Copy link", copies the
  share page link for that day (`sharePageLink(hex, score)`), with a short
  "Link copied" confirmation. Because handing the sticker to Instagram goes
  through the iPhone clipboard and wipes it, the app also copies the link
  by itself when the player comes back to Gamut after a Story share, and
  shows the same confirmation. (My call: the share page rather than the
  App Store link, because it shows the day's color and score and works for
  Android viewers.)

## Constraints
- OTA only: no new packages, no change to app.json, eas.json, metro config
  or the package.json scripts (all part of the runtime fingerprint).
  `react-native-share` 12.3.1 supports `stickerImage` on iOS;
  `expo-clipboard` and `react-native-svg` are already in 1.4.0.

## Non-goals
- No automatic Link sticker (Instagram does not allow it).
- No change to when sharing is offered.

## Left to the builder
- Exact sizes, spacing and shadow strength, settled by looking at the card
  on the phone in Gamut Dev.
- If the captured PNG loses the shadow, draw it with a gradient instead.

## Check
On the phone: share a day to Instagram (card centered and movable, rounded,
shadowed, gradient behind); come back to Gamut and see "Link copied", then
paste it in a Link sticker. Share through More (card on the dark backdrop).
Copy link button works on its own. A day without photos still looks right.
