import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useRef, useState } from 'react';

import { useAuth } from '../context/AuthContext';
import { useHistory, type StoredHistory } from '../context/HistoryContext';
import { saveWinnerCycle } from '../lib/borderData';
import { cycleInfo, type Badge } from '../lib/cycle';
import { lastCycleResult, shouldShowCycleResults } from '../lib/cycleResults';
import { todayKey } from '../lib/streak';
import { fetchMyWinnerStatus } from '../lib/winnerStatus';
import { withTimeout } from '../lib/withTimeout';

// The cycle results moment, for real: once a new cycle has started, the
// first time you open Today you see your medal for the cycle that just
// ended, and the crown if you won it. Played once per cycle on this phone.
// See components/CycleResultsMoment.tsx and lib/cycleResults.ts.
//
// - The medal comes from your played days on this phone.
// - Winning needs the server (you and your friends' points); signed out,
//   there is no win. If that check fails, nothing plays this launch and it
//   is tried again next time, rather than showing a medal without a crown
//   you earned.
// - A win saves the Winner border for this cycle (profiles.winner_cycle)
//   before the moment plays, so its last line ("You wear the Winner border
//   all of Cycle N") is already true. If that save fails, nothing plays
//   and it is tried again next launch.

export type CycleResults = { cycle: number; points: number; medal: Badge | null; crowned: boolean };

// The cycle the moment last played in, per account ('local' signed out).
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
  const [results, setResults] = useState<CycleResults | null>(null);
  const [visible, setVisible] = useState(false);
  // A check is running; and the account and cycle already settled this
  // launch (played, already seen, or failed), so it isn't checked again.
  const running = useRef(false);
  const settled = useRef<string | null>(null);
  // Whether you won, once known for this account and cycle, so history
  // arriving later (synced from the cloud) doesn't ask the server again.
  const crownedFor = useRef<{ key: string; crowned: boolean } | null>(null);
  // The latest history, and a nudge to check again if it changed while a
  // check was running.
  const latestHistory = useRef(history);
  const [recheck, setRecheck] = useState(0);
  useEffect(() => {
    latestHistory.current = history;
  }, [history]);

  useEffect(() => {
    if (!authLoaded || !historyLoaded || running.current) return;
    const currentCycle = cycleInfo(todayKey()).cycleNumber;
    if (currentCycle < 2) return;
    const key = `${userId ?? 'local'}:${currentCycle}`;
    if (settled.current === key) return;

    running.current = true;
    const startHistory = history;
    (async () => {
      try {
        const seenRaw = await AsyncStorage.getItem(cycleResultsSeenKey(userId));
        const seen = seenRaw === null ? null : Number(seenRaw);
        if (seen === currentCycle) {
          settled.current = key;
          return;
        }
        if (crownedFor.current?.key !== key) {
          const crowned = userId ? (await withTimeout(fetchMyWinnerStatus(userId))).crowned : false;
          crownedFor.current = { key, crowned };
        }
        const crowned = crownedFor.current.crowned;
        const result = lastCycleResult(historyRows(latestHistory.current), currentCycle);
        // Nothing to celebrate (yet: synced history may still bring a
        // medal), so not settled.
        if (!shouldShowCycleResults(result.medal, crowned, seen, currentCycle)) return;

        if (crowned && userId) await saveWinnerCycle(userId, currentCycle);
        await AsyncStorage.setItem(cycleResultsSeenKey(userId), String(currentCycle));
        settled.current = key;
        setResults({ ...result, crowned });
        setVisible(true);
      } catch (error) {
        console.warn('[cycle results] check failed', (error as Error)?.message ?? error);
        settled.current = key;
      } finally {
        running.current = false;
        if (latestHistory.current !== startHistory) setRecheck((count) => count + 1);
      }
    })();
  }, [authLoaded, historyLoaded, history, userId, recheck]);

  return { results, visible, close: () => setVisible(false) };
}
