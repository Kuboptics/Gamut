// The achievements that unlock borders (see
// docs/superpowers/specs/2026-12-17-border-collection-design.md). Worked
// out on the phone from your own play history: one row per day played,
// with that day's average score. Kept free of React so they can be
// unit-tested.

import type { AchievementBorderId } from './borders';
import { badgeForPoints, cycleInfo, cyclePoints } from './cycle';

export type PlayedDay = { date_key: string; average: number };

export type Achievement = {
  // What unlocks it, as a sentence for the borders list.
  rule: string;
  // How far along you are, for example 12 of a 30-day streak.
  current: number;
  goal: number;
  unlocked: boolean;
};

// Your history as played days: each day with scores, its average rounded
// (the same average the cycle points use).
export function playedDays(history: Record<string, { scores: number[] }>): PlayedDay[] {
  return Object.entries(history)
    .filter(([, record]) => record.scores.length > 0)
    .map(([dateKey, record]) => ({
      date_key: dateKey,
      average: Math.round(record.scores.reduce((sum, score) => sum + score, 0) / record.scores.length),
    }));
}

// The longest run of days played in a row, ever.
export function bestStreak(dateKeys: string[]): number {
  const keys = Array.from(new Set(dateKeys)).sort();
  let best = 0;
  let run = 0;
  let previous: string | null = null;
  for (const key of keys) {
    run = previous !== null && key === dayAfter(previous) ? run + 1 : 1;
    best = Math.max(best, run);
    previous = key;
  }
  return best;
}

// The "YYYY-MM-DD" key of the day after `key` (at noon UTC, so no
// daylight-saving change skips a day).
function dayAfter(key: string): string {
  const day = new Date(`${key}T12:00:00Z`);
  day.setUTCDate(day.getUTCDate() + 1);
  return day.toISOString().slice(0, 10);
}

// The best medal you earned in any cycle: 0 none, 1 bronze, 2 silver,
// 3 gold, 4 diamond.
function bestMedalRank(days: PlayedDay[]): number {
  const ranks = { bronze: 1, silver: 2, gold: 3, diamond: 4 };
  const cycles = new Set(days.map((day) => cycleInfo(day.date_key).cycleNumber));
  let best = 0;
  for (const cycle of cycles) {
    const medal = badgeForPoints(cyclePoints(days, cycle), cycle);
    if (medal) best = Math.max(best, ranks[medal]);
  }
  return best;
}

function progress(rule: string, current: number, goal: number): Achievement {
  return { rule, current: Math.min(current, goal), goal, unlocked: current >= goal };
}

// Every achievement border, with what unlocks it and how far along you are.
export function achievements(days: PlayedDay[]): Record<AchievementBorderId, Achievement> {
  const streak = bestStreak(days.map((day) => day.date_key));
  const medal = bestMedalRank(days);
  return {
    halo: progress('Play 7 days in a row', streak, 7),
    laurel: progress('Play 30 days in a row', streak, 30),
    spectrum: progress('Play 100 days', new Set(days.map((day) => day.date_key)).size, 100),
    gold: progress('Earn a Gold medal in a cycle', medal >= 3 ? 1 : 0, 1),
    diamond: progress('Earn a Diamond medal in a cycle', medal >= 4 ? 1 : 0, 1),
  };
}
