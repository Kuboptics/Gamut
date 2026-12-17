import assert from 'node:assert/strict';
import { test } from 'node:test';

import { lastCycleResult, shouldShowCycleResults } from './cycleResults';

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
