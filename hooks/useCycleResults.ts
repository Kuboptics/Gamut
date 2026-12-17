import AsyncStorage from '@react-native-async-storage/async-storage';
import { useIsFocused } from '@react-navigation/native';
import { useEffect, useRef, useState } from 'react';

import { useAuth } from '../context/AuthContext';
import { useHistory, type StoredHistory } from '../context/HistoryContext';
import { saveWinnerCycle } from '../lib/borderData';
import { cycleInfo, type Badge } from '../lib/cycle';
import { combinedCycleResult, settleQuietly, shouldShowCycleResults } from '../lib/cycleResults';
import { fetchLastCycleStatus } from '../lib/winnerStatus';
import { withTimeout } from '../lib/withTimeout';
import { useDayKey } from './useDayKey';

// The cycle results moment, for real: once a new cycle has started, you
// see your medal for the cycle that just ended, and the crown if you won
// it, the next time Today is in front (never over the camera, a result or
// another tab). Played once per cycle on this phone. See
// components/CycleResultsMoment.tsx and lib/cycleResults.ts.
//
// - Checked when the app starts, when the day changes (also after the
//   phone slept through midnight), and when your history changes (synced
//   from the cloud on a new phone).
// - Your points are the higher of this phone's and the server's; winning
//   needs the server (you and your friends' points). Signed out, there is
//   no win. If the server check fails or takes over 4 seconds, nothing
//   plays and it is tried again next launch, rather than showing a medal
//   without a crown you earned.
// - A win saves the Winner border for this cycle (profiles.winner_cycle)
//   before the moment plays, so its last line ("You wear the Winner border
//   all of Cycle N") is already true. If that save fails, nothing plays
//   and it is tried again next launch.
// - Signed in with nothing to celebrate, the cycle is remembered as done,
//   so the check isn't repeated every launch.

export type CycleResults = { cycle: number; points: number; medal: Badge | null; crowned: boolean };

// How long the server check may take before it gives up for this launch.
const CHECK_TIMEOUT_MS = 4000;

// The cycle the moment last played (or was settled) in, per account
// ('local' signed out).
export function cycleResultsSeenKey(userId: string | null): string {
  return `gamut.cycleResultsSeen.${userId ?? 'local'}`;
}

// Your played days as { date_key, average }, from this phone's history.
export function historyRows(history: StoredHistory): { date_key: string; average: number }[] {
  return Object.entries(history).map(([dateKey, record]) => ({
    date_key: dateKey,
    average: record.scores.length
      ? Math.round(record.scores.reduce((sum, score) => sum + score, 0) / record.scores.length)
      : 0,
  }));
}

export function useCycleResults(): { results: CycleResults | null; visible: boolean; close: () => void } {
  const { user, isLoaded: authLoaded } = useAuth();
  const { history, isLoaded: historyLoaded } = useHistory();
  const userId = user?.id ?? null;
  const dayKey = useDayKey();
  // Today is the screen in front (no camera, result or other tab over it).
  const isFocused = useIsFocused();

  // Results ready to play, for an account and cycle; and whether they are
  // on screen.
  const [ready, setReady] = useState<{ key: string; userId: string | null; results: CycleResults } | null>(null);
  const [visible, setVisible] = useState(false);
  const shownKey = useRef<string | null>(null);

  // A check is running; and the account and cycle already settled this
  // launch (ready, already seen, or failed), so it isn't checked again.
  const running = useRef(false);
  const settled = useRef<string | null>(null);
  // The server's answer, once known for this account and cycle, so
  // history arriving later doesn't ask the server again.
  const statusFor = useRef<{ key: string; crowned: boolean; points: number | null } | null>(null);
  // The latest history and account, for checks still running when they
  // change.
  const latestHistory = useRef(history);
  const latestUserId = useRef(userId);
  const [recheck, setRecheck] = useState(0);
  useEffect(() => {
    latestHistory.current = history;
  }, [history]);
  useEffect(() => {
    latestUserId.current = userId;
  }, [userId]);

  useEffect(() => {
    if (!authLoaded || !historyLoaded || running.current) return;
    const currentCycle = cycleInfo(dayKey).cycleNumber;
    if (currentCycle < 2) return;
    const key = `${userId ?? 'local'}:${currentCycle}`;
    if (settled.current === key) return;

    running.current = true;
    const startHistory = history;
    const seenKey = cycleResultsSeenKey(userId);
    (async () => {
      try {
        const seenRaw = await AsyncStorage.getItem(seenKey);
        const seen = seenRaw === null ? null : Number(seenRaw);
        if (seen === currentCycle) {
          settled.current = key;
          return;
        }
        if (statusFor.current?.key !== key) {
          const status = userId
            ? await withTimeout(fetchLastCycleStatus(userId), CHECK_TIMEOUT_MS)
            : { crowned: false, points: null };
          statusFor.current = { key, ...status };
        }
        const { crowned, points } = statusFor.current;
        const result = combinedCycleResult(historyRows(latestHistory.current), points, currentCycle);
        if (!shouldShowCycleResults(result.medal, crowned, seen, currentCycle)) {
          if (settleQuietly(userId !== null, result.medal, crowned)) {
            await AsyncStorage.setItem(seenKey, String(currentCycle));
            settled.current = key;
          }
          return;
        }
        if (crowned && userId) await saveWinnerCycle(userId, currentCycle);
        // Signed out or switched account meanwhile: not this account's.
        if (latestUserId.current !== userId) return;
        settled.current = key;
        setReady({ key, userId, results: { ...result, crowned } });
      } catch (error) {
        console.warn('[cycle results] check failed', (error as Error)?.message ?? error);
        settled.current = key;
      } finally {
        running.current = false;
        if (latestHistory.current !== startHistory) setRecheck((count) => count + 1);
      }
    })();
  }, [authLoaded, historyLoaded, history, userId, dayKey, recheck]);

  // Plays once ready, as soon as Today is in front, and remembers it.
  useEffect(() => {
    if (!ready || ready.userId !== userId || !isFocused || shownKey.current === ready.key) return;
    shownKey.current = ready.key;
    AsyncStorage.setItem(cycleResultsSeenKey(ready.userId), String(ready.results.cycle + 1)).catch(() => {});
    setVisible(true);
  }, [ready, userId, isFocused]);

  return { results: ready?.results ?? null, visible, close: () => setVisible(false) };
}
