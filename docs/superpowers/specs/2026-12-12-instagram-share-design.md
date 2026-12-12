# Share a result as an Instagram Story: design

Date: 2026-12-12. Ships in store build 1.4.0, with the liquid glass and camera work.

## Why

Players want to show off a round, and every shared Story is a way for new players to find Gamut. Someone who sees the Story should be able to get to the app in one or two taps: the App Store if they don't have it, the app itself if they do.

## Goals

- Two buttons side by side, right on the result screen (after Submit) and on each past day's detail screen: **Story** (Instagram Story) and **More** (the iPhone share sheet: Messages, Save Image and so on). No separate share screen: the card is drawn out of sight and captured when a button is tapped.
- The shared image is design A, "Specimen", in Gamut's look:
  - the ambient glow of the day's color on the warm charcoal background;
  - drawn glass panels, rounded photos, Inter and Space Mono;
  - the spaced GAMUT wordmark;
  - the day's color in a glass panel;
  - the three photos, filling the space down to the score, each with its score and the day screen's score meter;
  - a one-line slogan under the wordmark, so people who don't know Gamut understand the card;
  - the big score, the Pass or Fail pill and the points.
- Instagram Story opens Instagram's Story editor with the card filling the Story, and the background around it in the day's color.
- A small Gamut web page, which the Story's link points to, with two buttons: **Open Gamut** and **Get it on the App Store**.

## Not in scope

- Android.
- Attaching the link to the Story automatically. Instagram only allows that for partner apps it has approved, so the player adds Instagram's Link sticker themselves.
- Sharing any day other than one already played.
- Apple's universal links, which would need a domain of our own and are unreliable inside Instagram's browser anyway.

## Would count as a failure

- A card that doesn't look like Gamut: wrong fonts, square corners, flat black.
- Colors added that aren't game content.
- A share that silently does nothing. If Instagram isn't installed, the Instagram choice isn't offered.

## Approaches considered for the link

1. **A Gamut page on GitHub Pages, next to the privacy page (chosen).** It looks like Gamut and needs no domain. A button tap opens the app reliably even inside Instagram's browser, which blocks apps from opening by themselves.
2. A plain App Store link. Nothing to host, but people who have the app go through the App Store page first.
3. Apple's universal links. This needs a domain we own and a native entitlement, and the links are often ignored inside Instagram.

## How it works

- **The card.** `components/ShareCard.tsx` lays out design A at a fixed 360 × 640 points. It's drawn off screen only while sharing, then captured at 3x as a 1080 × 1920 image with `react-native-view-shot`. It uses the app's drawn glass, not Apple's live glass, because live glass can come out blank in a captured image.
  - **Days without photos.** A day pulled from another phone has no photos stored on this one. Its card shows the color panel larger, and no photo row.
- **The Instagram handoff.** `react-native-share`'s Instagram Stories support, with:
  - the card as the background image;
  - the day's color, dimmed, as the top and bottom background colors;
  - the Meta app ID.
- **The link.** The card prints the page address, `kuboptics.github.io/gamut-app`, at the bottom, so anyone viewing the Story knows where to go, and the player can type it into a Link sticker. Tested on the phone on 2026-12-12: copying the link before opening Instagram doesn't work, nor does adding it to the clipboard item Instagram reads (the link is gone by the time you paste, most likely because Instagram empties the clipboard), and Instagram ignores a link passed for its sticker. So there is no paste step.
  - The link: `https://kuboptics.github.io/gamut-app/?c=<hex>&s=<score>`.
  - The page shows that color and score, then the two buttons. Open Gamut goes to `colorhunt://`, which opens Today. The App Store button uses the existing store link.
- **More.** It opens the iPhone share sheet with the same image.
- **Native settings.** `app.json` gets `LSApplicationQueriesSchemes`: `instagram-stories` and `instagram`, so the app can check that Instagram is installed. This, and the two new libraries, change the build fingerprint, which is fine because a store build is coming. `eas.json` is not touched.

## Things only Hadrien can do

- Create a free app at developers.facebook.com and send its app ID. It's a public identifier, so it goes in `constants/links.ts`.
- Publish the web page. Done on 2026-12-12, at Hadrien's request, in the built-in browser: the public `Kuboptics/gamut-app` repo with GitHub Pages turned on, like the privacy page. The name `gamut` was taken by the app's own repo. The page's source is in this repo under `web/share/`; the copy in `gamut-app` has the leading indentation removed, and is otherwise the same.

## Left to the builder

- The exact spacing of the card at 360 × 640, matched to design A.
- The wording on the web page, in the app's voice.
- Where the Share button sits on each screen, beside the existing actions.
