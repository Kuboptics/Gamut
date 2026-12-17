import assert from 'node:assert/strict';
import { test } from 'node:test';

import { activeBorder, cycleColors, defaultBorderFor } from './winnerBorders';

test('activeBorder: only a valid border saved for the current cycle shows', () => {
  assert.equal(activeBorder({ border: 'halo', cycle: 5 }, 5), 'halo');
  assert.equal(activeBorder({ border: 'halo', cycle: 4 }, 5), null);
  assert.equal(activeBorder({ border: 'bezel', cycle: 5 }, 5), null);
  assert.equal(activeBorder({ border: null, cycle: null }, 5), null);
});

test('defaultBorderFor: a repeat winner keeps their last border, else Starlight', () => {
  assert.equal(defaultBorderFor({ border: 'laurel', cycle: 3 }), 'laurel');
  assert.equal(defaultBorderFor({ border: null, cycle: null }), 'starlight');
  assert.equal(defaultBorderFor({ border: 'junk', cycle: 3 }), 'starlight');
});

test('cycleColors: the ten day colors of a cycle, in order', () => {
  assert.deepEqual(cycleColors(4), [
    '#33AB38',
    '#4DCEF0',
    '#ED32ED',
    '#B8A237',
    '#561EC5',
    '#D0594F',
    '#4ED2A9',
    '#6AB5D6',
    '#C073D0',
    '#CBBA56',
  ]);
});
