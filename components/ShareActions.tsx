import { Ionicons } from '@expo/vector-icons';
import { useRef, useState } from 'react';
import { StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useHistory } from '../context/HistoryContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { nameColor } from '../lib/colorName';
import { pointsForDay } from '../lib/cycle';
import { shareMore, shareToInstagramStory } from '../lib/shareResult';
import { GlassSurface } from './GlassSurface';
import { PressableOpacity } from './PressableOpacity';
import { SHARE_CARD_WIDTH, ShareCard } from './ShareCard';

type ShareActionsProps = {
  // The played day to share, "YYYY-MM-DD". Nothing shows until that day's
  // record is in the history.
  dateKey: string;
  style?: StyleProp<ViewStyle>;
};

// The two ways to share a played day, side by side: Instagram Story and
// More (the iPhone share sheet). Used on the result screen and on a past
// day's screen.
//
// Drawn glass, not Apple's live glass: on both screens these buttons sit
// inside views that fade in, and a fade above Apple's glass switches it
// off for good.
//
// The share card itself (components/ShareCard.tsx) is drawn out of sight,
// just off the left edge of the screen, so it can be turned into an image
// the moment a button is tapped. It is never seen in the app.
export function ShareActions({ dateKey, style }: ShareActionsProps) {
  const { history } = useHistory();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const cardRef = useRef<View>(null);
  const [busy, setBusy] = useState(false);

  const record = history[dateKey];
  if (!record) return null;

  const average =
    record.scores.length === 0
      ? 0
      : Math.round(record.scores.reduce((sum, score) => sum + score, 0) / record.scores.length);

  async function run(action: (card: View) => Promise<void>) {
    if (busy || !cardRef.current) return;
    setBusy(true);
    try {
      await action(cardRef.current);
    } catch {
      // Closing Instagram or the share sheet without sharing lands here;
      // nothing to tell the player.
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={[styles.row, style]}>
      <PressableOpacity
        style={styles.cell}
        onPress={() => run((card) => shareToInstagramStory(card, record.hex, average))}
        accessibilityRole="button"
        accessibilityLabel="Share to your Instagram Story"
      >
        <GlassSurface radius={999} tint={record.hex} style={styles.button}>
          <Ionicons name="logo-instagram" size={18} color={colors.textPrimary} />
          <Text style={[styles.label, busy && styles.busy]}>Story</Text>
        </GlassSurface>
      </PressableOpacity>
      <PressableOpacity
        style={styles.cell}
        onPress={() => run(shareMore)}
        accessibilityRole="button"
        accessibilityLabel="More ways to share"
      >
        <GlassSurface radius={999} style={styles.button}>
          <Ionicons name="share-outline" size={18} color={colors.textPrimary} />
          <Text style={[styles.label, busy && styles.busy]}>More</Text>
        </GlassSurface>
      </PressableOpacity>

      <View style={styles.offscreen} pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <ShareCard
          ref={cardRef}
          hex={record.hex}
          colorName={nameColor(record.hue, record.saturation, record.lightness)}
          dateKey={dateKey}
          scores={record.scores}
          photoUris={record.photoUris}
          average={average}
          passed={record.outcome === 'passed'}
          points={pointsForDay(average)}
        />
      </View>
    </View>
  );
}

function makeStyles(colors: ThemeColors) {
  return StyleSheet.create({
    row: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    cell: {
      flex: 1,
    },
    button: {
      height: 48,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    label: {
      ...fonts.primaryMedium,
      fontSize: 16,
      color: colors.textPrimary,
    },
    busy: {
      opacity: 0.5,
    },
    // Out of sight to the left, at full size, ready to be captured.
    offscreen: {
      position: 'absolute',
      top: 0,
      left: -SHARE_CARD_WIDTH * 3,
    },
  });
}
