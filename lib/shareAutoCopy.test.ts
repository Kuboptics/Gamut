import assert from 'node:assert/strict';
import { test } from 'node:test';

import { AUTO_COPY_WINDOW_MS, shouldCopyOnReturn } from './shareAutoCopy';

const sharedAt = 1_000_000;

test('shouldCopyOnReturn: yes when back within 10 minutes of the Story share', () => {
  assert.equal(AUTO_COPY_WINDOW_MS, 10 * 60 * 1000);
  assert.equal(shouldCopyOnReturn(sharedAt, sharedAt + 5_000), true);
  assert.equal(shouldCopyOnReturn(sharedAt, sharedAt + AUTO_COPY_WINDOW_MS), true);
});

test('shouldCopyOnReturn: no when back later than that', () => {
  assert.equal(shouldCopyOnReturn(sharedAt, sharedAt + AUTO_COPY_WINDOW_MS + 1), false);
});

test('shouldCopyOnReturn: no when no Story was shared', () => {
  assert.equal(shouldCopyOnReturn(null, sharedAt), false);
});
