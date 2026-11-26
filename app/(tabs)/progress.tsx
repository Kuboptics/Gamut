import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientBackground } from '../../components/AmbientBackground';
import { AppHeader } from '../../components/AppHeader';
import { BodyText } from '../../components/BodyText';
import { CollapsibleCard } from '../../components/CollapsibleCard';
import { FlameIcon } from '../../components/FlameIcon';
import { Medal } from '../../components/Medal';
import { MedalProgress } from '../../components/MedalProgress';
import { PressableOpacity } from '../../components/PressableOpacity';
import { TabFade } from '../../components/TabFade';
import { motionEasing, motionReduceMotion } from '../../constants/motion';
import { fonts, spacing, TAB_BAR_CLEARANCE, type ThemeColors } from '../../constants/theme';
import { useHistory, type DayRecord } from '../../context/HistoryContext';
import { useStreak } from '../../context/StreakContext';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { useTabSwipe } from '../../hooks/useTabSwipe';
import { cycleInfo, cycleLength, cyclePoints, cycleRangeFor } from '../../lib/cycle';
import { getDailyTarget } from '../../lib/dailyColor';
import {
  BADGE_LADDER,
  BADGES_SECTION_TITLE,
  CROWN_SECTION_TITLE,
  POINTS_EXPLAINER_SECTIONS,
  POINTS_EXPLAINER_TITLE,
  STREAK_SECTION_TITLE,
} from '../../lib/pointsExplainer';
import { todayKey } from '../../lib/streak';

// The page margin from the Afterlight design.
const MARGIN = 22;
// The contact sheet: 5 frames per row, so a 10-day cycle is 2 rows.
const GRID_COLUMNS = 5;
const TEXT_MAX_FONT_SCALE = 1.2;
const EXPLAINER_ICON_SIZE = 15;


function daysLeftText(daysLeft: number): string {
  if (daysLeft === 0) return 'Last day';
  return `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left`;
}

// A YYYY-MM-DD key `days` after `startKey`, computed in UTC so a daylight
// saving change can never skip or repeat a day.
function addDaysToKey(startKey: string, days: number): string {
  const [year, month, day] = startKey.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

// A day's average, rounded the same way the result screen does.
function dayAverage(record: DayRecord): number {
  if (record.scores.length === 0) return 0;
  return Math.round(record.scores.reduce((sum, score) => sum + score, 0) / record.scores.length);
}

// "Daily exposure" style entrance, shared with Today: a short fade and
// rise, staggered top to bottom. Instant with Reduce Motion on.
function enterRise(delay: number) {
  return FadeInDown.duration(360).delay(delay).easing(motionEasing).reduceMotion(motionReduceMotion);
}

// The Progress tab, "Your archive": this cycle's points and badges, the
// days as a contact sheet where every played day shows its real target
// color, the streak, and how points work.
export default function ProgressScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { currentStreak, isLoaded: streakLoaded } = useStreak();
  const { history, isLoaded: historyLoaded } = useHistory();
  const swipeHandlers = useTabSwipe(1);
  const todayTarget = getDailyTarget();

  const today = todayKey();
  const { cycleNumber, dayInCycle, daysLeft } = cycleInfo(today);
  const { startKey } = cycleRangeFor(cycleNumber);
  const cycleDateKeys = Array.from({ length: cycleLength(cycleNumber) }, (_, index) => addDaysToKey(startKey, index));

  const rows = Object.entries(history).map(([dateKey, record]) => ({ date_key: dateKey, average: dayAverage(record) }));
  const points = cyclePoints(rows, cycleNumber);
  const playedCount = cycleDateKeys.filter((dateKey) => history[dateKey]).length;
  const gridRows = Array.from({ length: Math.ceil(cycleDateKeys.length / GRID_COLUMNS) }, (_, rowIndex) =>
    cycleDateKeys.slice(rowIndex * GRID_COLUMNS, (rowIndex + 1) * GRID_COLUMNS)
  );

  return (
    <View style={styles.screen} {...swipeHandlers}>
      <AmbientBackground hex={todayTarget.hex} />
      <AppHeader showMeta={false} />
      <TabFade>
        <ScrollView
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[styles.content, { paddingBottom: spacing.xxl + insets.bottom + TAB_BAR_CLEARANCE }]}
        >
          <Animated.View style={styles.titleBlock} entering={enterRise(0)}>
            <Text style={styles.title} accessibilityRole="header">
              Your archive
            </Text>
            {/* The cycle as a strip of one segment per day, instead of
                another line of text: past days lit (brighter when played),
                today in today's color, days to come faint. */}
            <View
              style={styles.cycleStrip}
              accessible
              accessibilityLabel={`Cycle ${cycleNumber}, day ${dayInCycle} of ${cycleDateKeys.length}, ${daysLeftText(daysLeft)}`}
            >
              <Text style={styles.cycleLabel}>CYCLE {cycleNumber}</Text>
              <View style={styles.segments}>
                {cycleDateKeys.map((dateKey) => (
                  <View
                    key={dateKey}
                    style={[
                      styles.segment,
                      dateKey === today
                        ? { backgroundColor: todayTarget.hex }
                        : dateKey < today
                          ? history[dateKey]
                            ? styles.segmentPlayed
                            : styles.segmentMissed
                          : styles.segmentFuture,
                    ]}
                  />
                ))}
              </View>
              <Text style={styles.daysLeft}>{daysLeftText(daysLeft)}</Text>
            </View>
          </Animated.View>

          <Animated.View entering={enterRise(60)}>
            {historyLoaded ? (
              <MedalProgress
                points={points}
                playedCount={playedCount}
                availableDays={daysLeft + (history[today] ? 0 : 1)}
                hex={todayTarget.hex}
              />
            ) : (
              <Text style={styles.subtitleDim}>Loading…</Text>
            )}
          </Animated.View>

          {/* The contact sheet: one frame per day of the cycle. Played days
              show that day's actual target color and open the day; today,
              not played yet, is outlined in today's color; missed days are
              a faint outline; days still to come are a faint fill. */}
          <Animated.View style={styles.sheet} entering={FadeIn.duration(420).delay(180).reduceMotion(motionReduceMotion)}>
            {gridRows.map((rowKeys, rowIndex) => (
              <View key={rowIndex} style={styles.sheetRow}>
                {rowKeys.map((dateKey, columnIndex) => {
                  const dayNumber = rowIndex * GRID_COLUMNS + columnIndex + 1;
                  const record = history[dateKey];
                  const isToday = dateKey === today;
                  const isFuture = dateKey > today;
                  if (record) {
                    return (
                      <PressableOpacity
                        key={dateKey}
                        style={[styles.cell, { backgroundColor: record.hex }, isToday && styles.cellTodayPlayed]}
                        accessibilityLabel={`Day ${dayNumber}, ${record.outcome === 'passed' ? 'passed' : 'failed'}, ${dayAverage(record)} out of 100`}
                        onPress={() => router.push({ pathname: '/day-detail', params: { dateKey } })}
                      />
                    );
                  }
                  return (
                    <View
                      key={dateKey}
                      style={[
                        styles.cell,
                        isFuture ? styles.cellFuture : styles.cellMissed,
                        isToday && { borderColor: todayTarget.hex, borderWidth: 1.5, borderStyle: 'solid' },
                      ]}
                      accessibilityLabel={`Day ${dayNumber}, ${isToday ? 'today, not played yet' : isFuture ? 'still to come' : 'missed'}`}
                    />
                  );
                })}
              </View>
            ))}
          </Animated.View>

          <Animated.View style={styles.statsRow} entering={enterRise(240)}>
            {streakLoaded && (
              <View style={styles.stat}>
                <FlameIcon size={16} dimmed={currentStreak === 0} />
                <Text style={styles.statText}>
                  {currentStreak} day streak
                </Text>
              </View>
            )}
            <Text style={styles.statMuted}>{playedCount} played</Text>
          </Animated.View>

          {/* A quiet reference card at the bottom, closed until tapped. The
              copy lives in lib/pointsExplainer.ts so Settings can reuse
              it. The card brings its own page margin, so this cancels the
              scroll content's. */}
          <View style={styles.explainerWrap}>
            <CollapsibleCard title={POINTS_EXPLAINER_TITLE}>
              {POINTS_EXPLAINER_SECTIONS.map((section) => (
                <View key={section.title} style={styles.explainerSection}>
                  {/* Crown and Streak get their leaderboard icon in front of
                      the heading; every other heading is text only. */}
                  <View style={styles.explainerHeadingRow}>
                    {section.title === CROWN_SECTION_TITLE && (
                      <MaterialCommunityIcons name="crown" size={EXPLAINER_ICON_SIZE} color={colors.medalGold} />
                    )}
                    {section.title === STREAK_SECTION_TITLE && <FlameIcon size={EXPLAINER_ICON_SIZE} />}
                    <BodyText style={styles.explainerHeading}>{section.title}</BodyText>
                  </View>
                  <BodyText style={styles.explainerBody}>{section.body}</BodyText>

                  {/* The four medals side by side, in their real design, each
                      with its name and the points it needs. */}
                  {section.title === BADGES_SECTION_TITLE && (
                    <View style={styles.medalRow}>
                      {BADGE_LADDER.map((rung) => (
                        <View
                          key={rung.badge}
                          style={styles.medalCell}
                          accessible
                          accessibilityLabel={`${rung.name}, ${rung.threshold} points`}
                        >
                          <Medal badge={rung.badge} size={40} earned />
                          <BodyText style={styles.medalName} maxFontSizeMultiplier={TEXT_MAX_FONT_SCALE}>
                            {rung.name}
                          </BodyText>
                          <Text style={styles.medalPoints} maxFontSizeMultiplier={TEXT_MAX_FONT_SCALE}>
                            {rung.threshold}
                          </Text>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              ))}
            </CollapsibleCard>
          </View>
        </ScrollView>
      </TabFade>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingHorizontal: MARGIN,
      gap: spacing.xxl,
    },
    titleBlock: {
      gap: spacing.lg,
      marginTop: spacing.sm,
    },
    cycleStrip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    cycleLabel: {
      ...fonts.mono,
      fontSize: 12,
      letterSpacing: 1,
      color: colors.textPrimary,
    },
    segments: {
      flex: 1,
      flexDirection: 'row',
      gap: spacing.xs,
    },
    segment: {
      flex: 1,
      height: 4,
      borderRadius: 2,
    },
    segmentPlayed: {
      backgroundColor: colors.textPrimary + 'B3',
    },
    segmentMissed: {
      backgroundColor: colors.textPrimary + '40',
    },
    segmentFuture: {
      backgroundColor: colors.textPrimary + '1A',
    },
    daysLeft: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
    },
    title: {
      ...fonts.primary,
      fontSize: 28,
      lineHeight: 34,
      letterSpacing: -0.3,
      color: colors.textPrimary,
    },
    subtitle: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.textPrimary,
    },
    subtitleDim: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.textMuted,
    },
    sheet: {
      gap: spacing.sm,
    },
    sheetRow: {
      flexDirection: 'row',
      gap: spacing.sm,
    },
    cell: {
      flex: 1,
      aspectRatio: 1,
      borderRadius: 8,
      borderCurve: 'continuous',
    },
    // Today, already played: its color, with a thin ring so today still
    // stands out in the sheet.
    cellTodayPlayed: {
      borderWidth: 1.5,
      borderColor: colors.textPrimary,
    },
    cellMissed: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.textPrimary + '33',
    },
    cellFuture: {
      backgroundColor: colors.textPrimary + '0A',
    },
    statsRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      alignItems: 'center',
      marginTop: -spacing.md,
    },
    stat: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    statText: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.textPrimary,
    },
    statMuted: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.textMuted,
    },
    explainerWrap: {
      marginHorizontal: -MARGIN,
      marginTop: -spacing.md,
    },
    explainerHeadingRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    medalRow: {
      flexDirection: 'row',
      justifyContent: 'space-between',
      marginTop: spacing.sm,
    },
    medalCell: {
      flex: 1,
      alignItems: 'center',
      gap: spacing.xs,
    },
    medalName: {
      ...fonts.primaryMedium,
      fontSize: 13,
      color: colors.textPrimary,
      marginTop: spacing.xs,
    },
    medalPoints: {
      ...fonts.mono,
      fontSize: 12,
      color: colors.textMuted,
    },
    explainerSection: {
      gap: spacing.xs,
    },
    explainerHeading: {
      ...fonts.primarySemiBold,
    },
    explainerBody: {
      color: colors.textMuted,
    },
  });
