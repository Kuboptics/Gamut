import { Ionicons } from '@expo/vector-icons';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';

import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import type { Achievement } from '../lib/achievements';
import { ACHIEVEMENT_BORDERS, BORDER_NAMES, type AchievementBorderId } from '../lib/borders';
import { Avatar } from './Avatar';
import { BORDER_PAD_RATIO } from './AvatarBorder';
import { PressableOpacity } from './PressableOpacity';

// Every border, on your own photo, in the profile photo sheet (Settings,
// tap your photo). See
// docs/superpowers/specs/2026-12-17-border-collection-design.md.
//
// Winner comes first: yours during the cycle after a win, otherwise locked.
// Then the five borders unlocked by playing, and None. Tap an unlocked one
// to wear it. Locked ones are dimmed, with what unlocks them and how far
// along you are. A border unlocked since you last looked says "New", once.

const PREVIEW_SIZE = 64;
// How far the borders reach outside the photo, plus a little air.
const BORDER_ROOM = Math.round(PREVIEW_SIZE * BORDER_PAD_RATIO) + spacing.xs;
// Which unlocked borders you have already seen here, on this phone.
const SEEN_KEY = 'gamut.bordersSeen';

type BordersGridProps = {
  name: string;
  url?: string;
  // The cycle just finished (the Winner and Spectrum previews use it).
  lastCycle: number;
  // Whether you wear the Winner border this cycle.
  winnerNow: boolean;
  // The border you chose (worn whenever Winner isn't), or null for none.
  chosen: AchievementBorderId | null;
  // What unlocks each border, and how far along you are.
  progress: Record<AchievementBorderId, Achievement>;
  // Development only: every border shows as unlocked.
  unlockAll: boolean;
  // Saving a choice is under way: taps wait.
  saving: boolean;
  onChoose: (border: AchievementBorderId | null) => void;
};

export function BordersGrid({
  name,
  url,
  lastCycle,
  winnerNow,
  chosen,
  progress,
  unlockAll,
  saving,
  onChoose,
}: BordersGridProps) {
  const styles = useThemedStyles(makeStyles);
  const fresh = useNewUnlocks(ACHIEVEMENT_BORDERS.filter((id) => progress[id].unlocked));

  return (
    <View>
      {winnerNow && chosen && (
        <Text style={styles.note}>
          {BORDER_NAMES[chosen]} comes back when Cycle {lastCycle + 1} ends.
        </Text>
      )}
      <View style={styles.grid}>
        <Tile
          name={name}
          url={url}
          border={{ id: 'winner', lastCycle }}
          title={BORDER_NAMES.winner}
          caption={winnerNow ? `Yours all of Cycle ${lastCycle + 1}` : 'Win a cycle'}
          locked={!winnerNow}
          selected={winnerNow}
          fresh={false}
        />
        {ACHIEVEMENT_BORDERS.map((id) => {
          const step = progress[id];
          const unlocked = unlockAll || step.unlocked;
          // Goals of one (a medal) need no count.
          const caption = unlocked ? null : step.goal > 1 ? `${step.rule} · ${step.current}/${step.goal}` : step.rule;
          return (
            <Tile
              key={id}
              name={name}
              url={url}
              border={{ id, lastCycle }}
              title={BORDER_NAMES[id]}
              caption={caption}
              locked={!unlocked}
              selected={chosen === id}
              fresh={fresh.has(id)}
              onPress={unlocked && !saving && chosen !== id ? () => onChoose(id) : undefined}
            />
          );
        })}
        <Tile
          name={name}
          url={url}
          border={null}
          title="None"
          caption={null}
          locked={false}
          selected={chosen === null}
          fresh={false}
          onPress={!saving && chosen !== null ? () => onChoose(null) : undefined}
        />
      </View>
    </View>
  );
}

function Tile({
  name,
  url,
  border,
  title,
  caption,
  locked,
  selected,
  fresh,
  onPress,
}: {
  name: string;
  url?: string;
  border: { id: 'winner' | AchievementBorderId; lastCycle: number } | null;
  title: string;
  // A line under the name: how to unlock it, or how long it is yours.
  caption: string | null;
  locked: boolean;
  selected: boolean;
  fresh: boolean;
  onPress?: () => void;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  return (
    <PressableOpacity
      onPress={onPress}
      disabled={!onPress}
      accessibilityRole="button"
      accessibilityState={{ selected, disabled: locked }}
      accessibilityLabel={[title, locked ? 'locked' : null, caption].filter(Boolean).join(', ')}
      style={styles.option}
    >
      {/* What you wear sits on a soft tile, the same highlight as your own
          row on the leaderboard. */}
      <View style={[styles.tile, selected && styles.tileSelected]}>
        <View style={locked && styles.locked}>
          <Avatar name={name} size={PREVIEW_SIZE} url={url} border={border} />
        </View>
        <View style={styles.titleRow}>
          {locked && <Ionicons name="lock-closed" size={11} color={colors.textMuted} />}
          <Text style={[styles.title, selected && styles.titleSelected]} numberOfLines={1}>
            {title}
          </Text>
        </View>
        {fresh && <Text style={styles.fresh}>New</Text>}
        {caption && (
          <Text style={styles.caption} numberOfLines={2}>
            {caption}
          </Text>
        )}
      </View>
    </PressableOpacity>
  );
}

// The borders unlocked since you last opened this grid on this phone. They
// stay "New" for as long as the grid is open, then are remembered as seen.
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
    note: {
      ...fonts.primary,
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
      marginBottom: spacing.sm,
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
    },
    option: {
      width: '33.33%',
      padding: spacing.xs,
    },
    // Each tile leaves room above the photo for the border's glow and
    // laurels, which reach outside the avatar.
    tile: {
      alignItems: 'center',
      paddingTop: BORDER_ROOM,
      paddingBottom: spacing.md,
      paddingHorizontal: spacing.xs,
      borderRadius: 16,
      borderCurve: 'continuous',
      minHeight: 168,
    },
    tileSelected: {
      backgroundColor: colors.textPrimary + '12',
    },
    locked: {
      opacity: 0.35,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 4,
      marginTop: BORDER_ROOM - spacing.xs + spacing.sm,
    },
    title: {
      ...fonts.primary,
      fontSize: 14,
      color: colors.textMuted,
    },
    titleSelected: {
      ...fonts.primaryMedium,
      color: colors.textPrimary,
    },
    fresh: {
      ...fonts.primaryMedium,
      fontSize: 12,
      color: colors.textPrimary,
      marginTop: 2,
    },
    caption: {
      ...fonts.primary,
      fontSize: 12,
      lineHeight: 16,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: 2,
    },
  });
