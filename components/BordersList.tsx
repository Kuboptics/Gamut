import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';

import { motionEasing, motionReduceMotion } from '../constants/motion';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import type { Achievement } from '../lib/achievements';
import {
  ACHIEVEMENT_BORDERS,
  BORDER_NAMES,
  type AchievementBorderId,
  type BorderId,
  type ChosenBorderId,
} from '../lib/borders';
import { Avatar } from './Avatar';
import { GlassSurface } from './GlassSurface';
import { PressableOpacity } from './PressableOpacity';

// Every border, one row each, in one glass card like Settings' own lists,
// in the profile sheet (Settings, tap your photo). See
// docs/superpowers/specs/2026-12-17-border-collection-design.md.
//
// Each row: a small still preview on your photo, the border's name, what
// it takes in one line, a progress bar while it is locked, and on the
// right a check for the one you wear or a lock. Tapping a row shows that
// border on the large photo above (components/ProfilePhotoModal.tsx);
// tapping an unlocked one also wears it. A border unlocked since you last
// looked says "New", once. Creator sits apart in its own card at the end:
// locked for everyone but the two people who made Gamut.

// A row of the list: a border, or none.
export type BorderChoice = BorderId | 'none';

const PREVIEW_SIZE = 40;
// The preview's column: wide enough for the border reaching outside the
// photo, so the text lines up the same on every row.
const PREVIEW_COLUMN = 56;
const ROW_PADDING = spacing.lg;
// Which unlocked borders you have already seen here, on this phone.
const SEEN_KEY = 'gamut.bordersSeen';

// What a border takes, how far along you are, and whether it is yours.
export type BorderDetails = {
  title: string;
  description: string;
  locked: boolean;
  // While locked, with a count to show (goals above one).
  progress: { current: number; goal: number } | null;
};

export function borderDetails(
  choice: BorderChoice,
  progress: Record<AchievementBorderId, Achievement>,
  unlockAll: boolean,
  winnerNow: boolean,
  lastCycle: number,
  // Whether you are one of Gamut's creators (lib/borders.ts, isCreator).
  creator: boolean
): BorderDetails {
  if (choice === 'none') {
    return { title: 'None', description: 'Just your photo', locked: false, progress: null };
  }
  if (choice === 'winner') {
    return {
      title: BORDER_NAMES.winner,
      description: winnerNow ? `Yours all of Cycle ${lastCycle + 1}` : 'Top your friends in a cycle',
      locked: !winnerNow,
      progress: null,
    };
  }
  if (choice === 'creator') {
    return {
      title: BORDER_NAMES.creator,
      description: creator ? 'You made Gamut' : "Reserved for Gamut's creators",
      locked: !creator,
      progress: null,
    };
  }
  const step = progress[choice];
  const locked = !unlockAll && !step.unlocked;
  return {
    title: BORDER_NAMES[choice],
    description: step.rule,
    locked,
    progress: locked && step.goal > 1 ? { current: step.current, goal: step.goal } : null,
  };
}

type BordersListProps = {
  name: string;
  url?: string;
  // The cycle just finished (the Winner and Spectrum previews use it).
  lastCycle: number;
  // Whether you won the Winner border for this cycle (it can be picked).
  winnerNow: boolean;
  // Whether you wear it now (a winner may pick another border instead).
  wearingWinner: boolean;
  // The border you chose (worn whenever Winner isn't), or null for none.
  chosen: ChosenBorderId | null;
  progress: Record<AchievementBorderId, Achievement>;
  // Development only: every border shows as unlocked (not Creator).
  unlockAll: boolean;
  // Whether you are one of Gamut's creators.
  creator: boolean;
  // The row shown on the large photo.
  focused: BorderChoice;
  onPress: (choice: BorderChoice) => void;
};

export function BordersList({
  name,
  url,
  lastCycle,
  winnerNow,
  wearingWinner,
  chosen,
  progress,
  unlockAll,
  creator,
  focused,
  onPress,
}: BordersListProps) {
  const styles = useThemedStyles(makeStyles);
  const fresh = useNewUnlocks(ACHIEVEMENT_BORDERS.filter((id) => progress[id].unlocked));
  const wearing: BorderChoice = wearingWinner ? 'winner' : (chosen ?? 'none');
  const rows: BorderChoice[] = ['winner', ...ACHIEVEMENT_BORDERS, 'none'];
  const row = (choice: BorderChoice) => (
    <Row
      name={name}
      url={url}
      choice={choice}
      lastCycle={lastCycle}
      details={borderDetails(choice, progress, unlockAll, winnerNow, lastCycle, creator)}
      wearing={wearing === choice}
      next={wearingWinner && chosen !== null && choice === chosen}
      focused={focused === choice}
      fresh={choice !== 'winner' && choice !== 'none' && choice !== 'creator' && fresh.has(choice)}
      onPress={() => onPress(choice)}
    />
  );

  return (
    <View style={styles.wrap}>
      {wearingWinner && chosen && (
        <Text style={styles.note}>
          {BORDER_NAMES[chosen]} comes back when Cycle {lastCycle + 1} ends.
        </Text>
      )}
      <GlassSurface radius={20} style={styles.card}>
        {rows.map((choice, index) => (
          <View key={choice}>
            {index > 0 && <View style={styles.divider} />}
            {row(choice)}
          </View>
        ))}
      </GlassSurface>
      {/* Apart from the rest: not earned by playing. */}
      <GlassSurface radius={20} style={styles.card}>
        {row('creator')}
      </GlassSurface>
    </View>
  );
}

const fadeIn = (duration: number) => FadeIn.duration(duration).easing(motionEasing).reduceMotion(motionReduceMotion);
const fadeOut = (duration: number) => FadeOut.duration(duration).easing(motionEasing).reduceMotion(motionReduceMotion);

function Row({
  name,
  url,
  choice,
  lastCycle,
  details,
  wearing,
  next,
  focused,
  fresh,
  onPress,
}: {
  name: string;
  url?: string;
  choice: BorderChoice;
  lastCycle: number;
  details: BorderDetails;
  wearing: boolean;
  next: boolean;
  focused: boolean;
  fresh: boolean;
  onPress: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const { title, description, locked, progress } = details;
  return (
    <PressableOpacity
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: wearing }}
      accessibilityLabel={[
        title,
        wearing ? 'wearing' : locked ? 'locked' : null,
        description,
        progress ? `${progress.current} of ${progress.goal}` : null,
      ]
        .filter(Boolean)
        .join(', ')}
      style={styles.row}
    >
      {/* The row shown on the large photo sits on a soft highlight that
          fades in and out as you move between rows. */}
      {focused && <Animated.View entering={fadeIn(180)} exiting={fadeOut(180)} style={styles.focus} />}

      <View style={[styles.preview, locked && styles.locked]}>
        <Avatar
          name={name}
          size={PREVIEW_SIZE}
          url={url}
          border={choice === 'none' ? null : { id: choice, lastCycle }}
          borderStill
        />
      </View>

      <View style={styles.text}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, locked && styles.muted]} numberOfLines={1}>
            {title}
          </Text>
          {fresh && (
            <View style={styles.freshPill}>
              <Text style={styles.freshText}>New</Text>
            </View>
          )}
        </View>
        <Text style={styles.description} numberOfLines={1}>
          {description}
        </Text>
        {progress && <ProgressBar current={progress.current} goal={progress.goal} />}
      </View>

      <View style={styles.accessory}>
        {wearing ? (
          // Moves to the row you pick with a short fade and scale.
          <Animated.View
            key="wearing"
            entering={ZoomIn.duration(220).easing(motionEasing).reduceMotion(motionReduceMotion)}
            exiting={fadeOut(120)}
            style={styles.check}
          >
            <Ionicons name="checkmark" size={15} color={colors.background} />
          </Animated.View>
        ) : next ? (
          <Text style={styles.next}>Next</Text>
        ) : locked ? (
          <Ionicons name="lock-closed" size={15} color={colors.textMuted} />
        ) : null}
      </View>
    </PressableOpacity>
  );
}

// A thin bar of how far along a locked border is, with the count.
function ProgressBar({ current, goal }: { current: number; goal: number }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.progressRow}>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${(current / goal) * 100}%` }]} />
      </View>
      <Text style={styles.count}>
        {current}/{goal}
      </Text>
    </View>
  );
}

// The borders unlocked since you last opened this list on this phone. They
// stay "New" for as long as the sheet is open, then are remembered as seen.
function useNewUnlocks(unlocked: AchievementBorderId[]): Set<string> {
  const [fresh, setFresh] = useState<Set<string>>(() => new Set());
  const key = unlocked.join(',');
  useEffect(() => {
    if (!key) return;
    let cancelled = false;
    const ids = key.split(',');
    AsyncStorage.getItem(SEEN_KEY)
      .then((raw) => {
        const seen: unknown = raw ? JSON.parse(raw) : [];
        const seenIds = Array.isArray(seen) ? seen.filter((id): id is string => typeof id === 'string') : [];
        const news = ids.filter((id) => !seenIds.includes(id));
        if (news.length === 0 || cancelled) return;
        setFresh((previous) => new Set([...previous, ...news]));
        return AsyncStorage.setItem(SEEN_KEY, JSON.stringify(Array.from(new Set([...seenIds, ...ids]))));
      })
      .catch(() => {
        // Without the saved list, nothing is marked New.
      });
    return () => {
      cancelled = true;
    };
  }, [key]);
  return fresh;
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    wrap: {
      gap: spacing.md,
    },
    note: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
      paddingHorizontal: spacing.xs,
    },
    card: {
      paddingVertical: spacing.xs,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      minHeight: 76,
      paddingHorizontal: ROW_PADDING,
      paddingVertical: spacing.md,
      gap: spacing.md,
    },
    focus: {
      ...StyleSheet.absoluteFillObject,
      marginHorizontal: spacing.xs,
      borderRadius: 14,
      borderCurve: 'continuous',
      backgroundColor: colors.textPrimary + '12',
    },
    // The dividers start where the text does, like iOS lists.
    divider: {
      height: StyleSheet.hairlineWidth,
      marginLeft: ROW_PADDING + PREVIEW_COLUMN + spacing.md,
      backgroundColor: colors.textPrimary + '1F',
    },
    preview: {
      width: PREVIEW_COLUMN,
      alignItems: 'center',
      justifyContent: 'center',
    },
    locked: {
      opacity: 0.4,
    },
    text: {
      flex: 1,
      justifyContent: 'center',
      gap: 3,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    title: {
      ...fonts.primary,
      fontSize: 16,
      color: colors.textPrimary,
    },
    muted: {
      color: colors.textMuted,
    },
    freshPill: {
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 6,
      backgroundColor: colors.textPrimary,
    },
    freshText: {
      ...fonts.primaryMedium,
      fontSize: 11,
      color: colors.background,
    },
    description: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
    },
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: 3,
    },
    track: {
      flex: 1,
      maxWidth: 120,
      height: 3,
      borderRadius: 1.5,
      backgroundColor: colors.textPrimary + '1F',
      overflow: 'hidden',
    },
    fill: {
      height: 3,
      borderRadius: 1.5,
      backgroundColor: colors.textPrimary + 'B3',
    },
    count: {
      ...fonts.mono,
      fontSize: 11,
      color: colors.textMuted,
    },
    // A fixed column on the right, so the text never shifts when the
    // check moves.
    accessory: {
      width: 28,
      alignItems: 'flex-end',
      justifyContent: 'center',
    },
    check: {
      width: 22,
      height: 22,
      borderRadius: 11,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.textPrimary,
    },
    next: {
      ...fonts.primary,
      fontSize: 12,
      color: colors.textMuted,
    },
  });
