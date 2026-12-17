// Rules for the cycle results moment: the medal (and, for winners, the
// crown) shown once when a new cycle starts. See the last section of
// docs/superpowers/specs/2026-12-17-cycle-winner-crown-design.md.
// Kept free of React so they can be unit-tested.

import { badgeForPoints, cyclePoints, type Badge } from './cycle';

// Your points and medal in the cycle before `currentCycle`, from your
// played days (each row a date and that day's average score).
export function lastCycleResult(
  rows: { date_key: string; average: number }[],
  currentCycle: number
): { cycle: number; points: number; medal: Badge | null } {
  const cycle = currentCycle - 1;
  const points = cyclePoints(rows, cycle);
  return { cycle, points, medal: badgeForPoints(points, cycle) };
}

// Whether to play the moment: only with something to celebrate (a medal
// or the crown), and only once per cycle (seenCycle is the cycle it last
// played in on this phone).
export function shouldShowCycleResults(
  medal: Badge | null,
  crowned: boolean,
  seenCycle: number | null,
  currentCycle: number
): boolean {
  return (medal !== null || crowned) && seenCycle !== currentCycle;
}
