import { useEffect, useState } from 'react';

import { useBorderPreview } from './borderPreview';
import { creatorSerial, wornBorderId, type BorderId, type ChosenBorderId, type SavedBorders } from './borders';
import { useDayKey } from '../hooks/useDayKey';
import { cycleInfo } from './cycle';
import { supabase } from './supabase';
import { withTimeout } from './withTimeout';

// Players' borders, stored on each profile in two columns: border (the
// border they chose) and winner_cycle (the cycle they wear the Winner
// border in). Screens read them through useBorders, the same way they read
// profile photos through useAvatarUrls (lib/avatars.ts).

// What an avatar needs to draw a border: which one, and the cycle just
// finished (Winner's inscription names it; Spectrum shows its colors).
// serial: the Creator border's number (1 Hadrien, 2 Faith), when worn.
export type WornBorder = { id: BorderId; lastCycle: number; serial?: number };

// Screens showing borders, told when you change yours, so they update
// your row in place instead of fetching everyone's borders again.
type BorderListener = (userId: string, change: Partial<SavedBorders>) => void;
const listeners = new Set<BorderListener>();
function notifyBordersChanged(userId: string, change: Partial<SavedBorders>) {
  const before = known.get(userId);
  if (before) known.set(userId, { ...before, ...change });
  for (const listener of listeners) listener(userId, change);
}

// Every saved border fetched so far this launch, so a screen can draw its
// avatars' borders on its very first frame when they were fetched along
// with its data (primeBorders), instead of rows and photos shifting when
// they arrive a moment later.
const known = new Map<string, SavedBorders>();

// How long a screen waits for borders alongside its own data.
const PRIME_TIMEOUT_MS = 4000;

// Fetches these players' borders into `known`, for a screen to await with
// its own data. Never fails: a slow or failed fetch just leaves the
// borders to arrive later.
export async function primeBorders(userIds: string[]): Promise<void> {
  try {
    await withTimeout(fetchBorders(userIds), PRIME_TIMEOUT_MS);
  } catch (error) {
    console.warn('[borders] prefetch failed', (error as Error)?.message ?? error);
  }
}

// The saved borders of each of these players (missing players have none).
export async function fetchBorders(userIds: string[]): Promise<Record<string, SavedBorders>> {
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  if (ids.length === 0) return {};
  const { data, error } = await supabase.from('profiles').select('id, border, winner_cycle').in('id', ids);
  if (error) throw error;
  const result: Record<string, SavedBorders> = {};
  for (const row of (data ?? []) as { id: string; border: string | null; winner_cycle: number | null }[]) {
    result[row.id] = { border: row.border, winnerCycle: row.winner_cycle };
  }
  // Players with no row read back as no border.
  for (const id of ids) known.set(id, result[id] ?? { border: null, winnerCycle: null });
  return result;
}

// Saves a change to your own profile's border columns, then redraws every
// screen showing your avatar.
async function saveMyBorders(userId: string, change: { border?: string | null; winner_cycle?: number }) {
  const { data: updated, error } = await supabase.from('profiles').update(change).eq('id', userId).select('id');
  if (error) throw error;
  // An update that matched no row means the database refused it quietly.
  if (!updated || updated.length === 0) throw new Error('Border was not saved');
  notifyBordersChanged(userId, {
    ...(change.border !== undefined ? { border: change.border } : {}),
    ...(change.winner_cycle !== undefined ? { winnerCycle: change.winner_cycle } : {}),
  });
}

// The border you chose to wear (null for none).
// winnerOf: the cycle you won the Winner border for, when you have; picking
// another border (or none) then sets Winner aside for that cycle, and
// picking 'winner' wears it again. See SavedBorders (lib/borders.ts).
export function saveChosenBorder(
  userId: string,
  border: ChosenBorderId | 'winner' | null,
  winnerOf: number | null = null
): Promise<void> {
  if (border === 'winner') {
    if (winnerOf === null) return Promise.reject(new Error('Winner is not yours this cycle'));
    return saveMyBorders(userId, { winner_cycle: winnerOf });
  }
  return saveMyBorders(userId, winnerOf === null ? { border } : { border, winner_cycle: -winnerOf });
}

// Marks you as wearing the Winner border all of `cycle` (the cycle after
// the one you won).
export function saveWinnerCycle(userId: string, cycle: number): Promise<void> {
  return saveMyBorders(userId, { winner_cycle: cycle });
}

// These players' saved borders, and the border each one wears this cycle,
// kept up to date when you change yours (in place, with no new fetch). A failed fetch (for example
// before the database has the columns) shows no borders and logs a
// warning, never an error on screen. With the dev preview set, your own
// avatar (myUserId) wears the preview border.
export function useBorderState(
  userIds: string[],
  myUserId: string | null,
  refreshKey?: unknown
): { worn: Record<string, WornBorder>; saved: Record<string, SavedBorders> } {
  // Starts from the borders already fetched (see primeBorders).
  const [saved, setSaved] = useState<Record<string, SavedBorders>>(() => knownBorders(userIds));
  const preview = useBorderPreview();
  const idsKey = Array.from(new Set(userIds.filter(Boolean)))
    .sort()
    .join(',');

  useEffect(() => {
    // Only players this screen shows; one it shows but has no row for yet
    // (say, its fetch failed) starts from no border.
    const shownIds = idsKey ? idsKey.split(',') : [];
    const listener: BorderListener = (userId, change) => {
      if (!shownIds.includes(userId)) return;
      setSaved((current) => ({
        ...current,
        [userId]: { ...(current[userId] ?? { border: null, winnerCycle: null }), ...change },
      }));
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, [idsKey]);

  useEffect(() => {
    if (!idsKey) {
      setSaved({});
      return;
    }
    let cancelled = false;
    withTimeout(fetchBorders(idsKey.split(',')))
      .then((result) => {
        if (!cancelled) setSaved(result);
      })
      .catch((error) => console.warn('[borders] fetch failed', error?.message ?? error));
    return () => {
      cancelled = true;
    };
  }, [idsKey, refreshKey]);

  // Follows the day, so a Winner border ends with its cycle even while the
  // app stays open.
  const currentCycle = cycleInfo(useDayKey()).cycleNumber;
  const worn: Record<string, WornBorder> = {};
  for (const id of userIds) {
    const row = saved[id] ?? known.get(id);
    const border = row ? wornBorderId(row, currentCycle) : null;
    if (border) worn[id] = wornAs(border, id, currentCycle);
  }
  if (preview.border && myUserId) {
    worn[myUserId] = wornAs(preview.border, myUserId, currentCycle);
  }
  return { worn, saved };
}

// The border each of these players wears this cycle.
export function useBorders(userIds: string[], myUserId: string | null, refreshKey?: unknown) {
  return useBorderState(userIds, myUserId, refreshKey).worn;
}

// A border as one player wears it this cycle (with the Creator serial).
function wornAs(border: BorderId, userId: string, currentCycle: number): WornBorder {
  const serial = border === 'creator' ? creatorSerial(userId) : null;
  return { id: border, lastCycle: currentCycle - 1, ...(serial ? { serial } : {}) };
}

// The borders already fetched for these players.
function knownBorders(userIds: string[]): Record<string, SavedBorders> {
  const result: Record<string, SavedBorders> = {};
  for (const id of userIds) {
    const row = known.get(id);
    if (row) result[id] = row;
  }
  return result;
}
