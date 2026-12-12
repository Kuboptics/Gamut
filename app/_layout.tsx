import { FugazOne_400Regular } from '@expo-google-fonts/fugaz-one';
import {
  Inter_300Light,
  Inter_400Regular,
  Inter_500Medium,
  Inter_600SemiBold,
} from '@expo-google-fonts/inter';
import { SpaceMono_400Regular } from '@expo-google-fonts/space-mono';
import { DarkTheme, DefaultTheme, ThemeProvider as NavigationThemeProvider } from '@react-navigation/native';
import { useFonts } from 'expo-font';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import * as Updates from 'expo-updates';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { IntroModal } from '../components/IntroModal';
import { LaunchMoment } from '../components/LaunchMoment';
import { PushNotificationSetup } from '../components/PushNotificationSetup';
import { ThemeSwitchFade } from '../components/ThemeSwitchFade';
import { motionDuration, motionEasing, motionReduceMotion } from '../constants/motion';
import { AuthProvider } from '../context/AuthContext';
import { HistoryProvider } from '../context/HistoryContext';
import { OverlayProvider } from '../context/OverlayContext';
import { ReminderProvider } from '../context/ReminderContext';
import { RoundProvider } from '../context/RoundContext';
import { StreakProvider } from '../context/StreakContext';
import { SyncProvider } from '../context/SyncContext';
import { ThemeProvider, useTheme } from '../context/ThemeContext';
import { useLaunchUpdate } from '../hooks/useLaunchUpdate';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { getDailyTarget } from '../lib/dailyColor';
import { hasSeenIntro } from '../lib/introStorage';

// Keep the splash screen up until every custom font has loaded (Inter for
// the interface, Space Mono for hex codes and other camera readouts,
// Fugaz One for the leaderboard's rank numerals), so we never flash
// default system text before switching to them. Only fonts a screen
// actually uses are loaded, since each one adds to launch time.
SplashScreen.preventAutoHideAsync();

// The launch screen's backgrounds in app.json (expo-splash-screen), which
// match the app's own dark and light backgrounds.
const SPLASH_BACKGROUND = { dark: '#10100E', light: '#F3F0E8' };

// The 1.1.0 App Store app still has its old launch screen (the square
// icon), so the launch moment, which starts as a copy of the new one,
// would not line up there. It plays only on 1.2.0 and later.
const LEGACY_RUNTIME = '9d1662c296bdd8c5d4c7bf9734bfcd9d81826560';
const HAS_NEW_LAUNCH_SCREEN = Updates.runtimeVersion !== LEGACY_RUNTIME;

// Well past the 350ms launch fade: if the app still isn't fully visible
// by then, something went wrong and it's forced visible.
const LAUNCH_FADE_FALLBACK_MS = 1000;

// ThemeProvider (context/ThemeContext.tsx) wraps everything below so
// every provider/screen underneath it can eventually call useTheme() —
// RootLayoutContent is the first and, for now, only consumer, since no
// other file migrates off the static `colors` export in this step.
export default function RootLayout() {
  // GestureHandlerRootView lets the camera's dial, pinch and taps run on
  // the native side (react-native-gesture-handler), so they track the
  // finger even when JavaScript is busy. It must wrap the whole app.
  return (
    <GestureHandlerRootView style={styles.gestureRoot}>
      <ThemeProvider>
        <RootLayoutContent />
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}

function RootLayoutContent() {
  const [fontsLoaded] = useFonts({
    FugazOne_400Regular,
    Inter_300Light,
    Inter_400Regular,
    Inter_500Medium,
    Inter_600SemiBold,
    SpaceMono_400Regular,
  });
  const reducedMotion = useReducedMotion();
  const { colors, scheme, isThemeLoaded } = useTheme();
  // On a real install, a published update is fetched and applied behind
  // the splash screen, so it shows on the first launch (see the hook).
  const isUpdateCheckDone = useLaunchUpdate();

  // Shown once, the very first time the app is ever opened on this
  // device — see components/IntroModal.tsx and lib/introStorage.ts.
  // Starts false so it never flashes on for a returning player while
  // this check is still in flight.
  const [showIntro, setShowIntro] = useState(false);
  // The launch moment (components/LaunchMoment.tsx) covers the app from
  // the moment the launch screen hides until its short animation ends.
  const [showLaunchMoment, setShowLaunchMoment] = useState(HAS_NEW_LAUNCH_SCREEN);
  useEffect(() => {
    hasSeenIntro().then((seen) => {
      if (!seen) setShowIntro(true);
    });
  }, []);

  // Waits on the theme preference too (not just fonts) before ever
  // hiding the splash screen — otherwise the real app could render one
  // frame with the wrong (default/system) scheme while AsyncStorage is
  // still being read, flashing dark before snapping to a saved light
  // preference. The native splash image stays up the whole time either
  // way, so there's no blank frame underneath it.
  const isReady = fontsLoaded && isThemeLoaded && isUpdateCheckDone;

  // The cold-launch fade: the app starts hidden under a cover in the
  // launch screen's color, and the cover fades away once, at the same
  // moment the splash hides. The app itself is never see-through: Apple's
  // Liquid Glass (the tab bar, and the glass buttons) stops drawing for
  // good if anything above it is see-through when it first appears, so
  // fading the app's own opacity would switch the glass off. This component stays
  // mounted while the app is in the background, so coming back to the
  // app never replays it — only a fresh launch does. With Reduce Motion
  // on it jumps straight to fully visible. The hook value can still be
  // loading on the very first frame, so motionReduceMotion (which reads
  // the OS setting directly) is the backup that also skips the fade.
  const launchOpacity = useSharedValue(0);
  // launchOpacity is how far the app has faded in; the cover shows the rest.
  const launchCoverStyle = useAnimatedStyle(() => ({ opacity: 1 - launchOpacity.value }));

  useEffect(() => {
    if (!isReady) return;
    SplashScreen.hideAsync();
    if (reducedMotion) {
      launchOpacity.value = 1;
    } else {
      launchOpacity.value = withTiming(1, {
        duration: motionDuration.launchFade,
        easing: motionEasing,
        reduceMotion: motionReduceMotion,
      });
    }

    // Safety net: if the animation is ever interrupted and never
    // finishes, force the app fully visible anyway so it can't stay
    // stuck invisible. Setting the value directly also stops any
    // animation still running on it.
    const fallback = setTimeout(() => {
      launchOpacity.value = 1;
    }, LAUNCH_FADE_FALLBACK_MS);
    return () => clearTimeout(fallback);
    // Only isReady should start this: reducedMotion changing later (or
    // resolving after launch) must not restart the fade.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isReady]);

  if (!isReady) {
    return null; // splash screen is still covering the app at this point
  }

  const navigationTheme = scheme === 'dark' ? DarkTheme : DefaultTheme;

  return (
    <View style={[styles.launchBackdrop, { backgroundColor: SPLASH_BACKGROUND[scheme] }]}>
      <View style={styles.launchFade}>
        <OverlayProvider>
          <AuthProvider>
            <RoundProvider>
              <HistoryProvider>
                <StreakProvider>
                  <ReminderProvider>
                    <SyncProvider>
                      <StatusBar style={scheme === 'dark' ? 'light' : 'dark'} />
                      <NavigationThemeProvider value={navigationTheme}>
                        <Stack
                          screenOptions={{
                            headerShown: false,
                            contentStyle: { backgroundColor: colors.background },
                            // The iOS slide-in, not a fade: Apple's Liquid
                            // Glass switches itself off for good when the
                            // screen holding it fades, so glass buttons
                            // (Keep, Continue, Take a photo...) would only
                            // switch on after the fade. Sliding keeps the
                            // screen fully opaque, so the glass is there
                            // from the first frame, as in Apple's apps.
                            animation: reducedMotion ? 'none' : 'default',
                          }}
                        />
                      </NavigationThemeProvider>
                      <IntroModal visible={showIntro} onClose={() => setShowIntro(false)} />
                      <PushNotificationSetup />
                    </SyncProvider>
                  </ReminderProvider>
                </StreakProvider>
              </HistoryProvider>
            </RoundProvider>
          </AuthProvider>
        </OverlayProvider>
      </View>
      {/* The launch cover (see launchCoverStyle). Touches pass through it. */}
      <Animated.View
        pointerEvents="none"
        style={[StyleSheet.absoluteFill, { backgroundColor: SPLASH_BACKGROUND[scheme] }, launchCoverStyle]}
      />
      {/* Above everything else, so its cover hides the whole app (tab bar
          included) while the light/dark switch dissolves. */}
      <ThemeSwitchFade />
      {showLaunchMoment && (
        <LaunchMoment
          background={SPLASH_BACKGROUND[scheme]}
          hex={getDailyTarget().hex}
          reducedMotion={reducedMotion}
          onDone={() => setShowLaunchMoment(false)}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  gestureRoot: {
    flex: 1,
  },
  // Its color is set inline from the current appearance.
  launchBackdrop: {
    flex: 1,
  },
  launchFade: {
    flex: 1,
  },
});
