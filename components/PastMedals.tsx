import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import Svg, { Circle, Defs, RadialGradient, Stop } from 'react-native-svg';

import { motionReduceMotion } from '../constants/motion';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { badgeForPoints, cyclePoints, cycleRangeFor, type Badge } from '../lib/cycle';
import { BADGE_NAMES, formatPoints } from '../lib/pointsExplainer';
import { GlassSurface } from './GlassSurface';
import { Medal } from './Medal';

const CARD_WIDTH = 128;
const MEDAL_SIZE = 64;
const GLOW_SIZE = 120;
// The page margin, so the shelf can scroll edge to edge yet line up with
// the rest of the page at rest.
const MARGIN = 22;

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

// A trophy shelf of the medals earned in finished cycles, newest first.
// Each medal sits on its own glass card in a soft glow of its metal, with
// the medal's name in that colour, the cycle's points and its dates. The
// medals pop in one after another. Cycles that ended without a medal are
// left out. Used on Progress (your own) and on a friend's profile.
export function PastMedals({ rows, currentCycle }: PastMedalsProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();

  const medals: { cycle: number; badge: Badge; points: number }[] = [];
  for (let cycle = currentCycle - 1; cycle >= 1; cycle -= 1) {
    const points = cyclePoints(rows, cycle);
    const badge = badgeForPoints(points, cycle);
    if (badge) medals.push({ cycle, badge, points });
  }

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <Text style={styles.label}>Past medals</Text>
        {medals.length > 0 && <Text style={styles.count}>{medals.length} earned</Text>}
      </View>
      {medals.length === 0 ? (
        <Text style={styles.note}>No medals yet. They are awarded at the end of each cycle.</Text>
      ) : (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          style={styles.shelf}
          contentContainerStyle={styles.shelfContent}
        >
          {medals.map((medal, index) => {
            const tint = colors[TIER_TOKENS[medal.badge]];
            const { startKey, endKey } = cycleRangeFor(medal.cycle);
            return (
              <Animated.View
                key={medal.cycle}
                entering={FadeIn.duration(300).delay(index * 90).reduceMotion(motionReduceMotion)}
              >
                <GlassSurface radius={22} tint={tint} style={styles.card}>
                  <View
                    style={styles.medalStage}
                    accessible
                    accessibilityLabel={`Cycle ${medal.cycle}, ${BADGE_NAMES[medal.badge]}, ${medal.points} points`}
                  >
                    {/* The metal's glow behind the medal. */}
                    <Svg width={GLOW_SIZE} height={GLOW_SIZE} style={styles.glow}>
                      <Defs>
                        <RadialGradient id={`medalGlow${medal.cycle}`} cx="50%" cy="50%" r="50%">
                          <Stop offset="0" stopColor={tint} stopOpacity={0.55} />
                          <Stop offset="0.6" stopColor={tint} stopOpacity={0.12} />
                          <Stop offset="1" stopColor={tint} stopOpacity={0} />
                        </RadialGradient>
                      </Defs>
                      <Circle cx={GLOW_SIZE / 2} cy={GLOW_SIZE / 2} r={GLOW_SIZE / 2} fill={`url(#medalGlow${medal.cycle})`} />
                    </Svg>
                    <Animated.View
                      entering={ZoomIn.springify()
                        .damping(11)
                        .stiffness(140)
                        .delay(120 + index * 90)
                        .reduceMotion(motionReduceMotion)}
                    >
                      <Medal badge={medal.badge} size={MEDAL_SIZE} earned />
                    </Animated.View>
                  </View>
                  <Text style={[styles.tierName, { color: tint }]}>{BADGE_NAMES[medal.badge]}</Text>
                  <Text style={styles.points}>
                    {formatPoints(medal.points)}
                    <Text style={styles.pointsUnit}> pts</Text>
                  </Text>
                  <View style={styles.divider} />
                  <Text style={styles.cycle}>CYCLE {medal.cycle}</Text>
                  <Text style={styles.dates}>
                    {shortDate(startKey)} to {shortDate(endKey)}
                  </Text>
                </GlassSurface>
              </Animated.View>
            );
          })}
        </ScrollView>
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
    // Scrolls under the page margin, so cards can slide edge to edge.
    shelf: {
      marginHorizontal: -MARGIN,
    },
    shelfContent: {
      paddingHorizontal: MARGIN,
      gap: spacing.md,
    },
    card: {
      width: CARD_WIDTH,
      alignItems: 'center',
      paddingTop: spacing.sm,
      paddingBottom: spacing.lg,
      paddingHorizontal: spacing.md,
    },
    medalStage: {
      width: GLOW_SIZE,
      height: 96,
      alignItems: 'center',
      justifyContent: 'center',
    },
    glow: {
      position: 'absolute',
      top: (96 - GLOW_SIZE) / 2,
      left: 0,
    },
    tierName: {
      ...fonts.primaryMedium,
      fontSize: 16,
    },
    points: {
      ...fonts.light,
      fontSize: 20,
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
      marginTop: 2,
    },
    pointsUnit: {
      fontSize: 12,
      color: colors.textMuted,
    },
    divider: {
      alignSelf: 'stretch',
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.textPrimary + '26',
      marginVertical: spacing.sm,
    },
    cycle: {
      ...fonts.mono,
      fontSize: 11,
      letterSpacing: 1,
      color: colors.textPrimary,
    },
    dates: {
      ...fonts.primary,
      fontSize: 11,
      color: colors.textMuted,
      marginTop: 2,
    },
  });
