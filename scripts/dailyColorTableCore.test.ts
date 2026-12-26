import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { test } from 'node:test';
import dailyColorTable from '../assets/dailyColorTable.json';
import { CYCLE_DAYS, cycleInfo } from '../lib/cycle';
import {
  CYCLE_GUARD_START,
  MIN_CYCLE_DELTA_E,
  MIN_DELTA_E,
  MIN_HUE_SEPARATION_FROM_YESTERDAY,
  deltaE2000,
  generateDailyColorTable,
  oklchHueSeparation,
} from './dailyColorTableCore';

// Note: an earlier design persisted resolved days to AsyncStorage, tagged
// with an ALGORITHM_VERSION so a stale/mismatched cache could be
// discarded and re-derived (see the version-mismatch and
// wrong-colors-in-a-matching-version tests that design called for). That
// whole persistence layer — hydrateRecentHistory, persistRecentHistory,
// ALGORITHM_VERSION, the timeout race — was removed in favor of the
// precomputed table below, which has no runtime cache and nothing to
// version-tag: assets/dailyColorTable.json is regenerated (and reviewed
// as a diff) by a human running scripts/generateDailyColorTable.ts, not
// silently discarded and rebuilt by a client at runtime. Those two tests
// don't apply to anything that still exists in this codebase.

test('deltaE2000 rejects a near-identical hex pair', () => {
  const distance = deltaE2000('#3A7FD5', '#3B80D6');
  assert.ok(distance < MIN_DELTA_E, `expected near-identical colors to read as too similar (< ${MIN_DELTA_E}), got ${distance}`);
});

test('deltaE2000 accepts a clearly distinct hex pair', () => {
  const distance = deltaE2000('#FF0000', '#00FFFF'); // red vs. cyan
  assert.ok(distance >= MIN_DELTA_E, `expected red vs. cyan to clear ${MIN_DELTA_E}, got ${distance}`);
});

test('oklchHueSeparation rejects two hues that are barely apart', () => {
  const separation = oklchHueSeparation('#3A7FD5', '#3B80D6');
  assert.ok(
    separation < MIN_HUE_SEPARATION_FROM_YESTERDAY,
    `expected near-identical hues to be under ${MIN_HUE_SEPARATION_FROM_YESTERDAY}°, got ${separation}`
  );
});

test('oklchHueSeparation accepts two clearly different hues', () => {
  const separation = oklchHueSeparation('#FF0000', '#00FFFF'); // red vs. cyan
  assert.ok(
    separation >= MIN_HUE_SEPARATION_FROM_YESTERDAY,
    `expected red vs. cyan hue separation to clear ${MIN_HUE_SEPARATION_FROM_YESTERDAY}°, got ${separation}`
  );
});

// This is the guarantee that matters most: assets/dailyColorTable.json is
// committed to version control and shown to real players, so an entry
// that's already in it must never change underneath them — even if
// someone later tweaks a constant above and reruns the generator without
// noticing the table already covers that date. Regenerating is allowed to
// *add* new days past the committed table's current length (that's the
// normal "extend coverage before it runs out" maintenance), but every
// index the committed file already has must come back byte-identical.
//
// If this test ever fails, the fix is almost never "update the test" —
// it means something changed the algorithm in a way that would rewrite a
// date that may already have been played, which is exactly what
// GUARD_EPOCH_DATE and this whole table exist to prevent.
test('regenerating the table reproduces every already-committed entry byte-identically', () => {
  const regenerated = generateDailyColorTable();

  assert.ok(
    regenerated.length >= dailyColorTable.length,
    `regenerated table (${regenerated.length} days) is shorter than the committed one (${dailyColorTable.length} days) — the committed file covers dates the current generator no longer produces`
  );

  for (let i = 0; i < dailyColorTable.length; i++) {
    assert.equal(
      regenerated[i],
      dailyColorTable[i],
      `index ${i} changed on regeneration: committed ${dailyColorTable[i]}, regenerated ${regenerated[i]} — this would rewrite a date that may already have been shown to a player`
    );
  }
});

// --- Ten distinct colors per cycle, from CYCLE_GUARD_START ---
// These read the committed file, because that is what players get.

// How many days of the table come before CYCLE_GUARD_START.
const FROZEN_DAYS = 161;

// The test above compares the generator with the committed file, so it
// can't notice if both changed together. This fingerprint of the days
// before the new rule can: it was taken before the rule existed.
test('days before the cycle guard never change', () => {
  const hash = createHash('sha256').update(JSON.stringify(dailyColorTable.slice(0, FROZEN_DAYS))).digest('hex');
  assert.equal(hash, '70535b202c583a8c56a213cd7fae6e9510b3c29cea249861b69f0f2aa6ae27a4');
});

test('the cycle guard starts on day 1 of cycle 7', () => {
  const info = cycleInfo(CYCLE_GUARD_START);
  assert.equal(info.cycleNumber, 7);
  assert.equal(info.dayInCycle, 1);
  const [year, month, day] = CYCLE_GUARD_START.split('-').map(Number);
  // Index 0 of the table is 2026-07-28.
  assert.equal((Date.UTC(year, month - 1, day) - Date.UTC(2026, 6, 28)) / 86_400_000, FROZEN_DAYS);
});

test('every pair in a cycle is clearly different', () => {
  // The last slice is a partial cycle (2 days), checked the same way.
  for (let start = FROZEN_DAYS; start < dailyColorTable.length; start += CYCLE_DAYS) {
    const cycle = dailyColorTable.slice(start, start + CYCLE_DAYS);
    for (let a = 0; a < cycle.length; a++) {
      for (let b = a + 1; b < cycle.length; b++) {
        const distance = deltaE2000(cycle[a], cycle[b]);
        assert.ok(distance >= MIN_CYCLE_DELTA_E, `index ${start + a} ${cycle[a]} and ${start + b} ${cycle[b]} are only ${distance} apart`);
      }
    }
  }
});

test('each new day is far from the 5 days before it', () => {
  for (let i = FROZEN_DAYS; i < dailyColorTable.length; i++) {
    for (let back = 1; back <= 5; back++) {
      const distance = deltaE2000(dailyColorTable[i], dailyColorTable[i - back]);
      assert.ok(distance >= 20, `index ${i} is only ${distance} from ${back} day(s) before`);
    }
  }
});

test('each new day has its own hue against the 3 days before it', () => {
  for (let i = FROZEN_DAYS; i < dailyColorTable.length; i++) {
    for (let back = 1; back <= 3; back++) {
      const separation = oklchHueSeparation(dailyColorTable[i], dailyColorTable[i - back]);
      assert.ok(separation >= 40, `index ${i} is only ${separation} degrees from ${back} day(s) before`);
    }
  }
});

test('the table keeps its length', () => {
  assert.equal(dailyColorTable.length, 3653);
});
