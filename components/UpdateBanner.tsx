import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as Linking from 'expo-linking';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from 'react-native-reanimated';

import { motionDuration, motionEasing, motionReduceMotion } from '../constants/motion';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { useStoreUpdate } from '../hooks/useStoreUpdate';
import { APP_STORE_APP_URL, APP_STORE_URL, bannerFits } from '../lib/appStoreVersion';
import { withOpacity } from './AmbientBackground';
import { GlassSurface } from './GlassSurface';
import { PressableOpacity } from './PressableOpacity';

// If the App Store hasn't taken over by then, the spinner gives way to
// "Update" again so the player can retry.
const OPENING_TIMEOUT_MS = 10000;

// One slow fade of the red dot, down or back up. A calm pulse that draws
// the eye, not a hurried blink.
const BLINK_MS = 900;

// The red dot, slowly fading in and out like a notification light. With
// Reduce Motion on it stays still.
function BlinkingDot({ style }: { style: object }) {
  const reducedMotion = useReducedMotion();
  const opacity = useSharedValue(1);

  useEffect(() => {
    if (reducedMotion) {
      opacity.value = 1;
      return;
    }
    opacity.value = withRepeat(
      withTiming(0.25, { duration: BLINK_MS, easing: Easing.inOut(Easing.sin) }),
      -1,
      true
    );
    return () => cancelAnimation(opacity);
  }, [reducedMotion, opacity]);

  const animatedStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return <Animated.View style={[style, animatedStyle]} />;
}

// "• Update available!  1.3.0      Update  ✕", a slim glass strip under the
// header on Today, shown when the App Store has a newer Gamut than the
// one running (see hooks/useStoreUpdate.ts). Tapping it opens Gamut's App
// Store page, with a spinner in place of "Update" while the App Store
// opens. X hides it until the app is fully closed and reopened.
// It sits in the layout, above the color plate, never on top of it.
export function UpdateBanner() {
  const { version, dismiss } = useStoreUpdate();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const [opening, setOpening] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { height } = useWindowDimensions();

  // Once Gamut goes to the background (the App Store is now in front),
  // the spinner is done: coming back shows "Update" again.
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'background') setOpening(false);
    });
    return () => {
      subscription.remove();
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  if (!version || !bannerFits(height)) return null;

  async function openStore() {
    if (opening) return; // already on its way, ignore extra taps
    Haptics.selectionAsync().catch(() => {});
    setOpening(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setOpening(false), OPENING_TIMEOUT_MS);
    try {
      await Linking.openURL(APP_STORE_APP_URL);
    } catch {
      try {
        await Linking.openURL(APP_STORE_URL);
      } catch {
        setOpening(false);
      }
    }
  }

  function close() {
    Haptics.selectionAsync().catch(() => {});
    dismiss();
  }

  return (
    <Animated.View
      style={styles.wrap}
      entering={FadeIn.duration(motionDuration.base).easing(motionEasing).reduceMotion(motionReduceMotion)}
      exiting={FadeOut.duration(motionDuration.base).reduceMotion(motionReduceMotion)}
    >
      <GlassSurface radius={14} style={styles.strip}>
        <PressableOpacity
          style={styles.main}
          onPress={openStore}
          accessibilityRole="button"
          accessibilityLabel={`Update available, version ${version}. Opens the App Store`}
          accessibilityState={{ busy: opening }}
        >
          <View style={styles.label}>
            {/* The app's one alert red, like a notification badge. */}
            <BlinkingDot style={styles.dot} />
            <Text style={styles.title}>Update available!</Text>
            <Text style={styles.version}>{version}</Text>
          </View>
          {/* A small outlined pill, like the app's other buttons, so it
              reads as tappable. Fixed size, so it doesn't change shape
              when the word turns into the spinner. */}
          <View style={styles.action}>
            {opening ? (
              <ActivityIndicator size="small" color={colors.textPrimary} />
            ) : (
              <Text style={styles.actionText}>Update</Text>
            )}
          </View>
        </PressableOpacity>
        <PressableOpacity
          style={styles.close}
          onPress={close}
          accessibilityRole="button"
          accessibilityLabel="Hide"
          hitSlop={8}
        >
          <Ionicons name="close" size={18} color={colors.textMuted} />
        </PressableOpacity>
      </GlassSurface>
    </Animated.View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    // Same side margin as Today's content, and a small gap before it.
    // Kept slim (about 46 points with its gap) so Today's content still
    // fits under it.
    wrap: {
      paddingHorizontal: 22,
      marginBottom: spacing.xs,
    },
    strip: {
      flexDirection: 'row',
      alignItems: 'center',
    },
    main: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingLeft: spacing.lg,
      paddingRight: spacing.sm,
      paddingVertical: spacing.sm,
    },
    label: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      flexShrink: 1,
    },
    dot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.signal,
    },
    title: {
      ...fonts.primaryMedium,
      fontSize: 15,
      color: colors.textPrimary,
    },
    // The version in the app's camera-readout voice, smaller and muted.
    version: {
      ...fonts.mono,
      fontSize: 12,
      letterSpacing: 0.5,
      color: colors.textMuted,
    },
    action: {
      width: 72,
      height: 26,
      borderRadius: 13,
      borderCurve: 'continuous',
      borderWidth: StyleSheet.hairlineWidth * 2,
      borderColor: withOpacity(colors.textPrimary, 0.35),
      backgroundColor: withOpacity(colors.textPrimary, 0.08),
      alignItems: 'center',
      justifyContent: 'center',
    },
    actionText: {
      ...fonts.primarySemiBold,
      fontSize: 14,
      color: colors.textPrimary,
    },
    close: {
      paddingLeft: spacing.sm,
      paddingRight: spacing.md,
      paddingVertical: spacing.sm,
    },
  });
