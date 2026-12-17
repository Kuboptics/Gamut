import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useRouter } from 'expo-router';
import { useId } from 'react';
import { Alert, Image, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, LinearGradient as SvgLinearGradient, Rect, Stop } from 'react-native-svg';

import { AmbientBackground } from '../../components/AmbientBackground';
import { AppHeader } from '../../components/AppHeader';
import { CycleResultsMoment } from '../../components/CycleResultsMoment';
import { GlassSurface, LIQUID_GLASS_AVAILABLE } from '../../components/GlassSurface';
import { PressableOpacity } from '../../components/PressableOpacity';
import { PrimaryButton } from '../../components/PrimaryButton';
import { TabFade } from '../../components/TabFade';
import { UpdateBanner } from '../../components/UpdateBanner';
import { motionEasing, motionReduceMotion } from '../../constants/motion';
import { fonts, spacing, TAB_BAR_CLEARANCE, type ThemeColors } from '../../constants/theme';
import { useHistory, type DayRecord } from '../../context/HistoryContext';
import { PASS_THRESHOLD, PHOTOS_PER_ROUND, useRound, type RoundSlots } from '../../context/RoundContext';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { useCycleResults } from '../../hooks/useCycleResults';
import { useTabSwipe } from '../../hooks/useTabSwipe';
import { useCountdown } from '../../lib/CountdownContext';
import { formatCountdown } from '../../lib/countdown';
import { nameColor } from '../../lib/colorName';
import { getDailyTarget } from '../../lib/dailyColor';

// A YYYY-MM-DD key in local time — matches the date-key shape every
// other context/screen already uses (RoundContext, StreakContext,
// HistoryContext, summary.tsx, calendar.tsx).
function todayKey(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// The page margin from the Afterlight design.
const MARGIN = 22;

// "Daily exposure", the entrance when Today appears: the plate fades in,
// the name rises in, then each photo slot follows, then the button.
// Reanimated's ReduceMotion.System turns every step into an instant
// appearance when the player has Reduce Motion on.
const EXPOSURE = {
  plate: 420,
  textDelay: 160,
  slotsDelay: 300,
  slotStagger: 70,
  rise: 360,
};
const BUTTON_DELAY = EXPOSURE.slotsDelay + 3 * EXPOSURE.slotStagger;

function enterFade(duration: number, delay = 0) {
  return FadeIn.duration(duration).delay(delay).easing(motionEasing).reduceMotion(motionReduceMotion);
}

function enterRise(delay: number) {
  return FadeInDown.duration(EXPOSURE.rise).delay(delay).easing(motionEasing).reduceMotion(motionReduceMotion);
}

// The "Today" screen: dispatches between the pre-round capture flow and
// the completed-day result, purely based on whether HistoryContext has
// today's record yet. Once a round is submitted (see app/summary.tsx),
// it's locked for the day — there's no way back into the capture flow
// until tomorrow's color, so this is a plain either/or with no special
// cases.
export default function TodayScreen() {
  const { history } = useHistory();
  const todayRecord = history[todayKey()];
  const swipeHandlers = useTabSwipe(0);
  const styles = useThemedStyles(makeStyles);
  // The glow follows the day being shown: today's target, or the
  // submitted record's color (the same color, read from storage).
  const ambientHex = todayRecord ? todayRecord.hex : getDailyTarget().hex;
  // Once a new cycle starts: your medal for the one that ended, and the
  // crown if you won it, played once (hooks/useCycleResults.ts).
  const cycleResults = useCycleResults();

  return (
    <View style={styles.screen} {...swipeHandlers}>
      <AmbientBackground hex={ambientHex} />
      <AppHeader />
      <UpdateBanner />
      <TabFade>{todayRecord ? <CompletedToday record={todayRecord} /> : <CaptureToday />}</TabFade>
      {cycleResults.results && (
        <CycleResultsMoment visible={cycleResults.visible} {...cycleResults.results} onClose={cycleResults.close} />
      )}
    </View>
  );
}

// "Next color in   14:23:17" between two thin rules.
function CountdownRow() {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const countdown = formatCountdown(useCountdown());
  return (
    <View style={styles.countdownRow} accessible accessibilityLabel={`Next color in ${countdown}`}>
      <View style={styles.countdownLabelGroup}>
        <Ionicons name="time-outline" size={18} color={colors.textMuted} />
        <Text style={styles.countdownLabel}>Next color in</Text>
      </View>
      <Text style={styles.countdownValue}>{countdown}</Text>
    </View>
  );
}

// A soft dark fade over the bottom of a slot photo, so the white frame
// number on top stays readable even on a white or bright photo. Clear at
// the middle of the photo, about 60% black at the bottom edge.
function PhotoShade() {
  const styles = useThemedStyles(makeStyles);
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  return (
    <View style={styles.photoShade} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <SvgLinearGradient id={`shade${id}`} x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor="#000000" stopOpacity={0} />
            <Stop offset="1" stopColor="#000000" stopOpacity={0.6} />
          </SvgLinearGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#shade${id})`} />
      </Svg>
    </View>
  );
}

// The three photo slots, as tall panes of glass. An empty slot jumps
// straight to Capture to start it fresh. A filled slot opens that photo
// full screen first (see app/photo-viewer.tsx), which offers its own
// Retake button back into Capture for the same slot, leaving the other
// two slots untouched.
function PhotoSlots({ slots, hex }: { slots: RoundSlots; hex: string }) {
  const router = useRouter();
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();

  function handlePress(index: number, slot: string | null) {
    Haptics.selectionAsync().catch(() => {});
    if (slot) {
      router.push({ pathname: '/photo-viewer', params: { photoUri: slot, slot: String(index), hex } });
      return;
    }
    router.push({ pathname: '/capture', params: { slot: String(index) } });
  }

  return (
    <View style={styles.slotRow}>
      {slots.map((slot, index) => {
        const frameLabel = String(index + 1).padStart(2, '0');
        return (
          <Animated.View
            key={index}
            style={styles.slotCell}
            entering={enterRise(EXPOSURE.slotsDelay + index * EXPOSURE.slotStagger)}
          >
            <PressableOpacity
              style={styles.slotPress}
              onPress={() => handlePress(index, slot)}
              accessibilityLabel={slot ? `Frame ${index + 1}, tap to view` : `Frame ${index + 1}, empty, tap to add`}
            >
              <GlassSurface radius={16} style={styles.slot}>
                {slot ? (
                  <>
                    <Image source={{ uri: slot }} style={styles.slotPhoto} />
                    <PhotoShade />
                    <Text style={[styles.slotNumber, styles.slotNumberOnPhoto]}>{frameLabel}</Text>
                  </>
                ) : (
                  <>
                    <Ionicons name="add" size={30} color={colors.textPrimary} />
                    <Text style={[styles.slotNumber, styles.slotNumberEmpty]}>{frameLabel}</Text>
                  </>
                )}
              </GlassSurface>
            </PressableOpacity>
          </Animated.View>
        );
      })}
    </View>
  );
}

// State 1: no round recorded for today yet — the capture flow, from an
// empty round through banking each of the 3 photos.
function CaptureToday() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useThemedStyles(makeStyles);
  const { slots, isLoaded } = useRound();
  const target = getDailyTarget();
  const colorName = nameColor(target.hue, target.saturation, target.lightness);

  const bankedCount = slots.filter((slot) => slot !== null).length;
  const isRoundComplete = bankedCount >= PHOTOS_PER_ROUND;
  const primaryLabel = isRoundComplete ? 'Submit round' : bankedCount === 0 ? 'Start round' : 'Add photo';

  function handlePrimaryAction() {
    Haptics.selectionAsync().catch(() => {});
    if (isRoundComplete) {
      // Submitting is final — there's no more retaking after this, so a
      // brief confirmation gates the one irreversible step in the app.
      Alert.alert('Submit round?', "You won't be able to retake any photos after this. Today's result will be final.", [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Submit', style: 'destructive', onPress: () => router.push('/summary') },
      ]);
      return;
    }
    // The linear shortcut: jump straight to the first slot that isn't
    // filled yet, rather than making the player pick one themselves.
    const nextEmptySlot = slots.findIndex((slot) => slot === null);
    router.push({ pathname: '/capture', params: { slot: String(nextEmptySlot) } });
  }

  return (
    <View style={[styles.body, { paddingBottom: spacing.lg + insets.bottom + TAB_BAR_CLEARANCE }]}>
      {/* The plate and its name are one group, so they sit closer to each
          other than to the countdown below. */}
      <View style={styles.colorGroup}>
        {/* The flat color plate: the exact target color, never shaded,
            tinted, blurred or overlaid, so the player always sees the true
            color. */}
        <Animated.View
          style={[styles.plate, { backgroundColor: target.hex }]}
          entering={enterFade(EXPOSURE.plate)}
          accessible
          accessibilityLabel={`Today's color: ${colorName}, ${target.hex}`}
        />

        <Animated.View style={styles.nameBlock} entering={enterRise(EXPOSURE.textDelay)}>
          <Text style={styles.colorName} numberOfLines={1} adjustsFontSizeToFit>
            {colorName}
          </Text>
          <Text style={styles.hex}>{target.hex}</Text>
        </Animated.View>
      </View>

      <Animated.View entering={enterRise(EXPOSURE.textDelay + 60)}>
        <CountdownRow />
      </Animated.View>

      {isLoaded ? (
        <>
          <PhotoSlots slots={slots} hex={target.hex} />
          {/* With Apple's Liquid Glass the button is there from the start,
              with no fade-in: a fade above Apple's glass would switch it
              off (see components/GlassSurface.tsx). */}
          <Animated.View entering={LIQUID_GLASS_AVAILABLE ? undefined : enterFade(EXPOSURE.rise, BUTTON_DELAY)}>
            <PrimaryButton
              label={primaryLabel}
              onPress={handlePrimaryAction}
              variant="glass"
              tint={target.hex}
              showArrow
            />
          </Animated.View>
        </>
      ) : (
        <Text style={styles.countdownLabel}>Loading…</Text>
      )}
    </View>
  );
}

// State 2: today's round has been submitted. A glass card with the best
// photo and the round's score and verdict, the three frames with their
// scores, the lock until tomorrow, and the countdown. This is final:
// tapping a photo just views it larger, there's no retaking it anymore.
function CompletedToday({ record }: { record: DayRecord }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const countdown = formatCountdown(useCountdown());
  const passed = record.outcome === 'passed';
  // Same rounding as app/summary.tsx uses for the round's result.
  const average =
    record.scores.length === 0
      ? 0
      : Math.round(record.scores.reduce((sum, score) => sum + score, 0) / record.scores.length);
  const colorName = nameColor(record.hue, record.saturation, record.lightness);

  function openPhoto(uri: string, index: number) {
    router.push({
      pathname: '/photo-viewer',
      params: { photoUri: uri, hex: record.hex, frame: String(index + 1), score: String(record.scores[index] ?? 0) },
    });
  }

  return (
    <View
      style={[styles.body, styles.bodyCompleted, { paddingBottom: spacing.lg + insets.bottom + TAB_BAR_CLEARANCE }]}
    >
      <Animated.View entering={enterFade(EXPOSURE.plate)}>
        <GlassSurface radius={24} style={styles.heroCard}>
          {/* The day's color as a flat swatch, so each photo appears only
              once (in the row below) and the true color stays on screen. */}
          <View style={styles.heroColor} accessible accessibilityLabel={`Today's color: ${colorName}, ${record.hex}`}>
            <View style={[styles.heroSwatch, { backgroundColor: record.hex }]} />
            <Text style={styles.heroColorName} numberOfLines={1} adjustsFontSizeToFit>
              {colorName}
            </Text>
            <Text style={styles.heroHex}>{record.hex}</Text>
          </View>
          <View style={styles.heroScore}>
            <View style={styles.scoreLine} accessible accessibilityLabel={`${average} out of 100`}>
              <Text style={styles.score}>{average}</Text>
              <Text style={styles.scoreOutOf}>/100</Text>
            </View>
            <View style={[styles.verdictPill, passed ? styles.verdictPillPass : styles.verdictPillFail]}>
              <Ionicons name={passed ? 'checkmark' : 'close'} size={18} color={colors.textPrimary} />
              <Text style={styles.verdictText}>{passed ? 'Pass' : 'Fail'}</Text>
            </View>
          </View>
        </GlassSurface>
      </Animated.View>

      <View style={styles.rule} />

      <View style={styles.resultRow}>
        {record.photoUris.map((uri, index) => {
          const score = record.scores[index] ?? 0;
          return (
            <Animated.View
              key={index}
              style={styles.slotCell}
              entering={enterRise(EXPOSURE.slotsDelay + index * EXPOSURE.slotStagger)}
            >
              <PressableOpacity
                accessibilityLabel={`Frame ${index + 1}, ${score} out of 100`}
                onPress={() => openPhoto(uri, index)}
              >
                <GlassSurface radius={16} style={styles.resultTile}>
                  <Image source={{ uri }} style={styles.resultPhoto} />
                  <Text style={styles.photoScore}>{score}</Text>
                  {/* A thin meter in the day's color, as long as the score. */}
                  <View style={styles.meterTrack}>
                    <View
                      style={[
                        styles.meterFill,
                        {
                          width: `${score}%`,
                          backgroundColor: score >= PASS_THRESHOLD ? record.hex : colors.textMuted,
                        },
                      ]}
                    />
                  </View>
                </GlassSurface>
              </PressableOpacity>
            </Animated.View>
          );
        })}
      </View>

      <Animated.View entering={enterFade(EXPOSURE.rise, BUTTON_DELAY)}>
        <GlassSurface radius={20} style={styles.infoBar}>
          <Ionicons name="lock-closed-outline" size={18} color={colors.textPrimary} />
          <Text style={styles.infoText}>Today&apos;s frame is complete</Text>
        </GlassSurface>
      </Animated.View>

      <GlassSurface radius={20} style={[styles.infoBar, styles.infoBarSplit]}>
        <View style={styles.countdownLabelGroup}>
          <Ionicons name="time-outline" size={18} color={colors.textMuted} />
          <Text style={styles.infoMuted}>Next color in</Text>
        </View>
        <Text style={styles.infoValue}>{countdown}</Text>
      </GlassSurface>
    </View>
  );
}

const PLATE_RADIUS = 20;

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    // The theme background, with the day's ambient glow drawn on top of it
    // (AmbientBackground) and everything else above that.
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    body: {
      flex: 1,
      paddingHorizontal: MARGIN,
      gap: spacing.xl,
    },
    // After the round there's less to show than before it, so the content
    // sits in the vertical middle instead of leaving an empty band above
    // the tab bar.
    bodyCompleted: {
      gap: 20,
      justifyContent: 'center',
    },
    // The plate and its name: a tighter gap inside the group than the 24
    // between groups, so they read as one thing.
    colorGroup: {
      gap: spacing.lg,
      marginTop: spacing.sm,
    },
    // Wider than tall, like a printed color sample, with soft corners.
    plate: {
      aspectRatio: 2.25,
      borderRadius: PLATE_RADIUS,
      borderCurve: 'continuous',
    },
    nameBlock: {
      gap: spacing.xs,
    },
    colorName: {
      ...fonts.primary,
      fontSize: 34,
      lineHeight: 40,
      letterSpacing: -0.4,
      color: colors.textPrimary,
    },
    // The hex in Space Mono: the camera-readout detail, the same voice a
    // camera uses for its exposure numbers.
    hex: {
      ...fonts.mono,
      fontSize: 14,
      color: colors.textMuted,
    },
    countdownRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingVertical: spacing.lg,
      borderTopWidth: StyleSheet.hairlineWidth,
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderColor: colors.textPrimary + '24',
    },
    countdownLabelGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    countdownLabel: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.textMuted,
    },
    countdownValue: {
      ...fonts.light,
      fontSize: 26,
      letterSpacing: 2,
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    // The slots take whatever height is left between the countdown and the
    // button, up to a tall portrait pane, and never less than a usable
    // square-ish tile on short phones. The row owns the height (flex: 1)
    // and every level inside it stretches to fill it, so the button below
    // always starts where the slots end. (Sizing each slot from its own
    // width instead made iOS measure the row as nearly zero high, and the
    // button drew on top of the slots.)
    slotRow: {
      flexDirection: 'row',
      gap: spacing.md,
      flex: 1,
      minHeight: 120,
      // High enough that the slots take the leftover height on big iPhones,
      // so Start round sits as far from the slots as from the tab bar.
      maxHeight: 300,
    },
    // The after-round frames size themselves from their photos instead.
    resultRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    slotCell: {
      flex: 1,
    },
    slotPress: {
      flex: 1,
    },
    // The bottom padding lifts the "+" a little above the true middle, into
    // the space left above the frame number, which reads as centered.
    slot: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      paddingBottom: spacing.xxl,
    },
    slotPhoto: {
      ...StyleSheet.absoluteFillObject,
    },
    photoShade: {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: 0,
      height: '50%',
    },
    slotNumber: {
      ...fonts.primary,
      fontSize: 17,
      color: colors.textPrimary,
    },
    slotNumberEmpty: {
      position: 'absolute',
      bottom: spacing.lg,
    },
    slotNumberOnPhoto: {
      position: 'absolute',
      bottom: spacing.md,
      color: '#F2F0E8',
      textShadowColor: 'rgba(0, 0, 0, 0.6)',
      textShadowRadius: 3,
    },
    // Nested corners: the photo's radius (12) is the card's (24) minus the
    // padding between them (12), so the two curves run parallel.
    heroCard: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.lg,
      padding: spacing.md,
    },
    heroColor: {
      width: 128,
      gap: spacing.xs,
    },
    heroSwatch: {
      width: 128,
      height: 88,
      borderRadius: 12,
      borderCurve: 'continuous',
      marginBottom: spacing.xs,
    },
    heroColorName: {
      ...fonts.primary,
      fontSize: 17,
      color: colors.textPrimary,
    },
    heroHex: {
      ...fonts.mono,
      fontSize: 12,
      color: colors.textMuted,
    },
    heroScore: {
      flex: 1,
      gap: spacing.md,
    },
    scoreLine: {
      flexDirection: 'row',
      alignItems: 'baseline',
    },
    score: {
      ...fonts.light,
      fontSize: 60,
      lineHeight: 66,
      letterSpacing: -1.5,
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    scoreOutOf: {
      ...fonts.light,
      fontSize: 26,
      color: colors.textMuted,
      marginLeft: spacing.xs,
    },
    verdictPill: {
      alignSelf: 'flex-start',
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
    rule: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.textPrimary + '24',
    },
    resultTile: {
      padding: spacing.xs,
      paddingBottom: spacing.md,
      gap: spacing.sm,
    },
    resultPhoto: {
      width: '100%',
      aspectRatio: 1.05,
      borderRadius: 12,
      borderCurve: 'continuous',
    },
    photoScore: {
      ...fonts.primary,
      fontSize: 20,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    meterTrack: {
      height: 4,
      borderRadius: 2,
      backgroundColor: colors.textPrimary + '1F',
      marginHorizontal: spacing.md,
      overflow: 'hidden',
    },
    meterFill: {
      height: '100%',
      borderRadius: 2,
    },
    infoBar: {
      height: 60,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
    },
    infoBarSplit: {
      justifyContent: 'space-between',
    },
    infoText: {
      ...fonts.primary,
      fontSize: 16,
      color: colors.textPrimary,
    },
    infoMuted: {
      ...fonts.primary,
      fontSize: 16,
      color: colors.textMuted,
    },
    infoValue: {
      ...fonts.primary,
      fontSize: 20,
      letterSpacing: 1.5,
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
  });
