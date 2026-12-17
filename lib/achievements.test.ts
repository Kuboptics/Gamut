import assert from 'node:assert/strict';
import { test } from 'node:test';

import { achievements, bestStreak, playedDays } from './achievements';

// Consecutive day keys starting at `start`, `count` of them.
function days(start: string, count: number): string[] {
  const day = new Date(`${start}T12:00:00Z`);
  const keys: string[] = [];
  for (let i = 0; i < count; i++) {
    keys.push(day.toISOString().slice(0, 10));
    day.setUTCDate(day.getUTCDate() + 1);
  }
  return keys;
}

test('bestStreak: the longest run of days in a row, across months', () => {
  assert.equal(bestStreak([]), 0);
  assert.equal(bestStreak(['2026-12-01']), 1);
  assert.equal(bestStreak(['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05', '2026-12-06']), 3);
  assert.equal(bestStreak(['2026-11-30', '2026-12-01']), 2);
  // Order and repeats don't matter.
  assert.equal(bestStreak(['2026-12-03', '2026-12-01', '2026-12-02', '2026-12-02']), 3);
});

test('playedDays: one row per day with scores, averaged and rounded', () => {
  assert.deepEqual(
    playedDays({
      '2026-12-01': { scores: [80, 91] },
      '2026-12-02': { scores: [] },
    }),
    [{ date_key: '2026-12-01', average: 86 }]
  );
});

test('achievements: streaks and days played, with progress', () => {
  const rows = days('2026-09-01', 12).map((date_key) => ({ date_key, average: 50 }));
  const result = achievements(rows);
  assert.equal(result.halo.unlocked, true);
  assert.equal(result.halo.current, 7);
  assert.equal(result.halo.goal, 7);
  assert.equal(result.laurel.unlocked, false);
  assert.equal(result.laurel.current, 12);
  assert.equal(result.laurel.goal, 30);
  assert.equal(result.spectrum.unlocked, false);
  assert.equal(result.spectrum.current, 12);
  assert.equal(result.spectrum.goal, 100);
});

test('achievements: medals from any cycle', () => {
  // Cycle 4 is 6 to 15 Dec. Seven days at 90 make 7 x 140 = 980 points: Gold.
  const gold = days('2026-12-06', 7).map((date_key) => ({ date_key, average: 90 }));
  assert.equal(achievements(gold).gold.unlocked, true);
  assert.equal(achievements(gold).diamond.unlocked, false);
  // All ten days at 100 make 1,500 points: Diamond, which counts as Gold too.
  const diamond = days('2026-12-06', 10).map((date_key) => ({ date_key, average: 100 }));
  assert.equal(achievements(diamond).diamond.unlocked, true);
  assert.equal(achievements(diamond).gold.unlocked, true);
  assert.equal(achievements([]).gold.unlocked, false);
});
