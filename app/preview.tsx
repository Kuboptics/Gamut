import * as Haptics from 'expo-haptics';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientBackground } from '../components/AmbientBackground';
import { BackButton } from '../components/BackButton';
import { MattedPhoto } from '../components/MattedPhoto';
import { PrimaryButton } from '../components/PrimaryButton';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { PHOTOS_PER_ROUND, useRound } from '../context/RoundContext';
import { useThemedStyles } from '../context/ThemeContext';
import { getDailyTarget } from '../lib/dailyColor';

// The page margin from the Afterlight design.
const MARGIN = 22;

// A short instrument-style hint, low on the screen. Rotates by shot
// number within the round rather than randomly, so each new photo in a
// round gets a different (but predictable) line.
const FRAMING_TIPS = ['Fill the frame with the color', 'Even a small patch counts', 'Get close for a true match'];

// Shows the photo the player just took or picked, over the day's light,
// set into a rounded glass mat like the photo viewer, with Retake and Keep.
// Nothing is scored here — scoring only ever happens once, at Submit
// (see app/summary.tsx) — so Keep just banks the photo into its slot
// and is available the instant a photo is shown, with nothing to wait
// on in the background.
export default function PreviewScreen() {
  const params = useLocalSearchParams<{ photoUri: string; slot: string }>();
  const router = useRouter();
  const { setSlot } = useRound();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const hex = getDailyTarget().hex;
  const parsedSlot = Number(params.slot);
  const isValidSlot = Number.isInteger(parsedSlot) && parsedSlot >= 0 && parsedSlot < PHOTOS_PER_ROUND;

  // Guards against ever landing here without a real slot to write to — a
  // route param dropped somewhere upstream, a stale deep link, anything.
  // A bad slot index used to silently no-op instead of banking the photo;
  // now it bounces back to Today with a clear message instead.
  useEffect(() => {
    if (isValidSlot) return;
    Alert.alert('Photo not saved', 'Something went wrong placing that photo. Try again.', [
      { text: 'OK', onPress: () => router.replace('/') },
    ]);
  }, [isValidSlot, router]);

  if (!isValidSlot) {
    return <View style={styles.screen} />;
  }

  const slotIndex = parsedSlot;
  const framingTip = FRAMING_TIPS[slotIndex % FRAMING_TIPS.length];
  function handleKeep() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    try {
      setSlot(slotIndex, params.photoUri);
    } catch (error) {
      // setSlot throws instead of silently no-op'ing on a bad index or a
      // failed file copy (see RoundContext.tsx) — surface it rather than
      // letting it escape as an uncaught exception, and stay on this
      // screen so the player can retry Keep or Retake.
      console.error('setSlot failed:', error);
      Alert.alert('Photo not saved', "That photo couldn't be saved. Try again.");
      return;
    }
    // Replace (not push), matching capture.tsx, so the round's screens
    // never pile up in the navigation stack. Always back to Today —
    // filling the last slot no longer auto-advances anywhere; Submit
    // (from the Today screen) is the only way to move on from shooting.
    router.replace('/');
  }

  function handleRetake() {
    // Forward the slot param exactly as capture.tsx forwards it to
    // preview.tsx. Dropping it here was the original bug: capture.tsx
    // would read back slot: undefined, and the photo would silently fail
    // to land in any slot on the next Keep. Works for any number of
    // Retakes in a row since each hop forwards whatever it received.
    router.replace({ pathname: '/capture', params: { slot: params.slot } });
  }

  return (
    <View style={styles.screen}>
      <AmbientBackground hex={hex} />

      <View style={[styles.topBar, { paddingTop: insets.top + spacing.sm }]}>
        <BackButton />
        <Text style={styles.frameLabel}>
          FRAME {String(slotIndex + 1).padStart(2, '0')} / {String(PHOTOS_PER_ROUND).padStart(2, '0')}
        </Text>
        <View style={styles.topBarSpacer} />
      </View>

      <View style={styles.photoArea}>
        <MattedPhoto uri={params.photoUri} />
      </View>

      <Text style={styles.tip}>{framingTip}</Text>

      <View style={[styles.actions, { paddingBottom: spacing.lg + insets.bottom }]}>
        <PrimaryButton label="Retake" onPress={handleRetake} variant="glass" style={styles.action} />
        <PrimaryButton label="Keep" onPress={handleKeep} variant="glass" tint={hex} style={styles.action} />
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    topBar: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.sm,
    },
    frameLabel: {
      ...fonts.mono,
      fontSize: 13,
      letterSpacing: 1,
      color: colors.textMuted,
    },
    // Balances the back button, so the frame label sits centered.
    topBarSpacer: {
      width: 32,
    },
    // The photo, set into its glass mat, takes the room between the
    // top bar and the buttons.
    photoArea: {
      flex: 1,
      paddingHorizontal: MARGIN,
      paddingVertical: spacing.md,
    },
    tip: {
      ...fonts.primary,
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
      paddingHorizontal: MARGIN,
    },
    actions: {
      flexDirection: 'row',
      gap: spacing.md,
      paddingHorizontal: MARGIN,
      paddingTop: spacing.lg,
    },
    action: {
      flex: 1,
    },
  });
