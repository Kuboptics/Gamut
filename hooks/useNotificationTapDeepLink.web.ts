// Web-only stand-in for useNotificationTapDeepLink.ts, used by the local
// web preview. Metro picks this file instead of the .ts one when bundling
// for web, so the iOS app never loads it. Notification taps don't exist in
// a browser, and the real hook calls an iOS-only API that throws on web.
export function useNotificationTapDeepLink(): void {}
