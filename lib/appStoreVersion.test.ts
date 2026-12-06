import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bannerFits, isNewerVersion } from './appStoreVersion';

test('bannerFits: not on iPhone SE height screens, where Today is already full', () => {
  assert.equal(bannerFits(667), false); // iPhone SE (2nd and 3rd gen), 8
  assert.equal(bannerFits(568), false); // iPhone SE (1st gen)
});

test('bannerFits: yes on every other current iPhone', () => {
  assert.equal(bannerFits(812), true); // 13 mini
  assert.equal(bannerFits(844), true); // 14
  assert.equal(bannerFits(932), true); // Pro Max
});

test('isNewerVersion: a higher store version is newer', () => {
  assert.equal(isNewerVersion('1.3.0', '1.2.0'), true);
  assert.equal(isNewerVersion('2.0.0', '1.9.9'), true);
});

test('isNewerVersion: the same or an older store version is not newer', () => {
  assert.equal(isNewerVersion('1.2.0', '1.2.0'), false);
  assert.equal(isNewerVersion('1.2.0', '1.3.0'), false);
});

test('isNewerVersion: compares numbers, not text', () => {
  assert.equal(isNewerVersion('1.10.0', '1.9.0'), true);
});

test('isNewerVersion: a missing part counts as 0', () => {
  assert.equal(isNewerVersion('1.3', '1.3.0'), false);
  assert.equal(isNewerVersion('1.3.1', '1.3'), true);
});

test('isNewerVersion: anything unreadable never shows the banner', () => {
  assert.equal(isNewerVersion('abc', '1.2.0'), false);
  assert.equal(isNewerVersion('', '1.2.0'), false);
  assert.equal(isNewerVersion('1.3.0', ''), false);
  assert.equal(isNewerVersion('1.3.0-beta', '1.2.0'), false);
});
