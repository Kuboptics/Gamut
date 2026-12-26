import Constants from 'expo-constants';
import { useEffect, useState } from 'react';
import { Platform } from 'react-native';

import { canInstall, fetchStoreVersion, isNewerVersion, type StoreAnswer } from '../lib/appStoreVersion';

// Whether to show the "Update available" banner on Today, and which
// version to name in it.
//
// Both values below live at the module level, outside React, so they last
// exactly as long as the app is running:
// - Apple is asked once per launch, however often Today is shown.
// - Closing the banner with X keeps it closed while the app runs (tab
//   switches included), and a full close and relaunch brings it back,
//   until the player has updated.
let lookup: Promise<StoreAnswer | null> | null = null;
let dismissedThisLaunch = false;

// The version of the app that's running, the same value Settings shows.
const CURRENT_VERSION = Constants.expoConfig?.version ?? '';

// The iOS version on this phone, like "26.1".
const PHONE_OS = String(Platform.Version);

export function useStoreUpdate(): { version: string | null; dismiss: () => void } {
  const [store, setStore] = useState<StoreAnswer | null>(null);
  const [dismissed, setDismissed] = useState(dismissedThisLaunch);

  useEffect(() => {
    let active = true;
    lookup ??= fetchStoreVersion();
    lookup.then((answer) => {
      if (active) setStore(answer);
    });
    return () => {
      active = false;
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
