import assert from 'node:assert/strict';
import { test } from 'node:test';

import {
  borderLegend,
  creatorSerial,
  isWinnerOf,
  withBoardCrown,
  cycleColors,
  isAchievementBorderId,
  isChosenBorderId,
  isCreator,
  wornBorderId,
} from './borders';

test('wornBorderId: Winner during the cycle after the win, else the chosen border', () => {
  // Won cycle 4, so wears Winner all of cycle 5, over their chosen border.
  assert.equal(wornBorderId({ border: 'halo', winnerCycle: 5 }, 5), 'winner');
  assert.equal(wornBorderId({ border: null, winnerCycle: 5 }, 5), 'winner');
  // The Winner border has ended: back to the chosen border, or none.
  assert.equal(wornBorderId({ border: 'halo', winnerCycle: 4 }, 5), 'halo');
  assert.equal(wornBorderId({ border: null, winnerCycle: 4 }, 5), null);
  // An unknown word (say, from a newer app version) draws nothing.
  assert.equal(wornBorderId({ border: 'bezel', winnerCycle: null }, 5), null);
  // Winner can never be chosen as a lasting border.
  assert.equal(wornBorderId({ border: 'winner', winnerCycle: null }, 5), null);
});

test('Creator: worn like a chosen border, but never an achievement', () => {
  assert.equal(wornBorderId({ border: 'creator', winnerCycle: null }, 5), 'creator');
  // Winning still shows Winner over it for a cycle.
  assert.equal(wornBorderId({ border: 'creator', winnerCycle: 5 }, 5), 'winner');
  assert.equal(isChosenBorderId('creator'), true);
  assert.equal(isChosenBorderId('winner'), false);
  assert.equal(isAchievementBorderId('creator'), false);
});

test('isCreator: only Hadrien and Faith', () => {
  assert.equal(isCreator('3415dcd5-d3ff-4310-9fe1-d66ec697963c'), true);
  assert.equal(isCreator('e1b6c177-6fb9-4966-b104-e5fbef6be7a3'), true);
  // A test account of Hadrien's is not a creator.
  assert.equal(isCreator('7a646233-68c8-4b73-8680-88bc661360c0'), false);
  assert.equal(isCreator(null), false);
  assert.equal(isCreator(''), false);
});

test('creatorSerial: 1 for Hadrien, 2 for Faith, none for anyone else', () => {
  assert.equal(creatorSerial('3415dcd5-d3ff-4310-9fe1-d66ec697963c'), 1);
  assert.equal(creatorSerial('e1b6c177-6fb9-4966-b104-e5fbef6be7a3'), 2);
  assert.equal(creatorSerial('7a646233-68c8-4b73-8680-88bc661360c0'), null);
  assert.equal(creatorSerial(null), null);
});

test('isAchievementBorderId: only the five borders unlocked by playing', () => {
  assert.equal(isAchievementBorderId('laurel'), true);
  assert.equal(isAchievementBorderId('diamond'), true);
  assert.equal(isAchievementBorderId('winner'), false);
  assert.equal(isAchievementBorderId('starlight'), false);
  assert.equal(isAchievementBorderId(null), false);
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

test('borderLegend: winner, the cycle, and its dates', () => {
  assert.deepEqual(borderLegend(4), ['WINNER', 'CYCLE 4', '6-15 DEC']);
  // A cycle across two months names both.
  assert.deepEqual(borderLegend(3), ['WINNER', 'CYCLE 3', '26 NOV-5 DEC']);
});

test('withBoardCrown: a winner the board can see wears Winner before saving it', () => {
  // Won last cycle (cycle 4) but hasn't opened the app since: Winner anyway.
  // Current cycle 5: won cycle 4, nothing saved yet.
  assert.deepEqual(withBoardCrown(null, true, null, 5), { id: 'winner', lastCycle: 4 });
  assert.deepEqual(withBoardCrown({ id: 'creator', lastCycle: 4, serial: 1 }, true, 3, 5), {
    id: 'winner',
    lastCycle: 4,
  });
  // Already wearing it, or not a winner: unchanged.
  const halo = { id: 'halo' as const, lastCycle: 4 };
  assert.equal(withBoardCrown(halo, false, null, 5), halo);
  assert.equal(withBoardCrown(null, false, null, 5), null);
  const winner = { id: 'winner' as const, lastCycle: 4 };
  assert.equal(withBoardCrown(winner, true, 5, 5), winner);
  // Their phone saved the win and they chose another border: theirs.
  assert.equal(withBoardCrown(halo, true, -5, 5), halo);
  assert.equal(withBoardCrown(null, true, -5, 5), null);
});

test('a winner can wear another border: winner_cycle saved negative', () => {
  // Won, wearing their chosen Halo instead of Winner this cycle.
  assert.equal(wornBorderId({ border: 'halo', winnerCycle: -5 }, 5), 'halo');
  assert.equal(wornBorderId({ border: null, winnerCycle: -5 }, 5), null);
  // Still this cycle's winner either way (Winner stays pickable).
  assert.equal(isWinnerOf({ border: 'halo', winnerCycle: -5 }, 5), true);
  assert.equal(isWinnerOf({ border: null, winnerCycle: 5 }, 5), true);
  // Not after the cycle ends, and not for other players.
  assert.equal(isWinnerOf({ border: 'halo', winnerCycle: -5 }, 6), false);
  assert.equal(isWinnerOf({ border: 'halo', winnerCycle: 4 }, 5), false);
  assert.equal(isWinnerOf({ border: null, winnerCycle: null }, 5), false);
});
