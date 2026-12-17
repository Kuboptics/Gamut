// Rules for the cycle winner's victory border (see
// docs/superpowers/specs/2026-12-17-cycle-winner-crown-design.md). Kept
// free of React and Supabase so they can be unit-tested.

import { cycleRangeFor } from './cycle';
import { getDailyTargetForKey } from './dailyColor';

// The five borders a winner can choose, in the order the picker shows them.
// These exact words are also what profiles.crown_border stores.
export const WINNER_BORDERS = ['gilded', 'halo', 'laurel', 'starlight', 'spectrum', 'prism'] as const;
export type WinnerBorderId = (typeof WINNER_BORDERS)[number];

// The names shown under each border in the picker and in Settings.
export const WINNER_BORDER_NAMES: Record<WinnerBorderId, string> = {
  gilded: 'Gilded',
  halo: 'Halo',
  spectrum: 'Spectrum',
  laurel: 'Laurel',
  prism: 'Prism',
  starlight: 'Starlight',
};

export function isWinnerBorderId(value: unknown): value is WinnerBorderId {
  return typeof value === 'string' && (WINNER_BORDERS as readonly string[]).includes(value);
}

// The two profile columns: which border, and the cycle it is worn in
// (the cycle after the one that was won).
export type SavedBorder = { border: string | null; cycle: number | null };

// The border to draw this cycle, or null. A border saved for an older
// cycle has expired, and an unknown word (say, from a newer app version)
// is ignored rather than drawn wrong.
export function activeBorder(saved: SavedBorder, currentCycle: number): WinnerBorderId | null {
  if (saved.cycle !== currentCycle) return null;
  return isWinnerBorderId(saved.border) ? saved.border : null;
}

// The border saved for a winner before they choose: the one they wore
// the last time they won, or Gilded for a first win.
export function defaultBorderFor(previous: SavedBorder): WinnerBorderId {
  return isWinnerBorderId(previous.border) ? previous.border : 'gilded';
}

// Whether to play the winner moment: only for a winner, and only once per
// cycle (seenCycle is the cycle it last played in on this phone).
export function shouldShowWinnerMoment(crowned: boolean, seenCycle: number | null, currentCycle: number): boolean {
  return crowned && seenCycle !== currentCycle;
}

// The day colors of a cycle, first day first, for the Spectrum border.
export function cycleColors(cycleNumber: number): string[] {
  const { startKey, endKey } = cycleRangeFor(cycleNumber);
  const colors: string[] = [];
  // Walk the days at noon UTC, so no daylight-saving change skips a day.
  const day = new Date(`${startKey}T12:00:00Z`);
  for (let key = startKey; key <= endKey; key = nextKey(day)) {
    colors.push(getDailyTargetForKey(key).hex);
  }
  return colors;
}

// Moves `day` forward one day and returns its "YYYY-MM-DD" key.
function nextKey(day: Date): string {
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}
