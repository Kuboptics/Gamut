import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { AppState, Platform } from 'react-native';

import { canInstall, fetchStoreVersion, isNewerVersion, type StoreAnswer } from '../lib/appStoreVersion';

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
let lookup: Promise<StoreAnswer | null> | null = null;
let lastAskedAt = 0;
let dismissedThisLaunch = false;

const RECHECK_AFTER_MS = 5 * 60 * 1000;

// The version of the app that's running, the same value Settings shows.
const CURRENT_VERSION = Constants.expoConfig?.version ?? '';

// The iOS version on this phone, like "26.1".
const PHONE_OS = String(Platform.Version);

function askApple(): Promise<StoreAnswer | null> {
  lastAskedAt = Date.now();
  lookup = fetchStoreVersion();
  return lookup;
}

export function useStoreUpdate(): { version: string | null; dismiss: () => void } {
  const [store, setStore] = useState<StoreAnswer | null>(null);
  const [dismissed, setDismissed] = useState(dismissedThisLaunch);

  useEffect(() => {
    let active = true;
    function show(answer: StoreAnswer | null) {
      // A failed lookup (null) keeps whatever we already knew.
      if (active && answer) setStore(answer);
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

  // Only for a newer version that this phone's iOS can actually install.
  const show =
    !dismissed &&
    store !== null &&
    isNewerVersion(store.version, CURRENT_VERSION) &&
    canInstall(store.minimumOs, PHONE_OS);
  return { version: show ? store.version : null, dismiss };
}
