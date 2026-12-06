import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  DETENT,
  displayZoomMultiplier,
  evRange,
  evToRaw,
  formatEv,
  formatZoom,
  lensButtons,
  meteringModes,
  rawToEv,
} from './cameraMath';

test('lensButtons: a triple camera gives its three lenses', () => {
  assert.deepEqual(lensButtons(0.5, [1, 5]), [0.5, 1, 5]);
});

test('lensButtons: a dual wide camera gives two lenses', () => {
  assert.deepEqual(lensButtons(0.5, [1]), [0.5, 1]);
});

test('lensButtons: a single lens camera gives just 1', () => {
  assert.deepEqual(lensButtons(1, []), [1]);
});

test('lensButtons: rounds to one decimal and drops duplicates', () => {
  assert.deepEqual(lensButtons(0.4999, [1.0001, 3, 3.0004]), [0.5, 1, 3]);
});

test('lensButtons: sorts switch points that arrive out of order', () => {
  assert.deepEqual(lensButtons(0.5, [5, 1]), [0.5, 1, 5]);
});

test('formatZoom: drops the zero below 1 and trailing .0 on whole numbers', () => {
  assert.equal(formatZoom(0.5), '.5');
  assert.equal(formatZoom(1), '1');
  assert.equal(formatZoom(2.44), '2.4');
  assert.equal(formatZoom(5), '5');
});

test('rawToEv and evToRaw round trip', () => {
  for (const ev of [-2, -0.5, 0, 0.3, 2]) {
    assert.ok(Math.abs(rawToEv(evToRaw(ev)) - ev) < 1e-9, `ev ${ev}`);
  }
});

test('rawToEv: the detent around 0 reads as exactly 0', () => {
  assert.equal(rawToEv(DETENT / 2), 0);
  assert.equal(rawToEv(-DETENT), 0);
});

test('formatEv: sign only when not zero, with a true minus sign', () => {
  assert.equal(formatEv(0), 'EV 0.0');
  assert.equal(formatEv(0.3), 'EV +0.3');
  assert.equal(formatEv(-1), 'EV −1.0');
  assert.equal(formatEv(-0.04), 'EV 0.0');
});

test('evRange: keeps the device range but never past plus or minus 2', () => {
  assert.deepEqual(evRange(-8, 8), { min: -2, max: 2 });
  assert.deepEqual(evRange(-1.5, 1.5), { min: -1.5, max: 1.5 });
  assert.deepEqual(evRange(-3, 1), { min: -2, max: 1 });
});

test('displayZoomMultiplier: a phone with an ultra wide lens shows its raw zoom halved', () => {
  // Triple camera: raw switch points 2 (wide) and 10 (5x telephoto).
  assert.equal(displayZoomMultiplier(true, [2, 10]), 0.5);
  assert.deepEqual(
    lensButtons(1 * displayZoomMultiplier(true, [2, 10]), [2, 10].map((f) => f * displayZoomMultiplier(true, [2, 10]))),
    [0.5, 1, 5],
  );
});

test('displayZoomMultiplier: no ultra wide lens means raw zoom is what the iPhone shows', () => {
  assert.equal(displayZoomMultiplier(false, [2]), 1);
  assert.equal(displayZoomMultiplier(false, []), 1);
});

test('displayZoomMultiplier: an ultra wide flag with no switch points falls back to 1', () => {
  assert.equal(displayZoomMultiplier(true, []), 1);
});

test('meteringModes: asks only for what the camera can do', () => {
  assert.deepEqual(meteringModes(true, true), ['AE', 'AF']);
  // Older front cameras have fixed focus: exposure only.
  assert.deepEqual(meteringModes(false, true), ['AE']);
  assert.deepEqual(meteringModes(true, false), ['AF']);
  assert.deepEqual(meteringModes(false, false), []);
});
