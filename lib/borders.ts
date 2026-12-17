// Rules for the borders worn around players' photos (see
// docs/superpowers/specs/2026-12-17-border-collection-design.md). Kept
// free of React and Supabase so they can be unit-tested.

import { cycleRangeFor } from './cycle';
import { getDailyTargetForKey } from './dailyColor';

// Every border, in the order the borders list in Settings shows them.
// Winner is worn by a cycle's winner during the next cycle, never chosen;
// the next five are unlocked for good by playing (lib/achievements.ts);
// Creator belongs to the two people who made Gamut. All but Winner are
// chosen by the player, and their exact words are what profiles.border
// stores.
export const BORDERS = ['winner', 'halo', 'laurel', 'spectrum', 'gold', 'diamond', 'creator'] as const;
export type BorderId = (typeof BORDERS)[number];
export const ACHIEVEMENT_BORDERS = ['halo', 'laurel', 'spectrum', 'gold', 'diamond'] as const;
export type AchievementBorderId = (typeof ACHIEVEMENT_BORDERS)[number];
// The borders a player can choose to wear.
export type ChosenBorderId = AchievementBorderId | 'creator';

// The creators of Gamut, Hadrien and Faith: the only players the Creator
// border unlocks for. The database refuses it for anyone else
// (supabase/migrations/20261217130000_creator_border.sql, same ids).
export const CREATOR_IDS: readonly string[] = [
  '3415dcd5-d3ff-4310-9fe1-d66ec697963c', // Hadrien
  'e1b6c177-6fb9-4966-b104-e5fbef6be7a3', // Faith
];

export function isCreator(userId: string | null | undefined): boolean {
  return !!userId && CREATOR_IDS.includes(userId);
}

// A creator's number on the Creator border (CREATOR · 001): 1 for Hadrien,
// 2 for Faith, null for everyone else.
export function creatorSerial(userId: string | null | undefined): number | null {
  const index = userId ? CREATOR_IDS.indexOf(userId) : -1;
  return index === -1 ? null : index + 1;
}

// The names shown under each border.
export const BORDER_NAMES: Record<BorderId, string> = {
  winner: 'Winner',
  halo: 'Halo',
  laurel: 'Laurel',
  spectrum: 'Spectrum',
  gold: 'Gold',
  diamond: 'Diamond',
  creator: 'Creator',
};

export function isAchievementBorderId(value: unknown): value is AchievementBorderId {
  return typeof value === 'string' && (ACHIEVEMENT_BORDERS as readonly string[]).includes(value);
}

export function isChosenBorderId(value: unknown): value is ChosenBorderId {
  return value === 'creator' || isAchievementBorderId(value);
}

// The two profile columns: the border the player chose (border), and the
// cycle they won the Winner border for (winner_cycle, the cycle after the
// one they won). A winner may wear another border instead: winner_cycle is
// then saved as minus that cycle (-5 means "won it for Cycle 5, wearing
// their chosen border"), so Winner stays theirs to pick again until the
// cycle ends. Apps without this rule simply see "not wearing Winner".
export type SavedBorders = { border: string | null; winnerCycle: number | null };

// The border a player wears this cycle: Winner during the cycle after
// their win (unless they chose another one), otherwise the border they
// chose, otherwise none. An unknown word (say, from a newer app version)
// is ignored rather than drawn wrong.
export function wornBorderId(saved: SavedBorders, currentCycle: number): BorderId | null {
  if (saved.winnerCycle === currentCycle) return 'winner';
  return isChosenBorderId(saved.border) ? saved.border : null;
}

// Whether the player won the Winner border for this cycle, worn or not.
export function isWinnerOf(saved: SavedBorders, currentCycle: number): boolean {
  return saved.winnerCycle === currentCycle || saved.winnerCycle === -currentCycle;
}

// A player's border on the leaderboard. The board itself can see who won
// last cycle (the leaderboard's crown, from everyone's points); a winner
// whose own phone hasn't saved the Winner border yet (they haven't opened
// Gamut since the cycle ended, or don't have this update) wears it here
// anyway, as the crown used to show it. Once their phone has saved the win
// (savedWinnerCycle is this cycle, worn or not), their own choice counts.
export function withBoardCrown<T extends { id: BorderId; lastCycle: number }>(
  worn: T | null,
  hasCrown: boolean,
  savedWinnerCycle: number | null,
  currentCycle: number
): T | { id: 'winner'; lastCycle: number } | null {
  if (!hasCrown || worn?.id === 'winner') return worn;
  if (savedWinnerCycle !== null && Math.abs(savedWinnerCycle) === currentCycle) return worn;
  return { id: 'winner', lastCycle: currentCycle - 1 };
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
