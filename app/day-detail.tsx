import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Image, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientBackground } from '../components/AmbientBackground';
import { BackButton } from '../components/BackButton';
import { GlassSurface } from '../components/GlassSurface';
import { PressableOpacity } from '../components/PressableOpacity';
import { ShareActions } from '../components/ShareActions';
import { motionEasing, motionReduceMotion } from '../constants/motion';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useHistory } from '../context/HistoryContext';
import { PASS_THRESHOLD } from '../context/RoundContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { nameColor } from '../lib/colorName';
import { cycleInfo, pointsForDay } from '../lib/cycle';
import { formatPoints } from '../lib/pointsExplainer';

// The page margin from the Afterlight design.
const MARGIN = 22;

function parseDateKey(dateKey: string): Date {
  const [year, month, day] = dateKey.split('-').map(Number);
  return new Date(year, month - 1, day);
}

// A short fade and rise, staggered top to bottom, shared with Today and
// Progress. Instant with Reduce Motion on.
function enterRise(delay: number) {
  return FadeInDown.duration(360).delay(delay).easing(motionEasing).reduceMotion(motionReduceMotion);
}

// One past day, opened from a frame on the Progress contact sheet: laid
// out like the round result, over that day's own ambient light. The score
// and verdict, the day's true color, the three photos with their scores
// (tap one to view it full screen), and the points it earned.
export default function DayDetailScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { dateKey } = useLocalSearchParams<{ dateKey: string }>();
  const { history } = useHistory();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);

  const record = dateKey ? history[dateKey] : undefined;

  if (!record || !dateKey) {
    return (
      <View style={[styles.screen, { paddingTop: insets.top }]}>
        <View style={styles.header}>
          <BackButton />
        </View>
        <View style={styles.missingBody}>
          <GlassSurface radius={20} style={styles.missingCard}>
            <Text style={styles.missingText}>No record for this day</Text>
          </GlassSurface>
        </View>
      </View>
    );
  }

  const dateLabel = parseDateKey(dateKey).toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
  const colorName = nameColor(record.hue, record.saturation, record.lightness);
  const passed = record.outcome === 'passed';
  const average =
    record.scores.length === 0
      ? 0
      : Math.round(record.scores.reduce((sum, score) => sum + score, 0) / record.scores.length);
  const { cycleNumber, dayInCycle } = cycleInfo(dateKey);

  return (
    <View style={styles.screen}>
      <AmbientBackground hex={record.hex} />
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <BackButton />
        <Text style={styles.headerTitle} numberOfLines={1}>
          {dateLabel}
        </Text>
        {/* Balances the back button so the date stays centered. */}
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentInsetAdjustmentBehavior="never"
        contentContainerStyle={[styles.content, { paddingBottom: spacing.xxl + insets.bottom }]}
      >
        <Animated.View style={styles.scoreBlock} entering={enterRise(0)}>
          <View style={styles.scoreLine} accessible accessibilityLabel={`${average} out of 100`}>
            <Text style={styles.score}>{average}</Text>
            <Text style={styles.scoreOutOf}>/100</Text>
          </View>
          <View style={[styles.verdictPill, passed ? styles.verdictPillPass : styles.verdictPillFail]}>
            <Ionicons name={passed ? 'checkmark' : 'close'} size={18} color={colors.textPrimary} />
            <Text style={styles.verdictText}>{passed ? 'Pass' : 'Fail'}</Text>
          </View>
        </Animated.View>

        {/* The day's true color, flat and exact, with its name below. */}
        <Animated.View style={styles.plateGroup} entering={enterRise(60)}>
          <View
            style={[styles.plate, { backgroundColor: record.hex }]}
            accessible
            accessibilityLabel={`Target color: ${colorName}, ${record.hex}`}
          />
          <Text style={styles.plateCaption}>
            {colorName}
            <Text style={styles.captionDot}>{'  •  '}</Text>
            <Text style={styles.captionHex}>{record.hex}</Text>
          </Text>
        </Animated.View>

        <Animated.View style={styles.frameRow} entering={enterRise(120)}>
          {record.photoUris.map((photoUri, index) => {
            const score = record.scores[index] ?? 0;
            return (
              <PressableOpacity
                key={index}
                style={styles.frameCell}
                accessibilityLabel={`Frame ${index + 1}, ${score} out of 100, tap to view`}
                onPress={() =>
                  router.push({
                    pathname: '/photo-viewer',
                    params: { photoUri, hex: record.hex, frame: String(index + 1), score: String(score) },
                  })
                }
              >
                <GlassSurface radius={16} style={styles.frameTile}>
                  <Image source={{ uri: photoUri }} style={styles.framePhoto} />
                  <Text style={styles.frameNumber}>{String(index + 1).padStart(2, '0')}</Text>
                  <Text style={styles.frameScore}>
                    {score}
                    <Text style={styles.frameOutOf}>/100</Text>
                  </Text>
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
            );
          })}
        </Animated.View>

        <Animated.View entering={enterRise(180)}>
          <GlassSurface radius={20} style={styles.statsBar}>
            <View style={styles.stat}>
              <Ionicons name="star-outline" size={18} color={record.hex} />
              <Text style={styles.statValue}>+{formatPoints(pointsForDay(average))} pts</Text>
            </View>
            <View style={styles.statDivider} />
            <View style={styles.stat}>
              <Text style={styles.statLabel}>
                Cycle {cycleNumber}
                <Text style={styles.statDim}>{'  ·  '}Day {dayInCycle}</Text>
              </Text>
            </View>
          </GlassSurface>
        </Animated.View>

        {/* Share this day as an image: Instagram Story, or the share sheet. */}
        <Animated.View entering={enterRise(240)}>
          <ShareActions dateKey={dateKey} />
        </Animated.View>
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.md,
    },
    headerTitle: {
      ...fonts.primaryMedium,
      flex: 1,
      fontSize: 17,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    headerSpacer: {
      width: 32,
    },
    content: {
      paddingHorizontal: MARGIN,
      paddingTop: spacing.lg,
      gap: spacing.xxl,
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
      fontSize: 72,
      lineHeight: 80,
      letterSpacing: -2,
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    scoreOutOf: {
      ...fonts.light,
      fontSize: 28,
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
    plateGroup: {
      gap: spacing.md,
    },
    // The exact day color: flat, never shaded or overlaid.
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
    frameCell: {
      flex: 1,
    },
    // Nested corners: the photo's radius (12) is the tile's (16) minus the
    // padding between them (4).
    frameTile: {
      padding: spacing.xs,
      paddingBottom: spacing.md,
      gap: spacing.xs,
    },
    framePhoto: {
      width: '100%',
      aspectRatio: 0.85,
      borderRadius: 12,
      borderCurve: 'continuous',
    },
    frameNumber: {
      ...fonts.mono,
      fontSize: 11,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: spacing.xs,
    },
    frameScore: {
      ...fonts.primary,
      fontSize: 16,
      color: colors.textPrimary,
      textAlign: 'center',
      fontVariant: ['tabular-nums'],
    },
    frameOutOf: {
      color: colors.textMuted,
    },
    meterTrack: {
      height: 3,
      borderRadius: 2,
      backgroundColor: colors.textPrimary + '1F',
      marginHorizontal: spacing.md,
      marginTop: spacing.xs,
      overflow: 'hidden',
    },
    meterFill: {
      height: '100%',
      borderRadius: 2,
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
    statDim: {
      color: colors.textMuted,
    },
    missingBody: {
      flex: 1,
      justifyContent: 'center',
      paddingHorizontal: MARGIN,
    },
    missingCard: {
      padding: spacing.xl,
      alignItems: 'center',
    },
    missingText: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.textMuted,
    },
  });
