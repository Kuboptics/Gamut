import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

import { CARD_SHADOW, STICKER_PADDING, shadowFits } from './shareLayout';

test('shadowFits: the sticker margin holds the whole card shadow', () => {
  assert.equal(shadowFits(STICKER_PADDING, CARD_SHADOW), true);
});

test('shadowFits: a 24 pt margin cuts a shadow blurred 36 pt and dropped 18 pt', () => {
  assert.equal(shadowFits({ top: 24, side: 24, bottom: 24 }, { offsetY: 18, blur: 36 }), false);
});

test('share card text ignores the iPhone Text Size setting (the card has a fixed size)', () => {
  // Run from the project folder, like every test here.
  const source = readFileSync('components/ShareCard.tsx', 'utf8');
  const texts = source.match(/<Text\b/g) ?? [];
  const fixed = source.match(/<Text\b[^>]*allowFontScaling=\{false\}/g) ?? [];
  assert.ok(texts.length > 0);
  assert.equal(fixed.length, texts.length);
});
