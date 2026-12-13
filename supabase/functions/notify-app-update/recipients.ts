// The decisions behind the "new version" push (see index.ts), kept free
// of Deno and Supabase so they can be tested with node:
// - is this store version worth announcing?
// - which players still need to hear about it?

// Turns "1.4.0" into [1, 4, 0]. Returns null for anything that isn't
// plain numbers and dots, so an odd value is never treated as newer.
function parts(version: string): number[] | null {
  if (!/^\d+(\.\d+)*$/.test(version)) return null;
  return version.split('.').map(Number);
}

// Same rules as the app's lib/appStoreVersion.ts: compared number by
// number (1.10.0 is newer than 1.9.0), a missing part counts as 0.
// Copied rather than imported because Edge Functions are deployed on
// their own and can't reach the app's folders.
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

// Announce only a version that beats every version already announced.
// This also covers Apple's lookup briefly answering with an older
// version: that never sends anything.
export function shouldAnnounce(storeVersion: string, announced: string[]): boolean {
  if (!parts(storeVersion)) return false;
  return announced.every((version) => isNewerVersion(storeVersion, version));
}

type ProfileRow = { expo_push_token: string | null; app_version: string | null };

// Push tokens of players still behind. A player with no saved version
// (an app from before version saving, 1.3.0 or older) counts as behind.
export function pickRecipients(rows: ProfileRow[], storeVersion: string): string[] {
  return rows
    .filter((row) => row.expo_push_token !== null)
    .filter((row) => row.app_version === null || isNewerVersion(storeVersion, row.app_version))
    .map((row) => row.expo_push_token as string);
}
