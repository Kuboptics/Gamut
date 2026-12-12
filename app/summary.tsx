import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import * as ImageManipulator from 'expo-image-manipulator';
import { useRouter } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type TextStyle } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientBackground } from '../components/AmbientBackground';
import { AppHeader } from '../components/AppHeader';
import { DevelopingFrames } from '../components/DevelopingFrames';
import { FlameIcon } from '../components/FlameIcon';
import { FpsMeter } from '../components/FpsMeter';
import { GlassSurface, LIQUID_GLASS_AVAILABLE } from '../components/GlassSurface';
import { PixelSampler } from '../components/PixelSampler';
import { ShareActions } from '../components/ShareActions';
import { PrimaryButton } from '../components/PrimaryButton';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import { useHistory } from '../context/HistoryContext';
import { PASS_THRESHOLD, PHOTOS_PER_ROUND, useRound } from '../context/RoundContext';
import { useStreak } from '../context/StreakContext';
import { useSync } from '../context/SyncContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { findBestPatch } from '../lib/bestPatch';
import { nameColor } from '../lib/colorName';
import { pointsForDay } from '../lib/cycle';
import { rgbToHex, type RGB } from '../lib/color';
import { getDailyTarget } from '../lib/dailyColor';
import { scoreFromDistance } from '../lib/scoring';
import { setThumbnailUploadMarker } from '../lib/thumbnailUploadStatus';

// A YYYY-MM-DD key in local time — matches the same date-key shape used
// by RoundContext, StreakContext, and HistoryContext.
function todayKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// One scored photo: its score and the hex of the patch it came from
// (null if the photo couldn't be read).
type FrameResult = { score: number; foundHex: string | null };

// How long a photo may take to score before the screen offers Try again.
// Scoring normally takes well under a second per photo.
const SCORE_TIMEOUT_MS = 15000;
// The least time each frame stays on "Developing your frames": the
// crossfade with the beam gliding back to the top (500ms) plus one full
// sweep down (1760ms), so every frame gets one clean pass of the scanner.
// See components/DevelopingFrames.tsx.
const FRAME_MIN_MS = 2300;
// The pause on "Exposure complete" before the reveal.
const EXPOSURE_HOLD_MS = 450;

// The focus pull from "Developing your frames" to the result: one
// timeline of REVEAL_MS, with each element moving in its own window of
// it (0 = start of the timeline, 1 = end). The developing screen recedes
// first; the result's pieces rise in one after another, overlapping.
const REVEAL_MS = 1100;
const REVEAL_DEVELOPING_OUT = 0.4;
const REVEAL_WINDOWS = {
  score: [0.15, 0.6],
  plate: [0.25, 0.7],
  frames: [0.35, 0.8],
  stats: [0.45, 0.9],
  button: [0.55, 1],
} as const;
// When the score has faded in enough for its count-up to start.
const REVEAL_COUNT_AT = 0.35;
// How far each piece rises, and how much smaller it starts, so it seems
// to come forward out of the screen rather than slide.
const REVEAL_RISE = 14;
const REVEAL_START_SCALE = 0.97;

// How far through its own window an element is, from 0 to 1.
function windowProgress(progress: number, start: number, end: number): number {
  'worklet';
  return Math.min(1, Math.max(0, (progress - start) / (end - start)));
}

function easeOutCubic(t: number): number {
  'worklet';
  return 1 - Math.pow(1 - t, 3);
}

// The Continue button's two halves of the same rise, used where Apple's
// Liquid Glass is available: the movement for the whole button, and the
// fade only for what is drawn inside the glass. The glass itself must
// never fade (that would switch it off), so it forms in with Apple's own
// animation instead.
function useRevealMove(progress: SharedValue<number>, [start, end]: readonly [number, number]) {
  return useAnimatedStyle(() => {
    const eased = easeOutCubic(windowProgress(progress.value, start, end));
    return {
      transform: [
        { translateY: (1 - eased) * REVEAL_RISE },
        { scale: REVEAL_START_SCALE + (1 - REVEAL_START_SCALE) * eased },
      ],
    };
  });
}
function useRevealFade(progress: SharedValue<number>, [start, end]: readonly [number, number]) {
  return useAnimatedStyle(() => ({ opacity: easeOutCubic(windowProgress(progress.value, start, end)) }));
}

// One piece of the result rising in during its window of the timeline.
function useRevealPiece(progress: SharedValue<number>, [start, end]: readonly [number, number]) {
  return useAnimatedStyle(() => {
    const eased = easeOutCubic(windowProgress(progress.value, start, end));
    return {
      opacity: eased,
      transform: [
        { translateY: (1 - eased) * REVEAL_RISE },
        { scale: REVEAL_START_SCALE + (1 - REVEAL_START_SCALE) * eased },
      ],
    };
  });
}

// Scores exactly one photo — the same pipeline app/preview.tsx used to
// run per-photo the instant a shot was taken. Scoring now only happens
// here, at Submit, one photo at a time (see SummaryScreen below), rather
// than silently in the background while shooting. Renders nothing
// visible: PixelSampler is an invisible 1x1 WebView.
//
// One instance of this component stays mounted for the whole round —
// SummaryScreen just feeds it a new `photoUri` as each score comes back,
// instead of remounting it (via a changing `key`) per photo. Remounting
// meant tearing down and recreating the native WebView underneath
// PixelSampler three times in a row while "Scoring…" was on screen,
// which was the cause of the loading-text jitter. Per-photo state below
// resets on the `photoUri` effect instead of relying on a fresh mount.
//
// onScore also reports the exact color of the patch the score came from
// (as a hex), or null when the photo couldn't be read at all. The result
// screen shows it next to the target. Nothing else changes: the score is
// computed exactly as before.
function PhotoScorer({
  photoUri,
  targetRgb,
  onScore,
}: {
  photoUri: string;
  targetRgb: RGB;
  onScore: (score: number, foundHex: string | null) => void;
}) {
  const [sampleImageUri, setSampleImageUri] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    // Reset this instance's per-photo state for the new photo — this is
    // what a remount used to do implicitly. Without it, sampleImageUri
    // would keep pointing at the previous photo's sample until this
    // photo's manipulateAsync resolves.
    setSampleImageUri(null);

    ImageManipulator.manipulateAsync(photoUri, [{ resize: { width: 200 } }], {
      base64: true,
      format: ImageManipulator.SaveFormat.JPEG,
    })
      .then((manipulated) => {
        if (!cancelled) setSampleImageUri(`data:image/jpeg;base64,${manipulated.base64}`);
      })
      .catch(() => {
        // Can't read this photo for some reason — score it 0 rather than
        // stalling the submit forever on one bad file.
        if (!cancelled) onScore(0, null);
      });

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [photoUri]);

  function handleSample(tileColors: RGB[]) {
    const bestPatch = findBestPatch(tileColors, targetRgb);
    onScore(scoreFromDistance(bestPatch.distance), rgbToHex(bestPatch.color));
  }

  return <PixelSampler imageUri={sampleImageUri} onSample={handleSample} onError={() => onScore(0, null)} />;
}

// The round's average counting up from 0 when the result appears, with
// an ease-out so it slows into the final number. Its own component on
// purpose: the per-frame state change then redraws this one Text, not
// the whole result page (glow, glass tiles and photos), which is what
// made the count stutter. Shows the final value at once under Reduce
// Motion.
const COUNT_UP_MS = 900;

//
// It holds at 0 until `start` turns true (once the score has faded in
// during the focus pull), so the number never counts while invisible.
function CountUp({ value, start, style }: { value: number; start: boolean; style: StyleProp<TextStyle> }) {
  const reducedMotion = useReducedMotion();
  const [shown, setShown] = useState(reducedMotion ? value : 0);

  useEffect(() => {
    if (reducedMotion) {
      setShown(value);
      return;
    }
    if (!start) return;
    let startTime: number | null = null;
    let frameId: number;

    function tick(timestamp: number) {
      if (startTime === null) startTime = timestamp;
      const progress = Math.min(1, (timestamp - startTime) / COUNT_UP_MS);
      const eased = 1 - Math.pow(1 - progress, 3); // ease-out cubic
      setShown(Math.round(eased * value));
      if (progress < 1) frameId = requestAnimationFrame(tick);
    }

    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, [value, start, reducedMotion]);

  return <Text style={style}>{shown}</Text>;
}

// The screen reached only by pressing "Submit Round" on Today, once all
// 3 slots are filled. This is the one and only place scoring, history
// recording, cloud sync, and thumbnail upload happen — nothing about a
// round exists anywhere else until this screen runs.
export default function SummaryScreen() {
  const router = useRouter();
  const { user } = useAuth();
  const { slots, resetRound } = useRound();
  const { recordDay } = useHistory();
  const { pushRecord, pushThumbnails } = useSync();
  const target = getDailyTarget();
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  // Derived from history, so once recordDay below saves today it already
  // counts today's round.
  const { currentStreak } = useStreak();

  const photoUris = slots.filter((uri): uri is string => uri !== null);
  const allFilled = photoUris.length === PHOTOS_PER_ROUND;

  // Guards against ever reaching this screen with an incomplete round —
  // a stale deep link, a restored navigation state, anything — bouncing
  // back to Today instead of crashing on a missing photo. Submit is the
  // only real way in, and it never navigates here unless all 3 are full.
  useEffect(() => {
    if (!allFilled) router.replace('/');
  }, [allFilled, router]);

  // One entry per scored photo, in order: its score and the color found
  // in it. The found color is for the result screen only and isn't saved
  // anywhere (recordDay below only receives the scores, as before).
  const [results, setResults] = useState<FrameResult[]>([]);
  const scores = useMemo(() => results.map((result) => result.score), [results]);
  const foundHexes = useMemo(() => results.map((result) => result.foundHex), [results]);
  const allScored = scores.length === PHOTOS_PER_ROUND;

  // Timeout and retry. If a photo hasn't been scored after
  // SCORE_TIMEOUT_MS, the screen shows "Couldn't develop frame" with Try
  // again instead of waiting forever (the cause of the July rollback).
  // Each try has a number; an answer that arrives from an earlier,
  // abandoned try is ignored, so a late answer can never be counted
  // against the wrong photo.
  const [attempt, setAttempt] = useState(0);
  const attemptRef = useRef(0);
  const [stalled, setStalled] = useState(false);

  function handleScore(index: number, attemptAtStart: number, score: number, foundHex: string | null) {
    if (attemptAtStart !== attemptRef.current) return;
    setStalled(false);
    // Only ever appends the photo it was asked about, never twice.
    setResults((current) => (current.length === index ? [...current, { score, foundHex }] : current));
  }

  useEffect(() => {
    if (allScored) return;
    const timer = setTimeout(() => setStalled(true), SCORE_TIMEOUT_MS);
    return () => clearTimeout(timer);
  }, [results.length, attempt, allScored]);

  function handleRetry() {
    attemptRef.current += 1;
    setAttempt(attemptRef.current);
    setStalled(false);
  }

  // Pacing for "Developing your frames": the frame count on screen
  // follows the real scoring but gives each frame at least FRAME_MIN_MS,
  // so the moment builds instead of flashing past. It never runs ahead
  // of a score that has really come back.
  const [developedCount, setDevelopedCount] = useState(0);
  const lastAdvanceRef = useRef(0);
  useEffect(() => {
    lastAdvanceRef.current = Date.now();
  }, []);
  useEffect(() => {
    if (developedCount >= results.length) return;
    const wait = Math.max(0, FRAME_MIN_MS - (Date.now() - lastAdvanceRef.current));
    const timer = setTimeout(() => {
      lastAdvanceRef.current = Date.now();
      setDevelopedCount((count) => count + 1);
    }, wait);
    return () => clearTimeout(timer);
  }, [developedCount, results.length]);

  // "Focus pull": once every frame is developed and "Exposure complete" has
  // held for a beat, one timeline (`reveal`, 0 to 1, run on Reanimated's
  // UI thread) moves everything at once. The developing screen recedes
  // while the result rises in from a little depth, piece by piece (see
  // the REVEAL_* windows and revealPieceStyle). Only opacity and
  // transforms change, so nothing is rebuilt during the move.
  const framesDeveloped = allScored && developedCount >= PHOTOS_PER_ROUND;
  const reveal = useSharedValue(0);
  // The timeline has started: the result page can be touched.
  const [revealStarted, setRevealStarted] = useState(false);
  // The score has faded in enough to start counting.
  const [countStarted, setCountStarted] = useState(false);
  // The timeline has finished: the developing screen can be removed.
  const [revealDone, setRevealDone] = useState(false);
  useEffect(() => {
    if (!framesDeveloped || revealStarted) return;
    const timer = setTimeout(() => {
      setRevealStarted(true);
      if (reducedMotion) {
        reveal.value = 1;
        setCountStarted(true);
        setRevealDone(true);
        return;
      }
      reveal.value = withTiming(1, { duration: REVEAL_MS, easing: Easing.linear });
    }, EXPOSURE_HOLD_MS);
    return () => clearTimeout(timer);
  }, [framesDeveloped, revealStarted, reducedMotion, reveal]);
  useEffect(() => {
    if (!revealStarted || revealDone) return;
    const countTimer = setTimeout(() => setCountStarted(true), REVEAL_MS * REVEAL_COUNT_AT);
    const doneTimer = setTimeout(() => setRevealDone(true), REVEAL_MS);
    return () => {
      clearTimeout(countTimer);
      clearTimeout(doneTimer);
    };
  }, [revealStarted, revealDone]);

  const average = allScored ? Math.round(scores.reduce((sum, score) => sum + score, 0) / scores.length) : 0;
  const passed = average >= PASS_THRESHOLD;

  // The screen's one success/warning haptic, as the result starts to
  // appear.
  useEffect(() => {
    if (!revealStarted) return;
    Haptics.notificationAsync(
      passed ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Warning
    ).catch(() => {});
  }, [revealStarted, passed]);

  // The developing screen recedes: fades out and settles back a little.
  const developingStyle = useAnimatedStyle(() => {
    const eased = easeOutCubic(windowProgress(reveal.value, 0, REVEAL_DEVELOPING_OUT));
    return { opacity: 1 - eased, transform: [{ scale: 1 - 0.06 * eased }] };
  });
  // The result's pieces rise in one after another.
  const scoreStyle = useRevealPiece(reveal, REVEAL_WINDOWS.score);
  const plateStyle = useRevealPiece(reveal, REVEAL_WINDOWS.plate);
  const framesStyle = useRevealPiece(reveal, REVEAL_WINDOWS.frames);
  const statsStyle = useRevealPiece(reveal, REVEAL_WINDOWS.stats);
  // The Continue button rises in with the reveal. With Apple's Liquid
  // Glass, only its insides fade (buttonFadeStyle) and its glass forms in
  // with Apple's own animation as its window starts, because a fade above
  // the glass would switch it off. Otherwise it simply fades in.
  const buttonStyle = useRevealPiece(reveal, REVEAL_WINDOWS.button);
  const buttonMoveStyle = useRevealMove(reveal, REVEAL_WINDOWS.button);
  const buttonFadeStyle = useRevealFade(reveal, REVEAL_WINDOWS.button);
  // When the button's window starts, in milliseconds after the reveal.
  const buttonGlassDelay = reducedMotion ? 0 : Math.round(REVEAL_WINDOWS.button[0] * REVEAL_MS);

  // Records the full day's record (for the Calendar screen, day-detail
  // view, and the streak — see StreakContext, which derives the streak
  // from history rather than needing a separate call here), pushes it to
  // the cloud, and uploads thumbnails — exactly once, the moment scoring
  // finishes. The ref guard (rather than relying only on the effect's
  // dependency array) makes this robust even if recordDay ever changes
  // identity between renders — it can only run the body once per time
  // this screen is mounted, full stop.
  const hasRecordedRef = useRef(false);
  useEffect(() => {
    if (!allScored || hasRecordedRef.current) return;
    hasRecordedRef.current = true;

    const dateKey = todayKey();
    const stored = recordDay(dateKey, {
      outcome: passed ? 'passed' : 'failed',
      hex: target.hex,
      hue: target.hue,
      saturation: target.saturation,
      lightness: target.lightness,
      scores,
      photoUris,
    });
    pushRecord(dateKey, stored);

    // Marked not-yet-uploaded the moment submit happens, before the
    // upload itself resolves — so if the app is killed mid-upload, or the
    // upload fails silently, SyncContext's foreground sync (see
    // context/SyncContext.tsx) finds this marker still false next time
    // and retries it. Not awaited — same fire-and-forget shape as
    // pushThumbnails itself, so this never touches navigation/submit
    // timing.
    const userId = user?.id ?? null;
    setThumbnailUploadMarker(userId, { dateKey, uploaded: false });
    pushThumbnails(photoUris, dateKey)
      .then(() => {
        console.log('[summary] thumbnail upload succeeded', dateKey);
        setThumbnailUploadMarker(userId, { dateKey, uploaded: true });
      })
      .catch((error) => {
        console.warn('[summary] thumbnail upload failed; will retry next foreground', dateKey, error);
        setThumbnailUploadMarker(userId, { dateKey, uploaded: false });
      });
    // The success/warning haptic fires as the result appears (the
    // revealStarted effect above).
  }, [
    allScored,
    passed,
    recordDay,
    pushRecord,
    pushThumbnails,
    target.hex,
    target.hue,
    target.saturation,
    target.lightness,
    scores,
    photoUris,
    user,
  ]);

  // The count-up of the average lives in CountUp (below the screen), so
  // only that one number redraws each frame, not the whole result page.

  // Submitting is final either way — pass or fail, there's nothing left
  // to retry today, so this is the only action once revealed.
  function handleDone() {
    resetRound({ keepPhotos: true });
    router.replace('/');
  }

  if (!allFilled) return null; // bouncing to Today; nothing to show

  const scoringIndex = results.length;
  const scoringAttempt = attempt;
  const colorName = nameColor(target.hue, target.saturation, target.lightness);

  // One screen for the whole moment, so nothing is rebuilt at the reveal:
  // - The result page is built as soon as all three scores are in (while
  //   the frames are still developing on top of it), invisible and not
  //   touchable. The focus pull then only changes its pieces' opacity
  //   and position, which costs nothing to draw.
  // - "Developing your frames" sits above it until the reveal.
  return (
    <View style={styles.container}>
      <AmbientBackground hex={target.hex} />
      <AppHeader />

      {allScored && (
        <View
          style={[styles.resultBody, { paddingBottom: spacing.lg + insets.bottom }]}
          pointerEvents={revealStarted ? 'auto' : 'none'}
          accessibilityElementsHidden={!revealStarted}
          importantForAccessibility={revealStarted ? 'auto' : 'no-hide-descendants'}
        >
          <Animated.View style={[styles.scoreBlock, scoreStyle]}>
            <View style={styles.scoreLine} accessible accessibilityLabel={`${average} out of 100`}>
              <CountUp value={average} start={countStarted} style={styles.score} />
              <Text style={styles.scoreOutOf}>/100</Text>
            </View>
            <View style={[styles.verdictPill, passed ? styles.verdictPillPass : styles.verdictPillFail]}>
              <Ionicons name={passed ? 'checkmark' : 'close'} size={18} color={colors.textPrimary} />
              <Text style={styles.verdictText}>{passed ? 'Pass' : 'Fail'}</Text>
            </View>
            <Text style={styles.verdictLine}>{passed ? 'The colors match' : 'Not quite this time'}</Text>
          </Animated.View>

          {/* The true daily color, flat and exact, with its name below. */}
          <Animated.View style={[styles.plateGroup, plateStyle]}>
            <View
              style={[styles.plate, { backgroundColor: target.hex }]}
              accessible
              accessibilityLabel={`Target color: ${colorName}, ${target.hex}`}
            />
            <Text style={styles.plateCaption}>
              {colorName}
              <Text style={styles.captionDot}>{'  •  '}</Text>
              <Text style={styles.captionHex}>{target.hex}</Text>
            </Text>
          </Animated.View>

          <Animated.View style={[styles.frameRow, framesStyle]}>
            {scores.map((score, index) => {
              const foundHex = foundHexes[index];
              return (
                <GlassSurface key={index} radius={16} style={styles.frameTile}>
                  <Image source={{ uri: photoUris[index] }} style={styles.framePhoto} />
                  <View
                    style={styles.frameText}
                    accessible
                    accessibilityLabel={`Frame ${index + 1}: ${score} out of 100${foundHex ? `, found ${foundHex}` : ''}`}
                  >
                    <Text style={styles.foundHex}>{foundHex ?? 'No match'}</Text>
                    <Text style={styles.frameScore}>
                      {score}
                      <Text style={styles.frameOutOf}>/100</Text>
                    </Text>
                  </View>
                </GlassSurface>
              );
            })}
          </Animated.View>

          <Animated.View style={statsStyle}>
          <GlassSurface radius={20} style={styles.statsBar}>
            <View style={styles.stat}>
              <Ionicons name="star-outline" size={18} color={target.hex} />
              <Text style={styles.statValue}>+{pointsForDay(average)} pts</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.stat}>
              <FlameIcon size={16} />
              <Text style={styles.statLabel}>{currentStreak} day streak</Text>
            </View>
          </GlassSurface>
          {/* Share today's result: Instagram Story, or the share sheet. */}
          <ShareActions dateKey={todayKey()} style={styles.shareRow} />
          </Animated.View>

          <View style={styles.spacer} />

          <Animated.View style={LIQUID_GLASS_AVAILABLE ? buttonMoveStyle : buttonStyle}>
            <PrimaryButton
              label="Continue"
              onPress={handleDone}
              variant="glass"
              tint={target.hex}
              glassReady={revealStarted}
              glassDelay={buttonGlassDelay}
              glassFormIn
              contentStyle={LIQUID_GLASS_AVAILABLE ? buttonFadeStyle : undefined}
              showArrow
            />
          </Animated.View>
        </View>
      )}

      {/* Above the result page until the focus pull has finished; it
          recedes (developingStyle) while the result rises in. */}
      {!revealDone && (
        <Animated.View
          style={[StyleSheet.absoluteFill, developingStyle]}
          pointerEvents={revealStarted ? 'none' : 'box-none'}
        >
          <DevelopingFrames
            photoUris={photoUris}
            hex={target.hex}
            developedCount={developedCount}
            stalled={stalled}
            onRetry={handleRetry}
          />
        </Animated.View>
      )}

      {/* The hidden scorer sits in a 1 x 1 box pinned outside the layout.
          The WebView inside it comes with a wrapper that stretches to fill
          free space, and it appears and disappears between photos, so in
          the normal flow it kept pushing the developing screen up and
          down. Re-created only on Try again (the key), so a retry starts a
          fresh analysis. */}
      {!allScored && (
        <View style={styles.hiddenScorer} pointerEvents="none">
          <PhotoScorer
            key={attempt}
            photoUri={photoUris[scoringIndex]}
            targetRgb={target.rgb}
            onScore={(score, foundHex) => handleScore(scoringIndex, scoringAttempt, score, foundHex)}
          />
        </View>
      )}

      {/* Development builds only (renders nothing for players). Phases:
          scoring = photos still being analysed; developing = all scored,
          result page built but hidden; reveal = the focus pull; result. */}
      <FpsMeter
        phase={!allScored ? 'scoring' : !revealStarted ? 'developing' : !revealDone ? 'reveal' : 'result'}
      />
    </View>
  );
}

const MARGIN = 22;

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  hiddenScorer: {
    position: 'absolute',
    left: 0,
    top: 0,
    width: 1,
    height: 1,
    overflow: 'hidden',
    opacity: 0,
  },
  resultBody: {
    flex: 1,
    paddingHorizontal: MARGIN,
    gap: spacing.xl,
  },
  scoreBlock: {
    alignItems: 'center',
    gap: spacing.md,
  },
  scoreLine: {
    flexDirection: 'row',
    alignItems: 'baseline',
  },
  score: {
    ...fonts.light,
    fontSize: 80,
    lineHeight: 88,
    letterSpacing: -2,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  scoreOutOf: {
    ...fonts.light,
    fontSize: 32,
    color: colors.textMuted,
    marginLeft: spacing.xs,
  },
  verdictPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    borderRadius: 999,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
  },
  verdictPillPass: {
    borderColor: colors.positive,
    backgroundColor: colors.positive + '2E',
  },
  verdictPillFail: {
    borderColor: colors.signal,
    backgroundColor: colors.signal + '2E',
  },
  verdictText: {
    ...fonts.primaryMedium,
    fontSize: 17,
    color: colors.textPrimary,
  },
  verdictLine: {
    ...fonts.primary,
    fontSize: 15,
    color: colors.textPrimary,
  },
  plateGroup: {
    gap: spacing.md,
  },
  // The exact target color: flat, never shaded or overlaid.
  plate: {
    height: 72,
    borderRadius: 20,
    borderCurve: 'continuous',
  },
  plateCaption: {
    ...fonts.primary,
    fontSize: 14,
    color: colors.textMuted,
    textAlign: 'center',
  },
  captionDot: {
    color: colors.textMuted,
  },
  captionHex: {
    ...fonts.mono,
    fontSize: 13,
    color: colors.textMuted,
  },
  frameRow: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  // Nested corners: the photo's radius (12) is the tile's (16) minus the
  // padding between them (4).
  frameTile: {
    flex: 1,
    padding: spacing.xs,
    paddingBottom: spacing.md,
  },
  framePhoto: {
    width: '100%',
    aspectRatio: 1.15,
    borderRadius: 12,
    borderCurve: 'continuous',
  },
  frameText: {
    alignItems: 'center',
    gap: 2,
    marginTop: spacing.sm,
  },
  foundHex: {
    ...fonts.mono,
    fontSize: 12,
    color: colors.textMuted,
  },
  frameScore: {
    ...fonts.primary,
    fontSize: 16,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  frameOutOf: {
    color: colors.textMuted,
  },
  shareRow: {
    marginTop: spacing.md,
  },
  statsBar: {
    height: 56,
    flexDirection: 'row',
    alignItems: 'center',
  },
  stat: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  statDivider: {
    width: StyleSheet.hairlineWidth,
    height: 24,
    backgroundColor: colors.textPrimary + '33',
  },
  statValue: {
    ...fonts.primary,
    fontSize: 17,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  statLabel: {
    ...fonts.primary,
    fontSize: 15,
    color: colors.textPrimary,
  },
  spacer: {
    flex: 1,
  },
});
