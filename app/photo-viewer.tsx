import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientBackground } from '../components/AmbientBackground';
import { FocusBrackets } from '../components/FocusBrackets';
import { PrimaryButton } from '../components/PrimaryButton';
import { motionEasing, motionReduceMotion } from '../constants/motion';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { PHOTOS_PER_ROUND } from '../context/RoundContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { getDailyTarget } from '../lib/dailyColor';

// The page margin from the Afterlight design.
const MARGIN = 22;
// Room around the photo for the autofocus brackets, which sit outside it.
const BRACKET_ROOM = 14;

// "contain" sizing math: the largest box with `image`'s aspect ratio
// that still fits inside `available`, the same result resizeMode="contain"
// would render, computed ahead of time so the photo's box can be sized to
// exactly the visible picture (not its letterboxed bounding box). That
// way its rounded corners and the brackets land on the picture itself.
function containSize(
  image: { width: number; height: number } | null,
  available: { width: number; height: number }
): { width: number; height: number } {
  if (!image || available.width === 0 || available.height === 0) return available;
  const imageRatio = image.width / image.height;
  const availableRatio = available.width / available.height;
  if (imageRatio > availableRatio) return { width: available.width, height: available.width / imageRatio };
  return { width: available.height * imageRatio, height: available.height };
}

// Full screen view of one photo, over the day's ambient light: the frame
// number (and its score, once the round is in), the photo inside
// autofocus brackets, and Close. Optional params:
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
  const { colors } = useTheme();

  const parsedSlot = Number(params.slot);
  const isValidSlot = Number.isInteger(parsedSlot) && parsedSlot >= 0 && parsedSlot < PHOTOS_PER_ROUND;
  const hex = params.hex && /^#[0-9A-Fa-f]{6}$/.test(params.hex) ? params.hex : getDailyTarget().hex;
  const frameNumber = isValidSlot ? parsedSlot + 1 : Number(params.frame);
  const hasFrame = Number.isInteger(frameNumber) && frameNumber >= 1 && frameNumber <= PHOTOS_PER_ROUND;
  const score = params.score !== undefined && params.score !== '' ? Number(params.score) : null;

  // The room available to the photo (measured) and the photo's own pixel
  // size (fetched once per uri), together sizing the photo box exactly.
  const [frameSize, setFrameSize] = useState({ width: 0, height: 0 });
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    setImageSize(null);
    if (!params.photoUri) return;
    let cancelled = false;
    Image.getSize(
      params.photoUri,
      (width, height) => {
        if (!cancelled) setImageSize({ width, height });
      },
      () => {
        // Unreadable size: the photo box falls back to the full area.
      }
    );
    return () => {
      cancelled = true;
    };
  }, [params.photoUri]);

  function handleAreaLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setFrameSize({ width, height });
  }

  const pictureBox = containSize(imageSize, frameSize);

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
        <View style={styles.measureArea} onLayout={handleAreaLayout}>
          <Animated.View
            style={[styles.pictureBox, pictureBox]}
            entering={FadeIn.duration(300).easing(motionEasing).reduceMotion(motionReduceMotion)}
          >
            <View style={styles.pictureClip}>
              <Image source={{ uri: params.photoUri }} style={styles.photo} resizeMode="contain" />
            </View>
            {imageSize && <FocusBrackets inset={10} size={22} color={colors.textPrimary} />}
          </Animated.View>
        </View>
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
    // Padded so the brackets, which sit just outside the photo, never
    // touch the screen edge or the buttons.
    photoArea: {
      flex: 1,
      paddingHorizontal: MARGIN + BRACKET_ROOM,
      paddingVertical: BRACKET_ROOM + spacing.sm,
    },
    measureArea: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // Sized to exactly the rendered picture (see containSize). Not clipped
    // itself, so the brackets can sit outside it.
    pictureBox: {},
    pictureClip: {
      ...StyleSheet.absoluteFillObject,
      overflow: 'hidden',
      borderRadius: 20,
      borderCurve: 'continuous',
    },
    photo: {
      width: '100%',
      height: '100%',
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
