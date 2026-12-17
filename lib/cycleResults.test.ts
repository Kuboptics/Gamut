import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  combinedCycleResult,
  lastCycleResult,
  settleQuietly,
  shouldShowCycleResults,
  wonLastCycle,
} from './cycleResults';

// Cycle 4 is 2026-12-06 to 2026-12-15. A played day is worth 50 + its
// average, so these averages give exact totals.
function rowsWorth(total: number): { date_key: string; average: number }[] {
  const rows: { date_key: string; average: number }[] = [];
  let left = total;
  for (let day = 6; left > 0; day++) {
    const points = Math.min(150, left);
    rows.push({ date_key: `2026-12-${String(day).padStart(2, '0')}`, average: points - 50 });
    left -= points;
  }
  return rows;
}

test('lastCycleResult: medal for the cycle that just ended', () => {
  assert.deepEqual(lastCycleResult(rowsWorth(299), 5), { cycle: 4, points: 299, medal: null });
  assert.deepEqual(lastCycleResult(rowsWorth(300), 5), { cycle: 4, points: 300, medal: 'bronze' });
  assert.deepEqual(lastCycleResult(rowsWorth(950), 5), { cycle: 4, points: 950, medal: 'gold' });
});

test('lastCycleResult: days outside that cycle do not count', () => {
  const rows = [...rowsWorth(300), { date_key: '2026-12-16', average: 100 }, { date_key: '2026-12-05', average: 100 }];
  assert.deepEqual(lastCycleResult(rows, 5), { cycle: 4, points: 300, medal: 'bronze' });
});

test('shouldShowCycleResults: a medal or a crown, once per cycle', () => {
  assert.equal(shouldShowCycleResults('gold', false, null, 5), true);
  assert.equal(shouldShowCycleResults(null, true, null, 5), true);
  assert.equal(shouldShowCycleResults(null, false, null, 5), false);
  assert.equal(shouldShowCycleResults('gold', true, 5, 5), false);
  assert.equal(shouldShowCycleResults('gold', false, 4, 5), true);
});

// Cycle 4 ended on 2026-12-15, so 2026-12-16 is the first day of cycle 5.
const CYCLE_5_DAY = '2026-12-16';
function playerRows(userId: string, total: number) {
  return rowsWorth(total).map((row) => ({ ...row, user_id: userId }));
}

test('wonLastCycle: the top scorer among you and your friends', () => {
  const rows = [...playerRows('me', 950), ...playerRows('ana', 600)];
  assert.equal(wonLastCycle('me', ['ana'], rows, CYCLE_5_DAY), true);
  assert.equal(wonLastCycle('ana', ['me'], rows, CYCLE_5_DAY), false);
});

test('wonLastCycle: a tie at the top is a win for each', () => {
  const rows = [...playerRows('me', 600), ...playerRows('ana', 600)];
  assert.equal(wonLastCycle('me', ['ana'], rows, CYCLE_5_DAY), true);
});

test('wonLastCycle: no friends, no win (nobody to top)', () => {
  assert.equal(wonLastCycle('me', [], playerRows('me', 950), CYCLE_5_DAY), false);
});

test('wonLastCycle: nobody wins a cycle nobody played', () => {
  assert.equal(wonLastCycle('me', ['ana'], [], CYCLE_5_DAY), false);
});

test("combinedCycleResult: the higher of this phone's points and the server's", () => {
  // A new phone whose history hasn't synced: the server knows the medal.
  assert.deepEqual(combinedCycleResult([], 950, 5), { cycle: 4, points: 950, medal: 'gold' });
  // A round played offline and not uploaded yet: this phone knows more.
  assert.deepEqual(combinedCycleResult(rowsWorth(650), 300, 5), { cycle: 4, points: 650, medal: 'silver' });
  // Signed out: no server points.
  assert.deepEqual(combinedCycleResult(rowsWorth(300), null, 5), { cycle: 4, points: 300, medal: 'bronze' });
});

test('settleQuietly: remember "nothing to show" only when the server has confirmed it', () => {
  assert.equal(settleQuietly(true, null, false), true);
  // Signed out, history may still come: check again later.
  assert.equal(settleQuietly(false, null, false), false);
  // Something to show is never settled quietly.
  assert.equal(settleQuietly(true, 'bronze', false), false);
  assert.equal(settleQuietly(true, null, true), false);
});
