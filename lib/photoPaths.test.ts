import assert from 'node:assert/strict';
import { test } from 'node:test';

import { rebasePhotoUri } from './photoPaths';

const OLD = 'file:///var/mobile/Containers/Data/Application/OLD-ID/Documents/round-photos/1700-42.jpg';
const NOW = 'file:///var/mobile/Containers/Data/Application/NEW-ID/Documents/';

test('rebasePhotoUri: a photo saved before an update points at the new folder', () => {
  assert.equal(
    rebasePhotoUri(OLD, NOW),
    'file:///var/mobile/Containers/Data/Application/NEW-ID/Documents/round-photos/1700-42.jpg',
  );
});

test('rebasePhotoUri: a photo already in the current folder is unchanged', () => {
  const current = `${NOW}round-photos/1700-42.jpg`;
  assert.equal(rebasePhotoUri(current, NOW), current);
});

test('rebasePhotoUri: works when the folder is given without a trailing slash', () => {
  assert.equal(rebasePhotoUri(OLD, NOW.slice(0, -1)), `${NOW}round-photos/1700-42.jpg`);
});

test('rebasePhotoUri: an address outside round-photos is left alone', () => {
  const other = 'file:///var/mobile/Containers/Data/Application/OLD-ID/Library/Caches/Camera/abc.jpg';
  assert.equal(rebasePhotoUri(other, NOW), other);
  assert.equal(rebasePhotoUri('https://example.com/a.jpg', NOW), 'https://example.com/a.jpg');
});
