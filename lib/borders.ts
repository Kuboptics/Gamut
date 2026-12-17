// Rules for the borders worn around players' photos (see
// docs/superpowers/specs/2026-12-17-border-collection-design.md). Kept
// free of React and Supabase so they can be unit-tested.

import { cycleRangeFor } from './cycle';
import { getDailyTargetForKey } from './dailyColor';

// Every border, in the order the borders grid in Settings shows them.
// Winner is worn by a cycle's winner during the next cycle, never chosen;
// the other five are unlocked for good by playing (lib/achievements.ts)
// and chosen by the player. Their exact words are what profiles.border
// stores.
export const BORDERS = ['winner', 'halo', 'laurel', 'spectrum', 'gold', 'diamond'] as const;
export type BorderId = (typeof BORDERS)[number];
export const ACHIEVEMENT_BORDERS = ['halo', 'laurel', 'spectrum', 'gold', 'diamond'] as const;
export type AchievementBorderId = (typeof ACHIEVEMENT_BORDERS)[number];

// The names shown under each border.
export const BORDER_NAMES: Record<BorderId, string> = {
  winner: 'Winner',
  halo: 'Halo',
  laurel: 'Laurel',
  spectrum: 'Spectrum',
  gold: 'Gold',
  diamond: 'Diamond',
};

export function isAchievementBorderId(value: unknown): value is AchievementBorderId {
  return typeof value === 'string' && (ACHIEVEMENT_BORDERS as readonly string[]).includes(value);
}

// The two profile columns: the border the player chose (border), and the
// cycle they wear the Winner border in (winner_cycle, the cycle after the
// one they won).
export type SavedBorders = { border: string | null; winnerCycle: number | null };

// The border a player wears this cycle: Winner during the cycle after
// their win, otherwise the border they chose, otherwise none. An unknown
// word (say, from a newer app version) is ignored rather than drawn wrong.
export function wornBorderId(saved: SavedBorders, currentCycle: number): BorderId | null {
  if (saved.winnerCycle === currentCycle) return 'winner';
  return isAchievementBorderId(saved.border) ? saved.border : null;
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

// The words engraved around the Winner border on large avatars: WINNER, the cycle
// that was won, and its dates ("6-15 DEC", or "26 NOV-5 DEC" across two
// months).
const MONTHS = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];

export function borderLegend(wonCycle: number): string[] {
  const { startKey, endKey } = cycleRangeFor(wonCycle);
  // Keys are "YYYY-MM-DD".
  const [startMonth, startDay] = [Number(startKey.slice(5, 7)), Number(startKey.slice(8, 10))];
  const [endMonth, endDay] = [Number(endKey.slice(5, 7)), Number(endKey.slice(8, 10))];
  const dates =
    startMonth === endMonth
      ? `${startDay}-${endDay} ${MONTHS[endMonth - 1]}`
      : `${startDay} ${MONTHS[startMonth - 1]}-${endDay} ${MONTHS[endMonth - 1]}`;
  return ['WINNER', `CYCLE ${wonCycle}`, dates];
}

// Moves `day` forward one day and returns its "YYYY-MM-DD" key.
function nextKey(day: Date): string {
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}
