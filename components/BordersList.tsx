import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, FadeOut, ZoomIn } from 'react-native-reanimated';

import { motionEasing, motionReduceMotion } from '../constants/motion';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import type { Achievement } from '../lib/achievements';
import { ACHIEVEMENT_BORDERS, BORDER_NAMES, type AchievementBorderId, type BorderId } from '../lib/borders';
import { Avatar } from './Avatar';
import { BORDER_PAD_RATIO } from './AvatarBorder';
import { PressableOpacity } from './PressableOpacity';

// Every border, one row each, in the profile sheet (Settings, tap your
// photo). See docs/superpowers/specs/2026-12-17-border-collection-design.md.
//
// Each row: a small preview on your photo, the border's name, what it
// takes in a sentence, a progress bar while it is locked, and on the right
// a check for the one you wear or a lock. Tapping a row shows that border
// on the large photo above (components/ProfilePhotoModal.tsx); tapping an unlocked
// one also wears it. A border unlocked since you last looked says "New",
// once.

// A row of the list: a border, or none.
export type BorderChoice = BorderId | 'none';

const PREVIEW_SIZE = 36;
// The preview's box, with room for the border reaching outside the photo.
const PREVIEW_BOX = PREVIEW_SIZE + Math.round(PREVIEW_SIZE * BORDER_PAD_RATIO) * 2;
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
  lastCycle: number
): BorderDetails {
  if (choice === 'none') {
    return { title: 'None', description: 'Just your photo', locked: false, progress: null };
  }
  if (choice === 'winner') {
    return {
      title: BORDER_NAMES.winner,
      description: winnerNow
        ? `Yours all of Cycle ${lastCycle + 1}`
        : 'Finish a cycle with the most points among your friends',
      locked: !winnerNow,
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
  // Whether you wear the Winner border this cycle.
  winnerNow: boolean;
  // The border you chose (worn whenever Winner isn't), or null for none.
  chosen: AchievementBorderId | null;
  progress: Record<AchievementBorderId, Achievement>;
  // Development only: every border shows as unlocked.
  unlockAll: boolean;
  // The row shown on the large photo.
  focused: BorderChoice;
  onPress: (choice: BorderChoice) => void;
};

export function BordersList({
  name,
  url,
  lastCycle,
  winnerNow,
  chosen,
  progress,
  unlockAll,
  focused,
  onPress,
}: BordersListProps) {
  const styles = useThemedStyles(makeStyles);
  const fresh = useNewUnlocks(ACHIEVEMENT_BORDERS.filter((id) => progress[id].unlocked));
  const wearing: BorderChoice = winnerNow ? 'winner' : (chosen ?? 'none');
  const rows: BorderChoice[] = ['winner', ...ACHIEVEMENT_BORDERS, 'none'];

  return (
    <View style={styles.list}>
      {winnerNow && chosen && (
        <Text style={styles.note}>
          {BORDER_NAMES[chosen]} comes back when Cycle {lastCycle + 1} ends.
        </Text>
      )}
      {rows.map((choice, index) => (
        <Row
          key={choice}
          name={name}
          url={url}
          choice={choice}
          lastCycle={lastCycle}
          details={borderDetails(choice, progress, unlockAll, winnerNow, lastCycle)}
          wearing={wearing === choice}
          // Chosen, but waiting for the Winner border to end.
          next={winnerNow && chosen !== null && choice === chosen}
          focused={focused === choice}
          fresh={choice !== 'winner' && choice !== 'none' && fresh.has(choice)}
          last={index === rows.length - 1}
          onPress={() => onPress(choice)}
        />
      ))}
    </View>
  );
}

const fade = (duration: number) => FadeIn.duration(duration).easing(motionEasing).reduceMotion(motionReduceMotion);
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
  last,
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
  last: boolean;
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
      {focused && <Animated.View entering={fade(180)} exiting={fadeOut(180)} style={styles.focus} />}

      <View style={[styles.preview, locked && styles.locked]}>
        <Avatar
          name={name}
          size={PREVIEW_SIZE}
          url={url}
          border={choice === 'none' ? null : { id: choice, lastCycle }}
          borderStill
        />
      </View>

      <View style={[styles.text, !last && styles.divider]}>
        <View style={styles.titleRow}>
          <Text style={[styles.title, locked && styles.titleLocked]} numberOfLines={1}>
            {title}
          </Text>
          {fresh && <Text style={styles.fresh}>New</Text>}
        </View>
        <Text style={styles.description}>{description}</Text>
        {progress && <ProgressBar current={progress.current} goal={progress.goal} />}
      </View>

      <View style={[styles.state, !last && styles.divider]}>
        {wearing ? (
          // Moves to the row you pick with a short fade and scale.
          <Animated.View
            key="wearing"
            entering={ZoomIn.duration(220).easing(motionEasing).reduceMotion(motionReduceMotion)}
            exiting={fadeOut(120)}
            style={styles.wearing}
          >
            <Ionicons name="checkmark" size={16} color={colors.textPrimary} />
            <Text style={styles.wearingText}>Wearing</Text>
          </Animated.View>
        ) : next ? (
          <Animated.View key="next" entering={fade(180)}>
            <Text style={styles.nextText}>Next</Text>
          </Animated.View>
        ) : locked ? (
          <Ionicons name="lock-closed" size={14} color={colors.textMuted} />
        ) : null}
      </View>
    </PressableOpacity>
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

// A thin bar of how far along a locked border is. Exported for the large
// photo's caption.
export function ProgressBar({ current, goal }: { current: number; goal: number }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.progressRow}>
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${(current / goal) * 100}%` }]} />
      </View>
      <Text style={styles.count}>
        {current} / {goal}
      </Text>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    list: {
      marginHorizontal: -spacing.sm,
    },
    note: {
      ...fonts.primary,
      fontSize: 14,
      color: colors.textMuted,
      paddingHorizontal: spacing.sm,
      marginBottom: spacing.sm,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'stretch',
      paddingLeft: spacing.sm,
    },
    focus: {
      ...StyleSheet.absoluteFillObject,
      borderRadius: 14,
      borderCurve: 'continuous',
      backgroundColor: colors.textPrimary + '12',
    },
    preview: {
      width: PREVIEW_BOX,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: spacing.xs,
    },
    locked: {
      opacity: 0.4,
    },
    text: {
      flex: 1,
      justifyContent: 'center',
      paddingVertical: spacing.md,
      gap: 2,
    },
    divider: {
      borderBottomWidth: StyleSheet.hairlineWidth,
      borderBottomColor: colors.textPrimary + '14',
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    title: {
      ...fonts.primaryMedium,
      fontSize: 16,
      color: colors.textPrimary,
    },
    titleLocked: {
      color: colors.textMuted,
    },
    fresh: {
      ...fonts.primaryMedium,
      fontSize: 11,
      color: colors.background,
      backgroundColor: colors.textPrimary,
      paddingHorizontal: 6,
      paddingVertical: 1,
      borderRadius: 8,
      overflow: 'hidden',
    },
    description: {
      ...fonts.primary,
      fontSize: 13,
      lineHeight: 18,
      color: colors.textMuted,
    },
    progressRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      marginTop: spacing.xs,
    },
    track: {
      flex: 1,
      maxWidth: 160,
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
    state: {
      width: 92,
      alignItems: 'flex-end',
      justifyContent: 'center',
      paddingRight: spacing.sm,
    },
    wearing: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
    },
    wearingText: {
      ...fonts.primaryMedium,
      fontSize: 13,
      color: colors.textPrimary,
    },
    nextText: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
    },
  });
