// When the app copies the share link by itself after a Story share
// (components/ShareActions.tsx).

// Only within 10 minutes of the Story share. Instagram drops the Story's
// shared data after 5 minutes, so coming back later is about something
// else, and copying then would overwrite whatever the player copied since.
export const AUTO_COPY_WINDOW_MS = 10 * 60 * 1000;

// sharedAt: when Instagram opened with the Story (Date.now()), or null if
// no Story was shared. now: the moment the player comes back to Gamut.
export function shouldCopyOnReturn(sharedAt: number | null, now: number): boolean {
  return sharedAt !== null && now - sharedAt <= AUTO_COPY_WINDOW_MS;
}
