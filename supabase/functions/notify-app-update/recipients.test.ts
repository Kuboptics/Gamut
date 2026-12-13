import assert from 'node:assert/strict';
import { test } from 'node:test';

import { isNewerVersion, pickRecipients, shouldAnnounce } from './recipients.ts';

test('isNewerVersion compares number by number', () => {
  assert.equal(isNewerVersion('1.10.0', '1.9.0'), true);
  assert.equal(isNewerVersion('1.4', '1.4.0'), false);
  assert.equal(isNewerVersion('1.4.0b', '1.3.0'), false);
});

test('shouldAnnounce only for a version newer than every announced one', () => {
  assert.equal(shouldAnnounce('1.4.0', []), true);
  assert.equal(shouldAnnounce('1.4.0', ['1.4.0']), false);
  // Apple briefly answering with an older version must not send anything.
  assert.equal(shouldAnnounce('1.3.0', ['1.4.0']), false);
  assert.equal(shouldAnnounce('1.5.0', ['1.3.0', '1.4.0']), true);
  assert.equal(shouldAnnounce('bad', []), false);
});

test('pickRecipients keeps players behind or unknown, with a token', () => {
  const rows = [
    { expo_push_token: 'a', app_version: null },
    { expo_push_token: 'b', app_version: '1.3.0' },
    { expo_push_token: 'c', app_version: '1.4.0' },
    { expo_push_token: 'd', app_version: '1.5.0' },
    { expo_push_token: null, app_version: '1.2.0' },
  ];
  assert.deepEqual(pickRecipients(rows, '1.4.0'), ['a', 'b']);
});
