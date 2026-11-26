import { useEffect, useId, useState } from 'react';
import { Image, StyleSheet, Text, View, type LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  FadeIn,
  FadeOut,
  cancelAnimation,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { motionEasing, motionReduceMotion } from '../constants/motion';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { FocusBrackets } from './FocusBrackets';
import { PrimaryButton } from './PrimaryButton';

type DevelopingFramesProps = {
  photoUris: string[];
  // The day's color: the scan line, the loader ring, the current frame's
  // outline.
  hex: string;
  // How many frames are shown as developed. Never ahead of the real
  // scoring (see app/summary.tsx, which only advances it after a score
  // has really come back).
  developedCount: number;
  // A frame took too long to score.
  stalled: boolean;
  onRetry: () => void;
};

// The height of AppHeader below the status bar (its padding and two lines
// of cycle text), so the centered content keeps clear of it.
const HEADER_CLEARANCE = 72;
// One sweep down (or back up). 35% slower than the first version (1300).
const SCAN_MS = 1760;
// The crossfade between one frame's photo and the next.
const FRAME_FADE_MS = 500;
// The scanner's red: bright enough to read as a laser on any photo.
const SCAN_RED = '#FF3B30';
const BEAM_GLOW_HEIGHT = 56;
const SPIN_MS = 900;
const THUMB_SIZE = 48;
const RING_SIZE = 20;

// A small ring in the day's color, a third of it drawn, turning while a
// frame is being analysed. Still under Reduce Motion.
function LoaderRing({ hex, spinning }: { hex: string; spinning: boolean }) {
  const reducedMotion = useReducedMotion();
  const rotation = useSharedValue(0);

  useEffect(() => {
    if (!spinning || reducedMotion) {
      cancelAnimation(rotation);
      return;
    }
    rotation.value = 0;
    rotation.value = withRepeat(withTiming(360, { duration: SPIN_MS, easing: Easing.linear }), -1, false);
    return () => cancelAnimation(rotation);
  }, [spinning, reducedMotion, rotation]);

  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${rotation.value}deg` }] }));
  const radius = RING_SIZE / 2 - 2;
  const circumference = 2 * Math.PI * radius;

  return (
    <Animated.View style={[{ width: RING_SIZE, height: RING_SIZE }, style]}>
      <Svg width={RING_SIZE} height={RING_SIZE}>
        <Circle
          cx={RING_SIZE / 2}
          cy={RING_SIZE / 2}
          r={radius}
          stroke={hex}
          strokeWidth={2}
          strokeLinecap="round"
          fill="none"
          strokeDasharray={`${circumference / 3} ${circumference}`}
        />
      </Svg>
    </Animated.View>
  );
}

// The scanning beam: a thin red line with a soft red glow above and below
// it, like a scanner's laser passing over the photo. The glow is a short
// vertical gradient (clear, red, clear) drawn with react-native-svg, plus
// an iOS shadow on the line itself for its bright core.
function ScanBeam() {
  const styles = useThemedStyles(makeStyles);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <>
      <View style={styles.beamGlow} pointerEvents="none">
        <Svg width="100%" height="100%">
          <Defs>
            <LinearGradient id={`glow${id}`} x1="0" y1="0" x2="0" y2="1">
              <Stop offset="0" stopColor={SCAN_RED} stopOpacity={0} />
              <Stop offset="0.5" stopColor={SCAN_RED} stopOpacity={0.35} />
              <Stop offset="1" stopColor={SCAN_RED} stopOpacity={0} />
            </LinearGradient>
          </Defs>
          <Rect x="0" y="0" width="100%" height="100%" fill={`url(#glow${id})`} />
        </Svg>
      </View>
      <View style={styles.beamLine} />
    </>
  );
}

// The scoring moment, as film being developed: the frame being analysed
// sits inside autofocus brackets with a thin line in the day's color
// sweeping across it, the three frames below light up one by one as each
// really finishes, and a small loader ring turns beside the frame count.
// No score is ever shown here; the result rises in as this recedes.
export function DevelopingFrames({ photoUris, hex, developedCount, stalled, onRetry }: DevelopingFramesProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const insets = useSafeAreaInsets();
  const [frameHeight, setFrameHeight] = useState(0);
  const scan = useSharedValue(0);

  const total = photoUris.length;
  const allDeveloped = developedCount >= total;
  // The frame on screen: the one being developed, or the last one while
  // the result rises in.
  const currentIndex = Math.min(developedCount, total - 1);
  const frameLabel = `${String(currentIndex + 1).padStart(2, '0')} / ${String(total).padStart(2, '0')}`;

  // The beam sweeps down and back up across the frame. When the next
  // frame starts it glides back to the top (rather than jumping there)
  // while the photos crossfade, then starts sweeping again.
  useEffect(() => {
    if (reducedMotion || allDeveloped || stalled) {
      cancelAnimation(scan);
      return;
    }
    scan.value = withSequence(
      withTiming(0, { duration: FRAME_FADE_MS, easing: motionEasing }),
      withRepeat(withTiming(1, { duration: SCAN_MS, easing: Easing.inOut(Easing.sin) }), -1, true)
    );
    return () => cancelAnimation(scan);
  }, [reducedMotion, allDeveloped, stalled, scan, currentIndex]);

  const scanStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: scan.value * Math.max(0, frameHeight - 2) }],
  }));

  function handleFrameLayout(event: LayoutChangeEvent) {
    setFrameHeight(event.nativeEvent.layout.height);
  }

  // Centered on the whole screen, not just the space under the header:
  // measured on device, centering below the header sat the content about
  // 54pt lower than the screen's middle. Equal clear space above and
  // below (the header's height) keeps the true center and guarantees the
  // content never runs under the header on a small iPhone.
  const headerClearance = insets.top + HEADER_CLEARANCE;

  return (
    <View style={[styles.container, { paddingTop: headerClearance, paddingBottom: headerClearance }]}>
      <Text style={styles.title}>{allDeveloped ? 'Exposure complete' : 'Developing your frames'}</Text>

      <View style={styles.frameWrap}>
        <View style={styles.frame} onLayout={handleFrameLayout}>
          {/* One photo layer per frame, keyed by its index: the next photo
              fades in over the previous one while it fades out, a
              crossfade rather than a cut. */}
          <Animated.View
            key={currentIndex}
            style={styles.photo}
            entering={FadeIn.duration(FRAME_FADE_MS).easing(motionEasing).reduceMotion(motionReduceMotion)}
            exiting={FadeOut.duration(FRAME_FADE_MS).easing(motionEasing).reduceMotion(motionReduceMotion)}
          >
            <Image source={{ uri: photoUris[currentIndex] }} style={styles.photo} />
          </Animated.View>
          {!reducedMotion && !allDeveloped && !stalled && (
            <Animated.View style={[styles.scanGroup, scanStyle]} pointerEvents="none">
              <ScanBeam />
            </Animated.View>
          )}
        </View>
        {/* Keyed per frame so the autofocus corners lock on again for
            each new photo. */}
        <FocusBrackets key={currentIndex} inset={10} size={22} color={colors.textPrimary} />
      </View>

      <View style={styles.thumbRow}>
        {photoUris.map((uri, index) => {
          const isDone = index < developedCount;
          const isCurrent = index === currentIndex && !allDeveloped;
          return (
            <View
              key={index}
              style={[
                styles.thumb,
                isCurrent && { borderColor: hex, borderWidth: 1.5 },
                !isDone && !isCurrent && styles.thumbPending,
              ]}
            >
              <Image source={{ uri }} style={styles.thumbImage} />
            </View>
          );
        })}
      </View>

      {stalled ? (
        <View style={styles.stalled}>
          <Text style={styles.stalledText}>Couldn&apos;t develop frame {String(currentIndex + 1).padStart(2, '0')}</Text>
          <PrimaryButton label="Try again" onPress={onRetry} variant="glass" tint={hex} />
        </View>
      ) : (
        <View style={styles.status} accessible accessibilityLabel={allDeveloped ? 'Exposure complete' : `Developing frame ${currentIndex + 1} of ${total}`}>
          <LoaderRing hex={hex} spinning={!allDeveloped} />
          <Text style={styles.statusText}>{allDeveloped ? 'DONE' : `FRAME ${frameLabel}`}</Text>
        </View>
      )}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    // Fills the whole screen (behind the header, which draws nothing
    // where this content sits), so justifyContent centers on the screen.
    container: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xxl,
      paddingHorizontal: 22,
    },
    title: {
      ...fonts.primary,
      fontSize: 17,
      letterSpacing: 0.5,
      color: colors.textPrimary,
    },
    frameWrap: {
      width: '68%',
      maxWidth: 280,
    },
    frame: {
      aspectRatio: 0.8,
      borderRadius: 20,
      borderCurve: 'continuous',
      overflow: 'hidden',
      backgroundColor: colors.secondarySurface,
    },
    photo: {
      ...StyleSheet.absoluteFillObject,
    },
    scanGroup: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
    },
    // The soft red glow, centered on the line (half above, half below).
    beamGlow: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: -BEAM_GLOW_HEIGHT / 2 + 1,
      height: BEAM_GLOW_HEIGHT,
    },
    // The bright core of the beam, with an iOS shadow in the same red for
    // its tight glow.
    beamLine: {
      height: 2,
      backgroundColor: SCAN_RED,
      shadowColor: SCAN_RED,
      shadowOpacity: 1,
      shadowRadius: 8,
      shadowOffset: { width: 0, height: 0 },
    },
    thumbRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    thumb: {
      width: THUMB_SIZE,
      height: THUMB_SIZE,
      borderRadius: 10,
      borderCurve: 'continuous',
      overflow: 'hidden',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.border,
    },
    thumbPending: {
      opacity: 0.35,
    },
    thumbImage: {
      width: '100%',
      height: '100%',
    },
    status: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      height: RING_SIZE,
    },
    statusText: {
      ...fonts.mono,
      fontSize: 13,
      letterSpacing: 1,
      color: colors.textMuted,
    },
    stalled: {
      alignSelf: 'stretch',
      gap: spacing.lg,
      alignItems: 'stretch',
    },
    stalledText: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.signal,
      textAlign: 'center',
    },
  });
