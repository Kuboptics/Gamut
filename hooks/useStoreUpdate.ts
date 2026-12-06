import Constants from 'expo-constants';
import { useEffect, useState } from 'react';

import { fetchStoreVersion, isNewerVersion } from '../lib/appStoreVersion';

// Whether to show the "Update available" banner on Today, and which
// version to name in it.
//
// Both values below live at the module level, outside React, so they last
// exactly as long as the app is running:
// - Apple is asked once per launch, however often Today is shown.
// - Closing the banner with X keeps it closed while the app runs (tab
//   switches included), and a full close and relaunch brings it back,
//   until the player has updated.
let lookup: Promise<string | null> | null = null;
let dismissedThisLaunch = false;

// The version of the app that's running, the same value Settings shows.
const CURRENT_VERSION = Constants.expoConfig?.version ?? '';

export function useStoreUpdate(): { version: string | null; dismiss: () => void } {
  const [storeVersion, setStoreVersion] = useState<string | null>(null);
  const [dismissed, setDismissed] = useState(dismissedThisLaunch);

  useEffect(() => {
    let active = true;
    lookup ??= fetchStoreVersion();
    lookup.then((version) => {
      if (active) setStoreVersion(version);
    });
    return () => {
      active = false;
    };
  }, []);

  function dismiss() {
    dismissedThisLaunch = true;
    setDismissed(true);
  }

  const show = !dismissed && storeVersion !== null && isNewerVersion(storeVersion, CURRENT_VERSION);
  return { version: show ? storeVersion : null, dismiss };
}
