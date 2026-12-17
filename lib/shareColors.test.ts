import assert from 'node:assert/strict';
import { test } from 'node:test';

import { storyBackground } from './shareColors';

test('storyBackground: day color dimmed on top, darker at the bottom', () => {
  assert.deepEqual(storyBackground('#C8643C'), { top: '#462315', bottom: '#1e0f09' });
});

test('storyBackground: white stays a dark gray', () => {
  assert.deepEqual(storyBackground('#FFFFFF'), { top: '#595959', bottom: '#262626' });
});

test('storyBackground: black stays black', () => {
  assert.deepEqual(storyBackground('#000000'), { top: '#000000', bottom: '#000000' });
});

test('storyBackground: lowercase hex works the same', () => {
  assert.deepEqual(storyBackground('#c8643c'), storyBackground('#C8643C'));
});
