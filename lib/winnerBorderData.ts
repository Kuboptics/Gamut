import { useEffect, useState } from 'react';

import { cycleInfo } from './cycle';
import { todayKey } from './streak';
import { supabase } from './supabase';
import { activeBorder, type SavedBorder, type WinnerBorderId } from './winnerBorders';
import { useWinnerPreview } from './winnerPreview';
import { withTimeout } from './withTimeout';

// Winners' borders, stored on each player's profile in two columns:
// crown_border (which border) and crown_border_cycle (the cycle it is
// worn in). Screens read them through useWinnerBorders, the same way they
// read profile photos through useAvatarUrls (lib/avatars.ts).

// What an avatar needs to draw a border: which one, and the cycle that
// was won (Spectrum shows that cycle's colors).
export type WornBorder = { id: WinnerBorderId; wonCycle: number };

const listeners = new Set<() => void>();
function notifyBordersChanged() {
  for (const listener of listeners) listener();
}

// The saved border of each of these players (missing players have none).
export async function fetchWinnerBorders(userIds: string[]): Promise<Record<string, SavedBorder>> {
  const ids = Array.from(new Set(userIds.filter(Boolean)));
  if (ids.length === 0) return {};
  const { data, error } = await supabase.from('profiles').select('id, crown_border, crown_border_cycle').in('id', ids);
  if (error) throw error;
  const result: Record<string, SavedBorder> = {};
  for (const row of (data ?? []) as { id: string; crown_border: string | null; crown_border_cycle: number | null }[]) {
    result[row.id] = { border: row.crown_border, cycle: row.crown_border_cycle };
  }
  return result;
}

// Saves your border for a cycle, then redraws every screen showing it.
export async function saveWinnerBorder(userId: string, border: WinnerBorderId, cycle: number): Promise<void> {
  const { data: updated, error } = await supabase
    .from('profiles')
    .update({ crown_border: border, crown_border_cycle: cycle })
    .eq('id', userId)
    .select('id');
  if (error) throw error;
  // An update that matched no row means the database refused it quietly.
  if (!updated || updated.length === 0) throw new Error('Border was not saved');
  notifyBordersChanged();
}

// The borders being worn this cycle by these players, kept up to date
// when you pick a new one. A failed fetch (for example before the
// database has the columns) shows no borders and logs a warning, never an
// error on screen. With the dev preview on, your own avatar (myUserId)
// wears the preview border.
export function useWinnerBorders(
  userIds: string[],
  myUserId: string | null,
  refreshKey?: unknown
): Record<string, WornBorder> {
  const [saved, setSaved] = useState<Record<string, SavedBorder>>({});
  const [changeCount, setChangeCount] = useState(0);
  const preview = useWinnerPreview();
  const idsKey = Array.from(new Set(userIds.filter(Boolean)))
    .sort()
    .join(',');

  useEffect(() => {
    const listener = () => setChangeCount((count) => count + 1);
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
    };
  }, []);

  useEffect(() => {
    if (!idsKey) {
      setSaved({});
      return;
    }
    let cancelled = false;
    withTimeout(fetchWinnerBorders(idsKey.split(',')))
      .then((result) => {
        if (!cancelled) setSaved(result);
      })
      .catch((error) => console.warn('[winnerBorders] fetch failed', error?.message ?? error));
    return () => {
      cancelled = true;
    };
  }, [idsKey, changeCount, refreshKey]);

  const currentCycle = cycleInfo(todayKey()).cycleNumber;
  const worn: Record<string, WornBorder> = {};
  for (const [id, row] of Object.entries(saved)) {
    const border = activeBorder(row, currentCycle);
    if (border) worn[id] = { id: border, wonCycle: currentCycle - 1 };
  }
  if (preview.enabled && myUserId) {
    worn[myUserId] = { id: preview.border, wonCycle: currentCycle - 1 };
  }
  return worn;
}
