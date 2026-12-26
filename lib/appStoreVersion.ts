// Finds out whether the App Store has a newer Gamut than the one running,
// for the "Update available" banner on Today (components/UpdateBanner.tsx).
//
// Apple has a free public lookup that returns an app's current store
// version. Nothing is set up on our side: when Apple releases a new
// version, the lookup starts returning it (sometimes a few hours late).

const APP_STORE_ID = '6791673520';

// Gamut's page in the App Store. The itms-apps address opens the App
// Store app directly; the web address is the fallback, which goes the
// slower way round through the browser first.
export const APP_STORE_APP_URL = `itms-apps://apps.apple.com/app/id${APP_STORE_ID}`;
export const APP_STORE_URL = `https://apps.apple.com/app/id${APP_STORE_ID}`;

const LOOKUP_URL = `https://itunes.apple.com/lookup?id=${APP_STORE_ID}`;

// Below this screen height (iPhone SE: 667 points) Today is already full,
// and the banner would push the Start round button under the tab bar, so
// it isn't shown there. Every other current iPhone is 812 or taller.
const MIN_SCREEN_HEIGHT = 700;

export function bannerFits(screenHeight: number): boolean {
  return screenHeight >= MIN_SCREEN_HEIGHT;
}

// How long to wait for Apple before giving up (no banner this launch).
const TIMEOUT_MS = 8000;

// Turns "1.3.0" into [1, 3, 0]. Returns null for anything that isn't
// plain numbers and dots, so an odd value never shows the banner.
function parts(version: string): number[] | null {
  if (!/^\d+(\.\d+)*$/.test(version)) return null;
  return version.split('.').map(Number);
}

// True when the store version is higher than the running one, compared
// number by number (so 1.10.0 is newer than 1.9.0). A missing part counts
// as 0, so "1.3" and "1.3.0" are the same version.
export function isNewerVersion(store: string, current: string): boolean {
  const a = parts(store);
  const b = parts(current);
  if (!a || !b) return false;
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const x = a[i] ?? 0;
    const y = b[i] ?? 0;
    if (x !== y) return x > y;
  }
  return false;
}

// What Apple tells us about the Gamut in the store: its version, and the
// oldest iOS it runs on (null if Apple didn't say).
export type StoreAnswer = { version: string; minimumOs: string | null };

// True when a phone on this iOS can install the store version. A newer
// Gamut can need a newer iOS, and telling a player to update when their
// iPhone can't would be a dead end. If either value is missing or odd we
// can't tell, so the banner shows as usual.
export function canInstall(minimumOs: string | null, phoneOs: string): boolean {
  return minimumOs === null || !isNewerVersion(minimumOs, phoneOs);
}

// Picks the two values we need out of Apple's answer. Returns null when
// there is no version in it.
export function readStoreAnswer(data: any): StoreAnswer | null {
  const app = data?.results?.[0];
  if (typeof app?.version !== 'string') return null;
  return {
    version: app.version,
    minimumOs: typeof app.minimumOsVersion === 'string' ? app.minimumOsVersion : null,
  };
}

// Asks Apple which Gamut version is in the store. Returns null if there
// is no internet, Apple is slow, or the answer looks wrong. Never throws:
// the banner is a nice extra, never a reason for an error.
export async function fetchStoreVersion(): Promise<StoreAnswer | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    // The time in the address stops a cached old answer from being reused.
    const response = await fetch(`${LOOKUP_URL}&t=${Date.now()}`, { signal: controller.signal });
    if (!response.ok) return null;
    return readStoreAnswer(await response.json());
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}
