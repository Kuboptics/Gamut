import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { fetchStoreVersion, isNewerVersion } from '../lib/appStoreVersion';

// Whether to show the "Update available" banner on Today, and which
// version to name in it.
//
// The values below live at the module level, outside React, so they last
// exactly as long as the app is running:
// - Apple is asked when the app starts, and again when the player comes
//   back to Gamut (iOS can keep it paused in the background for days, so
//   a new release would otherwise go unseen). At most once every 5 minutes.
// - Closing the banner with X keeps it closed while the app runs (tab
//   switches included), and a full close and relaunch brings it back,
//   until the player has updated.
let lookup: Promise<string | null> | null = null;
let lastAskedAt = 0;
let dismissedThisLaunch = false;

const RECHECK_AFTER_MS = 5 * 60 * 1000;

// The version of the app that's running, the same value Settings shows.
const CURRENT_VERSION = Constants.expoConfig?.version ?? '';

function askApple(): Promise<string | null> {
  lastAskedAt = Date.now();
  lookup = fetchStoreVersion();
  return lookup;
}

export function useStoreUpdate(): { version: string | null; dismiss: () => void } {
  const [storeVersion, setStoreVersion] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(dismissedThisLaunch);

  useEffect(() => {
    let active = true;
    function show(version: string | null) {
      // A failed lookup (null) keeps whatever we already knew.
      if (active && version) setStoreVersion(version);
    }

    (lookup ?? askApple()).then(show);

    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && Date.now() - lastAskedAt >= RECHECK_AFTER_MS) {
        askApple().then(show);
      }
    });
    return () => {
      active = false;
      subscription.remove();
    };
  }, []);

  function dismiss() {
    dismissedThisLaunch = true;
    setDismissed(true);
  }

  const show = !dismissed && storeVersion !== null && isNewerVersion(storeVersion, CURRENT_VERSION);
  return { version: show ? storeVersion : null, dismiss };
}
