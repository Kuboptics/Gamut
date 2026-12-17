// Rules for the cycle results moment: the medal (and, for winners, the
// crown) shown once when a new cycle starts. See the last section of
// docs/superpowers/specs/2026-12-17-cycle-winner-crown-design.md.
// Kept free of React so they can be unit-tested.

import { badgeForPoints, cyclePoints, type Badge } from './cycle';
import { crownedUserIds, type PointsRow } from './leaderboardRanking';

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

// Your result for the cycle before `currentCycle`, from the higher of
// this phone's played days and the server's points for you (null signed
// out): the server knows rounds a new phone hasn't synced yet, and this
// phone knows rounds not uploaded yet.
export function combinedCycleResult(
  rows: { date_key: string; average: number }[],
  serverPoints: number | null,
  currentCycle: number
): { cycle: number; points: number; medal: Badge | null } {
  const local = lastCycleResult(rows, currentCycle);
  const points = Math.max(local.points, serverPoints ?? 0);
  return { cycle: local.cycle, points, medal: badgeForPoints(points, local.cycle) };
}

// Whether to remember that this cycle has nothing to celebrate, so the
// check isn't repeated every launch: only once the server has confirmed
// it (signed in). Signed out, history might still arrive, so not.
export function settleQuietly(signedIn: boolean, medal: Badge | null, crowned: boolean): boolean {
  return signedIn && medal === null && !crowned;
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

// Whether you won the cycle before `today`'s: the most points among you
// and your friends, ties included (the same rule as the leaderboard's
// crown, crownedUserIds). With no friends there is nobody to top, so no
// win. `rows` are everyone's played days, each with its player.
export function wonLastCycle(
  userId: string,
  friendIds: string[],
  rows: (PointsRow & { user_id: string })[],
  today: string
): boolean {
  if (friendIds.length === 0) return false;
  const rowsByUserId = new Map<string, PointsRow[]>();
  for (const row of rows) {
    rowsByUserId.set(row.user_id, [...(rowsByUserId.get(row.user_id) ?? []), row]);
  }
  return crownedUserIds([userId, ...friendIds], rowsByUserId, today).has(userId);
}
