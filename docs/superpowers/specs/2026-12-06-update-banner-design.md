# Update available banner: design

## Why
When Apple releases a new Gamut version, players on an older one should find out inside the app and get to the App Store in one tap. First use: tell 1.2.0 and 1.1.0 players about 1.3.0 (the new camera) as soon as it is live.

## What the player sees
- A slim glass strip on Today, right under the GAMUT header, in both Today states (before and after the round).
- Copy: "Update available" with the store version in smaller muted text next to it ("1.3.0"), an "Update" action and a close X.
- Tapping the strip or Update opens Gamut's App Store page (https://apps.apple.com/app/id6791673520).
- X hides it until the app is fully closed and reopened. On the next launch it is back.
- Once the player has updated (their version is not older than the store's), it never shows.

## How it knows
- On each launch the app asks Apple's public lookup, https://itunes.apple.com/lookup?id=6791673520, for the store version, and compares it with its own version (Constants.expoConfig.version, the same value Settings already shows).
- Shown only when the store version is newer (numeric compare, 1.10.0 is newer than 1.9.0).
- No internet, a bad answer, or no result: no banner, no error.
- Apple's lookup can trail a release by a few hours. Accepted.

## Constraints
- No new libraries, nothing native: it must ship over the air to the live 1.2.0 runtime (1de4ed521dcef89994e5cde5ae75a537703b349c) and the 1.1.0 runtime (9d1662c296bdd8c5d4c7bf9734bfcd9d81826560).
- Before each OTA, the local fingerprint must equal the target runtime, or nothing is published.
- Never cover the color plate (the true color stays unobstructed): the strip sits in the layout, it does not float over the plate.

## Approaches
- Banner on Today (chosen by Hadrien): seen daily, not interruptive.
- Popup at launch: unmissable but interrupts the daily ritual. Rejected.
- Both: rejected with the popup.
- Detecting the new version: Apple's public lookup (chosen) versus a version number we publish ourselves in Supabase (needs a manual step on every release, which Hadrien does not want).

## Delivery (builder's calls)
1. Main code gets the banner (reaches 1.3.0 players for 1.4.0 later). Not published now: 1.3.0 is not live.
2. Branch ota-1.2.0, cut from 4473b26 (the live 1.2.0 code), plus the banner. Fingerprint check against 1de4ed52, then eas update to the production branch.
3. Branch ota-legacy-1.1.0 plus the banner. Fingerprint check against 9d1662, then eas update to the production branch.
4. Before 1.3.0 is live the store says 1.2.0, so nothing shows; the banner appears by itself once Apple releases 1.3.0.
