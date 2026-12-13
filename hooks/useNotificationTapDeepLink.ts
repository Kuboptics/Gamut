import * as Notifications from 'expo-notifications';
import * as Linking from 'expo-linking';
import { useRouter } from 'expo-router';
import { useEffect } from 'react';

import { APP_STORE_APP_URL, APP_STORE_URL } from '../lib/appStoreVersion';

// Decides where a tapped push takes the player:
// - a friend-nudge push ("friend-submitted") goes to Today
//   (app/(tabs)/index.tsx, route "/"). It's already the deep-link target
//   as-is, since it branches itself between the completed and in-progress
//   states, so no separate "submission screen" route is needed.
// - a new-version push ("app-update", from the notify-app-update Edge
//   Function) opens Gamut's page in the App Store.
//
// Covers both ways a tap can be observed: cold-start, where the app was
// closed and the tap is what launched it (getLastNotificationResponseAsync
// is the only way to see that after the fact), and warm, where the app was
// already running or backgrounded (addNotificationResponseReceivedListener
// fires live). The `type` check lets this ignore taps on the unrelated
// local daily-reminder notification (see lib/notifications.ts), which
// isn't meant to deep-link anywhere beyond just opening the app.
export function useNotificationTapDeepLink(): void {
  const router = useRouter();

  useEffect(() => {
    function handle(response: Notifications.NotificationResponse | null) {
      const type = response?.notification.request.content.data?.type;
      if (type === 'friend-submitted') {
        router.push('/');
      } else if (type === 'app-update') {
        // Forget this tap, so the App Store doesn't open again by itself
        // the next time this runs (the last tap is remembered).
        Notifications.clearLastNotificationResponse();
        // The itms-apps address opens the App Store app directly; the web
        // address is the fallback (same as the Update banner).
        Linking.openURL(APP_STORE_APP_URL).catch(() => Linking.openURL(APP_STORE_URL).catch(() => {}));
      }
    }

    Notifications.getLastNotificationResponseAsync().then(handle);
    const subscription = Notifications.addNotificationResponseReceivedListener(handle);
    return () => subscription.remove();
  }, [router]);
}
