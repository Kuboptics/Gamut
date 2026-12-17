import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { todayKey } from '../lib/streak';

// How often an open app checks whether the day has changed.
const CHECK_INTERVAL_MS = 60 * 1000;

// Today's "YYYY-MM-DD" key, updated when the day changes: checked every
// minute while the app is open, and at once when it comes back to the
// front (a phone often sleeps through midnight with Gamut in the
// background, and timers don't run then). Screens that depend on the day
// or the cycle read it so they redraw when it moves on.
export function useDayKey(): string {
  const [dayKey, setDayKey] = useState(todayKey);
  useEffect(() => {
    const check = () => setDayKey(todayKey());
    const interval = setInterval(check, CHECK_INTERVAL_MS);
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active') check();
    });
    return () => {
      clearInterval(interval);
      subscription.remove();
    };
  }, []);
  return dayKey;
}
