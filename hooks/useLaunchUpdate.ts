import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';

import { isServedFromDevServer } from '../lib/devServer';

// How long the splash screen waits to hear whether an update exists. Kept
// short because this runs on every cold launch, including offline ones:
// with no answer by then, the app simply opens as it is.
const CHECK_BUDGET_MS = 2500;
// Once an update is known to exist, how long the splash waits for it to
// download. A slow download keeps going in the background and applies on
// the next launch instead, so nobody is stuck on the splash screen.
const DOWNLOAD_BUDGET_MS = 6000;

// Only real installs (App Store or internal builds) receive updates. A
// development build loaded from the computer never does.
function canReceiveUpdates(): boolean {
  return Updates.isEnabled && !__DEV__ && !isServedFromDevServer();
}

// Makes a published update show on the very first launch instead of the
// next one. While the splash screen is still up, it asks whether a newer
// version exists; if so, it downloads it and restarts straight into it.
// Every step has a time limit, and any error just opens the app as it is.
// Returns true once the app may show.
export function useLaunchUpdate(): boolean {
  const [isDone, setIsDone] = useState(() => !canReceiveUpdates());

  useEffect(() => {
    if (isDone) return;
    let settled = false;
    let timer: ReturnType<typeof setTimeout> | null = null;

    function openApp() {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      setIsDone(true);
    }

    function waitAtMost(ms: number) {
      if (timer) clearTimeout(timer);
      timer = setTimeout(openApp, ms);
    }

    async function run() {
      waitAtMost(CHECK_BUDGET_MS);
      try {
        const check = await Updates.checkForUpdateAsync();
        if (settled) return;
        if (!check.isAvailable) {
          openApp();
          return;
        }

        waitAtMost(DOWNLOAD_BUDGET_MS);
        const fetched = await Updates.fetchUpdateAsync();
        // Too late: the app is already open, so the update waits for the
        // next launch rather than restarting under the player.
        if (settled) return;
        if (!fetched.isNew) {
          openApp();
          return;
        }

        settled = true;
        if (timer) clearTimeout(timer);
        await Updates.reloadAsync();
      } catch (error) {
        console.warn('[launch update] skipped', error);
        settled = false;
        openApp();
      }
    }

    run();
    return () => {
      if (timer) clearTimeout(timer);
    };
    // Runs once per cold launch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return isDone;
}
