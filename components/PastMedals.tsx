import { Ionicons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';

import { motionEasing, motionReduceMotion } from '../constants/motion';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { badgeForPoints, cyclePoints, cycleRangeFor, type Badge } from '../lib/cycle';
import { BADGE_NAMES, formatPoints } from '../lib/pointsExplainer';
import { GlassSurface } from './GlassSurface';
import { Medal } from './Medal';
import { PressableOpacity } from './PressableOpacity';

// The medals earned in finished cycles, in one glass card that stays the
// same shape however many cycles go by:
// - on top, a summary: each of the four medals with how many you have
//   earned (dimmed while none), always four columns;
// - below, the latest three medals as rows (the medal, its tier in its
//   metal's colour, the cycle and its dates, the points), and "Show all"
//   to open the rest in place.
// Cycles that ended without a medal are left out. Used on Progress (your
// own) and on a friend's profile.

const SUMMARY_MEDAL = 40;
const ROW_MEDAL = 30;
// How many rows show before "Show all".
const RECENT_COUNT = 3;
// Best first, like the medal ladder read from the top.
const TIERS: Badge[] = ['diamond', 'gold', 'silver', 'bronze'];

const TIER_TOKENS: Record<Badge, 'tierBronze' | 'tierSilver' | 'tierGold' | 'tierDiamond'> = {
  bronze: 'tierBronze',
  silver: 'tierSilver',
  gold: 'tierGold',
  diamond: 'tierDiamond',
};

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
function shortDate(dateKey: string): string {
  const [, month, day] = dateKey.split('-').map(Number);
  return `${day} ${MONTHS[month - 1]}`;
}

type PastMedalsProps = {
  // Every played day, as { date_key, average }.
  rows: { date_key: string; average: number }[];
  // The cycle running today; only the ones before it are finished.
  currentCycle: number;
};

type EarnedMedal = { cycle: number; badge: Badge; points: number };

export function PastMedals({ rows, currentCycle }: PastMedalsProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const [showAll, setShowAll] = useState(false);

  // Newest first.
  const medals: EarnedMedal[] = [];
  for (let cycle = currentCycle - 1; cycle >= 1; cycle -= 1) {
    const points = cyclePoints(rows, cycle);
    const badge = badgeForPoints(points, cycle);
    if (badge) medals.push({ cycle, badge, points });
  }
  const shown = showAll ? medals : medals.slice(0, RECENT_COUNT);
  const hidden = medals.length - RECENT_COUNT;

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.label}>Past medals</Text>
        {medals.length > 0 && <Text style={styles.count}>{medals.length} earned</Text>}
      </View>
      {medals.length === 0 ? (
        <Text style={styles.note}>No medals yet. They are awarded at the end of each cycle.</Text>
      ) : (
        <GlassSurface radius={20} style={styles.card}>
          {/* The four medals and how many of each. */}
          <View style={styles.summary}>
            {TIERS.map((tier, index) => {
              const earned = medals.filter((medal) => medal.badge === tier).length;
              return (
                <View
                  key={tier}
                  style={styles.tier}
                  accessible
                  accessibilityLabel={`${BADGE_NAMES[tier]}, ${earned} earned`}
                >
                  <Animated.View
                    entering={ZoomIn.springify()
                      .damping(14)
                      .stiffness(160)
                      .delay(80 + index * 70)
                      .reduceMotion(motionReduceMotion)}
                  >
                    <Medal badge={tier} size={SUMMARY_MEDAL} earned={earned > 0} />
                  </Animated.View>
                  <Text style={[styles.tierCount, earned === 0 && styles.dim]}>{earned}</Text>
                  <Text style={[styles.tierName, earned === 0 && styles.dim]}>{BADGE_NAMES[tier]}</Text>
                </View>
              );
            })}
          </View>

          {/* The latest medals, newest first. */}
          {shown.map((medal, index) => {
            const tint = colors[TIER_TOKENS[medal.badge]];
            const { startKey, endKey } = cycleRangeFor(medal.cycle);
            return (
              <Animated.View
                key={medal.cycle}
                // Only the rows "Show all" adds fade in.
                entering={
                  index >= RECENT_COUNT
                    ? FadeIn.duration(220).easing(motionEasing).reduceMotion(motionReduceMotion)
                    : undefined
                }
              >
                <View style={[styles.divider, index > 0 && styles.dividerInset]} />
                <View
                  style={styles.row}
                  accessible
                  accessibilityLabel={`Cycle ${medal.cycle}, ${BADGE_NAMES[medal.badge]}, ${medal.points} points`}
                >
                  <Medal badge={medal.badge} size={ROW_MEDAL} earned />
                  <View style={styles.rowText}>
                    <Text style={[styles.rowTier, { color: tint }]}>{BADGE_NAMES[medal.badge]}</Text>
                    <Text style={styles.rowCycle} numberOfLines={1}>
                      Cycle {medal.cycle} · {shortDate(startKey)} to {shortDate(endKey)}
                    </Text>
                  </View>
                  <Text style={styles.rowPoints}>
                    {formatPoints(medal.points)}
                    <Text style={styles.rowUnit}> pts</Text>
                  </Text>
                </View>
              </Animated.View>
            );
          })}

          {hidden > 0 && (
            <>
              <View style={[styles.divider, styles.dividerInset]} />
              <PressableOpacity
                onPress={() => setShowAll((open) => !open)}
                accessibilityRole="button"
                style={styles.showAll}
              >
                <Text style={styles.showAllText}>{showAll ? 'Show less' : `Show all ${medals.length}`}</Text>
                <Ionicons name={showAll ? 'chevron-up' : 'chevron-down'} size={14} color={colors.textMuted} />
              </PressableOpacity>
            </>
          )}
        </GlassSurface>
      )}
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    section: {
      gap: spacing.md,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
    },
    label: {
      ...fonts.primaryMedium,
      fontSize: 15,
      color: colors.textMuted,
    },
    count: {
      ...fonts.mono,
      fontSize: 12,
      color: colors.textMuted,
    },
    note: {
      ...fonts.primary,
      fontSize: 14,
      color: colors.textMuted,
    },
    card: {
      paddingBottom: spacing.xs,
    },
    // Four even columns with plenty of air above and below.
    summary: {
      flexDirection: 'row',
      paddingTop: spacing.xl,
      paddingBottom: spacing.xl,
      paddingHorizontal: spacing.sm,
    },
    tier: {
      flex: 1,
      alignItems: 'center',
    },
    tierCount: {
      ...fonts.light,
      fontSize: 24,
      lineHeight: 28,
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
      marginTop: spacing.md,
    },
    tierName: {
      ...fonts.primary,
      fontSize: 12,
      color: colors.textMuted,
      marginTop: 2,
    },
    dim: {
      opacity: 0.45,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.textPrimary + '1F',
    },
    // Between rows, the line starts where the text does, like iOS lists.
    dividerInset: {
      marginLeft: spacing.lg + ROW_MEDAL + spacing.md,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 64,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.md,
      gap: spacing.md,
    },
    rowText: {
      flex: 1,
      gap: 2,
    },
    rowTier: {
      ...fonts.primaryMedium,
      fontSize: 15,
    },
    rowCycle: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
    },
    rowPoints: {
      ...fonts.light,
      fontSize: 17,
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    rowUnit: {
      fontSize: 12,
      color: colors.textMuted,
    },
    showAll: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.xs,
      paddingVertical: spacing.md,
    },
    showAllText: {
      ...fonts.primaryMedium,
      fontSize: 14,
      color: colors.textMuted,
    },
  });
