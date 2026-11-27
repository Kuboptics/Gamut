import { useLocalSearchParams, useRouter } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientBackground } from '../components/AmbientBackground';
import { MattedPhoto } from '../components/MattedPhoto';
import { PrimaryButton } from '../components/PrimaryButton';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { PHOTOS_PER_ROUND } from '../context/RoundContext';
import { useThemedStyles } from '../context/ThemeContext';
import { getDailyTarget } from '../lib/dailyColor';

// The page margin from the Afterlight design.
const MARGIN = 22;

// Full screen view of one photo, over the day's ambient light: the frame
// number (and its score, once the round is in), the photo set into a
// rounded glass mat, and Close. Optional params:
// - slot: a frame of the round still in progress (from Today's slots),
//   which also shows Retake, back into Capture for that same slot.
// - hex: the day's color, for the glow and the Retake tint. Defaults to
//   today's color.
// - frame: the frame number (1-3), for the label.
// - score: the frame's score, shown next to the label.
export default function PhotoViewerScreen() {
  const params = useLocalSearchParams<{
    photoUri: string;
    slot?: string;
    hex?: string;
    frame?: string;
    score?: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useThemedStyles(makeStyles);

  const parsedSlot = Number(params.slot);
  const isValidSlot = Number.isInteger(parsedSlot) && parsedSlot >= 0 && parsedSlot < PHOTOS_PER_ROUND;
  const hex = params.hex && /^#[0-9A-Fa-f]{6}$/.test(params.hex) ? params.hex : getDailyTarget().hex;
  const frameNumber = isValidSlot ? parsedSlot + 1 : Number(params.frame);
  const hasFrame = Number.isInteger(frameNumber) && frameNumber >= 1 && frameNumber <= PHOTOS_PER_ROUND;
  const score = params.score !== undefined && params.score !== '' ? Number(params.score) : null;

  function handleRetake() {
    router.replace({ pathname: '/capture', params: { slot: params.slot } });
  }

  return (
    <View style={styles.screen}>
      <AmbientBackground hex={hex} />

      <View style={[styles.topBar, { paddingTop: insets.top + spacing.lg }]}>
        <Text style={styles.frameLabel}>
          {hasFrame ? `FRAME ${String(frameNumber).padStart(2, '0')} / ${String(PHOTOS_PER_ROUND).padStart(2, '0')}` : 'FRAME'}
        </Text>
        {score !== null && Number.isFinite(score) && (
          <Text style={styles.score} accessibilityLabel={`${score} out of 100`}>
            {score}
            <Text style={styles.scoreOutOf}>/100</Text>
          </Text>
        )}
      </View>

      <View style={styles.photoArea}>
        <MattedPhoto uri={params.photoUri} />
      </View>

      <View style={[styles.actions, { paddingBottom: spacing.lg + insets.bottom }]}>
        <PrimaryButton label="Close" onPress={() => router.back()} variant="glass" style={styles.action} />
        {isValidSlot && (
          <PrimaryButton label="Retake" onPress={handleRetake} variant="glass" tint={hex} style={styles.action} />
        )}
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
      alignItems: 'baseline',
      justifyContent: 'space-between',
      paddingHorizontal: MARGIN,
      paddingBottom: spacing.md,
    },
    frameLabel: {
      ...fonts.mono,
      fontSize: 13,
      letterSpacing: 1,
      color: colors.textMuted,
    },
    score: {
      ...fonts.light,
      fontSize: 24,
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    scoreOutOf: {
      fontSize: 15,
      color: colors.textMuted,
    },
    // The photo, set into its glass mat, takes the room between the
    // top bar and the buttons.
    photoArea: {
      flex: 1,
      paddingHorizontal: MARGIN,
      paddingVertical: spacing.md,
    },
    actions: {
      flexDirection: 'row',
      gap: spacing.md,
      paddingHorizontal: MARGIN,
      paddingTop: spacing.md,
    },
    action: {
      flex: 1,
    },
  });
