import { StyleSheet, Text, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';

import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { BADGE_THRESHOLDS, type Badge } from '../lib/cycle';
import { BADGE_NAMES, formatPoints } from '../lib/pointsExplainer';
import { GlassSurface } from './GlassSurface';
import { Medal } from './Medal';

type MedalProgressProps = {
  // This cycle's points so far.
  points: number;
  // Days played so far this cycle, for the "at your pace" estimate.
  playedCount: number;
  // Days still playable this cycle, today included if not played yet.
  availableDays: number;
  // The day's color, for the "You" marker on the track.
  hex: string;
  // Whose progress this is: 'you' on your own Progress, 'them' on a
  // friend's profile (the marker reads "Now" and the estimate says
  // "their pace").
  who?: 'you' | 'them';
};

const BADGE_COLOR_TOKENS: Record<Badge, 'tierBronze' | 'tierSilver' | 'tierGold' | 'tierDiamond'> = {
  bronze: 'tierBronze',
  silver: 'tierSilver',
  gold: 'tierGold',
  diamond: 'tierDiamond',
};

// The most points one day can earn (50 for playing plus up to 100 for the
// score), and a typical day, used for the estimate before any day is
// played this cycle.
const MAX_DAY_POINTS = 150;
const TYPICAL_DAY_POINTS = 125;

const SHOWCASE_MEDAL = 76;
const RING_SIZE = 104;
const RING_STROKE = 3;
const TRACK_MEDAL = 28;
const MARKER_SIZE = 10;

// Bronze first.
const LADDER = BADGE_THRESHOLDS.slice().reverse();
const TRACK_MAX = LADDER[LADDER.length - 1].minPoints;

function estimateText(
  remaining: number,
  playedCount: number,
  points: number,
  availableDays: number,
  who: 'you' | 'them'
): string {
  if (remaining > availableDays * MAX_DAY_POINTS) return 'Out of reach this cycle';
  const pace = playedCount > 0 ? points / playedCount : TYPICAL_DAY_POINTS;
  const days = Math.max(1, Math.ceil(remaining / pace));
  if (days > availableDays) return 'Needs high scores every day left';
  return `About ${days} played ${days === 1 ? 'day' : 'days'} at ${who === 'you' ? 'your' : 'their'} pace`;
}

// Where you stand on this cycle's medals, made to look forward to:
// - A showcase of the next medal: its real design, dimmed until earned,
//   inside a ring that fills as you get closer, with the points to go and
//   an honest estimate of how many played days that is.
// - A true-to-scale track from 0 to 3,750 points: each medal sits at its
//   real threshold and a "You" marker in the day's color shows exactly
//   where you are.
export function MedalProgress({ points, playedCount, availableDays, hex, who = 'you' }: MedalProgressProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();

  const next = LADDER.find((rung) => points < rung.minPoints) ?? null;
  const earned = LADDER.filter((rung) => points >= rung.minPoints);
  const highest = earned.length > 0 ? earned[earned.length - 1] : null;
  // The medal in the showcase: the next one to earn, or the top one once
  // everything is earned.
  const showcase = next ?? LADDER[LADDER.length - 1];
  const bandStart = highest && next ? highest.minPoints : next ? 0 : showcase.minPoints;
  const bandShare = next ? (points - bandStart) / (next.minPoints - bandStart) : 1;

  const ringRadius = RING_SIZE / 2 - RING_STROKE;
  const ringLength = 2 * Math.PI * ringRadius;
  const showcaseColor = colors[BADGE_COLOR_TOKENS[showcase.badge]];

  const youShare = Math.min(1, points / TRACK_MAX);

  return (
    <GlassSurface radius={24} style={styles.card}>
      <View style={styles.showcaseRow}>
        <View style={styles.ring}>
          <Svg width={RING_SIZE} height={RING_SIZE} style={StyleSheet.absoluteFill}>
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={ringRadius}
              stroke={colors.textPrimary}
              strokeOpacity={0.12}
              strokeWidth={RING_STROKE}
              fill="none"
            />
            <Circle
              cx={RING_SIZE / 2}
              cy={RING_SIZE / 2}
              r={ringRadius}
              stroke={showcaseColor}
              strokeWidth={RING_STROKE}
              strokeLinecap="round"
              fill="none"
              strokeDasharray={`${ringLength * Math.max(0.001, bandShare)} ${ringLength}`}
              transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
            />
          </Svg>
          <Medal badge={showcase.badge} size={SHOWCASE_MEDAL} earned={!next} />
        </View>

        <View
          style={styles.showcaseText}
          accessible
          accessibilityLabel={
            next
              ? `${points} points. ${next.minPoints - points} points to ${BADGE_NAMES[next.badge]}.`
              : `${points} points. Diamond earned.`
          }
        >
          <View style={styles.pointsLine}>
            <Text style={styles.points}>{formatPoints(points)}</Text>
            <Text style={styles.pointsUnit}>pts</Text>
          </View>
          {next ? (
            <>
              <Text style={styles.toGo}>
                {formatPoints(next.minPoints - points)} to {BADGE_NAMES[next.badge]}
              </Text>
              <Text style={styles.estimate}>
                {estimateText(next.minPoints - points, playedCount, points, availableDays, who)}
              </Text>
            </>
          ) : (
            <>
              <Text style={styles.toGo}>Diamond earned</Text>
              <Text style={styles.estimate}>The top medal this cycle</Text>
            </>
          )}
        </View>
      </View>

      {/* The scaled track. The rail is inset by half a medal on each side,
          so the Diamond at 3,750 sits fully inside the card. */}
      <View style={styles.track}>
        <View style={styles.rail}>
          <View style={styles.railLine} />
          <View style={[styles.railLit, { width: `${youShare * 100}%`, backgroundColor: hex }]} />

          {LADDER.map((rung) => {
            const share = rung.minPoints / TRACK_MAX;
            const isEarned = points >= rung.minPoints;
            return (
              <View key={rung.badge} style={[styles.trackStop, { left: `${share * 100}%` }]}>
                <Medal badge={rung.badge} size={TRACK_MEDAL} earned={isEarned} />
                <Text style={[styles.threshold, isEarned && styles.thresholdEarned]}>
                  {formatPoints(rung.minPoints)}
                </Text>
              </View>
            );
          })}

          {/* "You": a dot on the line in the day's color, with its label
              above the medals. Drawn after them so it's never hidden. */}
          <Text style={[styles.youLabel, { left: `${youShare * 100}%` }]} pointerEvents="none">
            {who === 'you' ? 'You' : 'Now'}
          </Text>
          <View
            style={[styles.marker, { left: `${youShare * 100}%`, backgroundColor: hex, borderColor: colors.background }]}
            pointerEvents="none"
          />
        </View>
      </View>
    </GlassSurface>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    card: {
      padding: spacing.xl,
      gap: spacing.xl,
    },
    showcaseRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xl,
    },
    ring: {
      width: RING_SIZE,
      height: RING_SIZE,
      alignItems: 'center',
      justifyContent: 'center',
    },
    showcaseText: {
      flex: 1,
      gap: spacing.xs,
    },
    pointsLine: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: spacing.xs,
    },
    points: {
      ...fonts.light,
      fontSize: 40,
      lineHeight: 46,
      letterSpacing: -1,
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    pointsUnit: {
      ...fonts.light,
      fontSize: 18,
      color: colors.textMuted,
    },
    toGo: {
      ...fonts.primaryMedium,
      fontSize: 15,
      color: colors.textPrimary,
    },
    estimate: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
    },
    // Room above the line for the "You" label and below for thresholds.
    track: {
      height: 72,
      paddingHorizontal: TRACK_MEDAL / 2,
    },
    rail: {
      flex: 1,
      marginTop: 22,
    },
    railLine: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: TRACK_MEDAL / 2 - 1,
      height: 2,
      borderRadius: 1,
      backgroundColor: colors.textPrimary + '1F',
    },
    railLit: {
      position: 'absolute',
      left: 0,
      top: TRACK_MEDAL / 2 - 1,
      height: 2,
      borderRadius: 1,
    },
    // Centered over the marker, above the row of medals.
    youLabel: {
      ...fonts.mono,
      position: 'absolute',
      top: -20,
      width: 40,
      marginLeft: -20,
      fontSize: 11,
      lineHeight: 14,
      textAlign: 'center',
      color: colors.textPrimary,
    },
    // Centered on the line.
    marker: {
      position: 'absolute',
      top: TRACK_MEDAL / 2 - MARKER_SIZE / 2,
      width: MARKER_SIZE,
      height: MARKER_SIZE,
      marginLeft: -MARKER_SIZE / 2,
      borderRadius: MARKER_SIZE / 2,
      borderWidth: 2,
    },
    trackStop: {
      position: 'absolute',
      top: 0,
      width: 48,
      marginLeft: -24,
      alignItems: 'center',
      gap: spacing.xs,
    },
    threshold: {
      ...fonts.mono,
      fontSize: 11,
      color: colors.textMuted,
    },
    thresholdEarned: {
      color: colors.textPrimary,
    },
  });
