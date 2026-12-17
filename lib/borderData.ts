import { useEffect, useState } from 'react';

import { useBorderPreview } from './borderPreview';
import { creatorSerial, wornBorderId, type BorderId, type ChosenBorderId, type SavedBorders } from './borders';
import { cycleInfo } from './cycle';
import { todayKey } from './streak';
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
  for (const listener of listeners) listener(userId, change);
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
export function saveChosenBorder(userId: string, border: ChosenBorderId | null): Promise<void> {
  return saveMyBorders(userId, { border });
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
  const [saved, setSaved] = useState<Record<string, SavedBorders>>({});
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

  const currentCycle = cycleInfo(todayKey()).cycleNumber;
  const worn: Record<string, WornBorder> = {};
  for (const [id, row] of Object.entries(saved)) {
    const border = wornBorderId(row, currentCycle);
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
