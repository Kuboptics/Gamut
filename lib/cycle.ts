// The repeating points cycle for the friends leaderboard. Every played
// day earns BASE_POINTS_PER_DAY plus that day's average score (0-100), so
// 50-150 points a day; a missed day earns nothing. Points add up over one
// cycle, and the total decides the cycle's medal.
//
// Two eras:
// - Cycles 1 and 2 were 30-day cycles from CYCLE_ANCHOR. Cycle 2 was cut
//   short on the day the 10-day cycles started (it runs 2026-11-07 to
//   2026-11-25, 19 days).
// - From SHORT_CYCLES_START (cycle 3 onward), every cycle lasts CYCLE_DAYS
//   (10) days, with medal thresholds scaled to match.
// Past cycles keep their own length and thresholds, so nothing already
// earned changes.
//
// Plain functions only — no React, no Supabase — so the same math can run
// anywhere (leaderboard, profile, tests) and always agrees with itself.
//
// Date keys are the app's usual "YYYY-MM-DD" strings. All day counting
// here is done in UTC (see utcDayNumber below), the same pattern as
// lib/dailyColor.ts, so a daylight-saving change can never shift a day
// into the wrong cycle.

// PERMANENT. These define which days belong to which cycle. Changing any
// of them after release would silently rewrite every past cycle's result.
export const CYCLE_ANCHOR = '2026-10-08'; // first day of cycle number 1
export const LEGACY_CYCLE_DAYS = 30; // cycles 1 and 2, and anything before the anchor
export const SHORT_CYCLES_START = '2026-11-26'; // first day of the first 10-day cycle
export const FIRST_SHORT_CYCLE = 3; // the number of that first 10-day cycle
export const CYCLE_DAYS = 10; // the length of every cycle from SHORT_CYCLES_START
export const BASE_POINTS_PER_DAY = 50;

export type Badge = 'diamond' | 'gold' | 'silver' | 'bronze';
type BadgeThreshold = { badge: Badge; minPoints: number };

// Minimum cycle points for each medal in a 10-day cycle (out of a perfect
// 1,500). Ordered highest first: badgeForPoints returns the first one a
// total reaches. Roughly 3, 5 to 6, 8 and all 10 played days.
export const BADGE_THRESHOLDS: readonly BadgeThreshold[] = [
  { badge: 'diamond', minPoints: 1250 },
  { badge: 'gold', minPoints: 950 },
  { badge: 'silver', minPoints: 650 },
  { badge: 'bronze', minPoints: 300 },
];

// The thresholds of the 30-day era (cycles 1 and 2), kept so medals from
// those cycles are still judged by the rules they were played under.
export const LEGACY_BADGE_THRESHOLDS: readonly BadgeThreshold[] = [
  { badge: 'diamond', minPoints: 3750 },
  { badge: 'gold', minPoints: 2800 },
  { badge: 'silver', minPoints: 1900 },
  { badge: 'bronze', minPoints: 950 },
];

const MS_PER_DAY = 86_400_000;

// Turns "YYYY-MM-DD" into a whole day count (days since 1970-01-01).
// Date.UTC has no time zone and no daylight saving, so each calendar day
// is exactly MS_PER_DAY apart and the division always lands on a whole
// number.
function utcDayNumber(dateKey: string): number {
  const [year, month, day] = dateKey.split('-').map(Number);
  return Date.UTC(year, month - 1, day) / MS_PER_DAY;
}

// The reverse of utcDayNumber: a day count back into "YYYY-MM-DD". Reads
// the UTC parts on purpose — the device's local time zone could otherwise
// move the date by one.
function dateKeyFromUtcDayNumber(dayNumber: number): string {
  const date = new Date(dayNumber * MS_PER_DAY);
  const year = date.getUTCFullYear();
  const month = String(date.getUTCMonth() + 1).padStart(2, '0');
  const day = String(date.getUTCDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

const ANCHOR_DAY_NUMBER = utcDayNumber(CYCLE_ANCHOR);
const SHORT_START_DAY_NUMBER = utcDayNumber(SHORT_CYCLES_START);

// The first and last day (as day numbers) of a given cycle.
function cycleDayRange(cycleNumber: number): { start: number; end: number } {
  if (cycleNumber >= FIRST_SHORT_CYCLE) {
    const start = SHORT_START_DAY_NUMBER + (cycleNumber - FIRST_SHORT_CYCLE) * CYCLE_DAYS;
    return { start, end: start + CYCLE_DAYS - 1 };
  }
  const start = ANCHOR_DAY_NUMBER + (cycleNumber - 1) * LEGACY_CYCLE_DAYS;
  // The last 30-day cycle ends the day before the 10-day cycles begin.
  const end = cycleNumber === FIRST_SHORT_CYCLE - 1 ? SHORT_START_DAY_NUMBER - 1 : start + LEGACY_CYCLE_DAYS - 1;
  return { start, end };
}

// The first and last date key of a given cycle. Cycle 1 starts on
// CYCLE_ANCHOR; cycle 0 is the 30 days just before it, and so on.
export function cycleRangeFor(cycleNumber: number): { startKey: string; endKey: string } {
  const { start, end } = cycleDayRange(cycleNumber);
  return { startKey: dateKeyFromUtcDayNumber(start), endKey: dateKeyFromUtcDayNumber(end) };
}

// How many days a given cycle lasts: 10 from cycle 3, 30 before (19 for
// the shortened cycle 2).
export function cycleLength(cycleNumber: number): number {
  const { start, end } = cycleDayRange(cycleNumber);
  return end - start + 1;
}

// Which cycle a day falls in, and where in that cycle it sits.
// dayInCycle runs from 1; daysLeft is how many days come after this one.
export function cycleInfo(dateKey: string): {
  cycleNumber: number;
  dayInCycle: number;
  daysLeft: number;
  startKey: string;
  endKey: string;
} {
  const dayNumber = utcDayNumber(dateKey);
  // Math.floor (not a plain division or %) so dates before an era's start
  // round down instead of wrongly landing in the next cycle.
  const cycleNumber =
    dayNumber >= SHORT_START_DAY_NUMBER
      ? Math.floor((dayNumber - SHORT_START_DAY_NUMBER) / CYCLE_DAYS) + FIRST_SHORT_CYCLE
      : Math.floor((dayNumber - ANCHOR_DAY_NUMBER) / LEGACY_CYCLE_DAYS) + 1;
  const { start, end } = cycleDayRange(cycleNumber);
  return {
    cycleNumber,
    dayInCycle: dayNumber - start + 1,
    daysLeft: end - dayNumber,
    ...cycleRangeFor(cycleNumber),
  };
}

// The medal thresholds a given cycle is judged by.
export function thresholdsForCycle(cycleNumber: number): readonly BadgeThreshold[] {
  return cycleNumber >= FIRST_SHORT_CYCLE ? BADGE_THRESHOLDS : LEGACY_BADGE_THRESHOLDS;
}

// Points for one played day: the base plus the day's average, rounded
// and kept within 0-100 so a bad value can never inflate or sink a total.
// A non-number average counts as 0 rather than turning the sum into NaN.
export function pointsForDay(average: number): number {
  const safeAverage = Number.isFinite(average) ? Math.min(100, Math.max(0, Math.round(average))) : 0;
  return BASE_POINTS_PER_DAY + safeAverage;
}

// Total points for one cycle. Rows outside the cycle are ignored, and
// each date_key counts at most once (the first row seen for it), so a
// duplicated row can never double a day. A missed day simply has no row.
export function cyclePoints(rows: { date_key: string; average: number }[], cycleNumber: number): number {
  const { startKey, endKey } = cycleRangeFor(cycleNumber);
  const countedDateKeys = new Set<string>();
  let total = 0;
  for (const row of rows) {
    // "YYYY-MM-DD" strings sort the same as the dates they name, so a
    // plain string comparison checks the range.
    if (row.date_key < startKey || row.date_key > endKey) continue;
    if (countedDateKeys.has(row.date_key)) continue;
    countedDateKeys.add(row.date_key);
    total += pointsForDay(row.average);
  }
  return total;
}

// The medal a cycle total earns, or null below Bronze. Judged by the
// given cycle's own thresholds; without a cycle number, by the 10-day
// thresholds used from cycle 3 on.
export function badgeForPoints(points: number, cycleNumber: number = FIRST_SHORT_CYCLE): Badge | null {
  return thresholdsForCycle(cycleNumber).find((threshold) => points >= threshold.minPoints)?.badge ?? null;
}
