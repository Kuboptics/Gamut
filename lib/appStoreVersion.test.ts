import assert from 'node:assert/strict';
import { test } from 'node:test';

import { bannerFits, canInstall, isNewerVersion, readStoreAnswer } from './appStoreVersion';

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

test('canInstall: the phone must have at least the minimum iOS', () => {
  assert.equal(canInstall('16.4', '15.8.3'), false);
  assert.equal(canInstall('16.4', '16.3.1'), false);
  assert.equal(canInstall('16.4', '16.4'), true);
  assert.equal(canInstall('16.4', '16.4.1'), true);
  assert.equal(canInstall('16.4', '26.1'), true);
});

test('canInstall: when either version is unknown, the banner behaves as before', () => {
  assert.equal(canInstall(null, '15.8'), true);
  assert.equal(canInstall('16.4', ''), true);
  assert.equal(canInstall('soon', '15.8'), true);
});

test('readStoreAnswer: takes the version and the minimum iOS from Apple', () => {
  const answer = { resultCount: 1, results: [{ version: '1.5.0', minimumOsVersion: '16.4' }] };
  assert.deepEqual(readStoreAnswer(answer), { version: '1.5.0', minimumOs: '16.4' });
});

test('readStoreAnswer: a missing minimum iOS is null, a missing version is no answer', () => {
  assert.deepEqual(readStoreAnswer({ results: [{ version: '1.5.0' }] }), { version: '1.5.0', minimumOs: null });
  assert.equal(readStoreAnswer({ results: [] }), null);
  assert.equal(readStoreAnswer({ results: [{ minimumOsVersion: '16.4' }] }), null);
  assert.equal(readStoreAnswer(null), null);
});
