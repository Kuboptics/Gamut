# Update notice for every release: design

Approved in chat 2026-12-13.

## Why
When a new Gamut version is released, players still on an older one should find out right away, inside the app and by notification, without anyone doing anything by hand. Right now: 1.4.0 is live, most players are on 1.3.0, and 1.3.0 has no "Update available" slip at all.

## Goals
- The "Update available" slip shows on 1.3.0 and 1.4.0 whenever the App Store has a newer version.
- It re-checks when the player comes back to Gamut, not only on a full launch (iOS keeps apps paused for days).
- One push notification per new version, sent automatically, only to players still behind.
- Works for every future release with no manual step.

## Non-goals
- No change for 1.2.0 and 1.1.0 phones: they already have the slip (checked once per launch). They don't report a version, so they count as "behind" and get the push.
- No forced updates, no blocking screens.

## Approaches considered
1. Push to everyone with notifications on. Simplest, but people whose phones updated by themselves get a pointless ping.
2. Push only to players behind (picked). The app saves its version on the player's profile; the push skips anyone already on the new version. Players who never reported a version (1.3.0 and older before this OTA reaches them) are treated as behind, so the first 1.4.0 push still reaches some who already updated. Accurate from the next release on.

## Design
App (JavaScript only, shipped over the air to the 1.4.0 and 1.3.0 runtimes):
- hooks/useStoreUpdate.ts: also asks Apple again when Gamut comes back to the front, at most once every 5 minutes.
- Saves Constants.expoConfig.version to profiles.app_version once per launch when signed in (next to the push token code).
- Tapping an update push (data type "app-update") opens Gamut's App Store page.

Server (Supabase):
- profiles.app_version (text, nullable). Players can write their own; nobody reads it but the server.
- Table app_update_notices (version, sent_at, recipients): one row per version already announced. RLS on with no policies, so only the server can touch it.
- Edge Function notify-app-update: asks Apple's lookup for the store version. If it is newer than every version already announced, it records it first (so two runs can never both send), then pushes "Gamut X is out" through Expo to every profile with a push token, notifications_enabled on, and app_version missing or older. Calling it when nothing is new does nothing, so it needs no secret.
- pg_cron runs it every 15 minutes through pg_net.

## Constraints
- Apple's lookup can trail a release by a few hours; the slip and the push follow it.
- Only signed-in players with notification permission get the push.
- SQL is shown in chat before it runs. OTAs need a matching fingerprint per runtime (1.4.0: 58b46a, 1.3.0: f49b2e).
- Order: column first (old apps ignore it), then OTAs, then the function and timer, so most players have reported a version before the first push.
