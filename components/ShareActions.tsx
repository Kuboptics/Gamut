import { Ionicons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';

import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useHistory } from '../context/HistoryContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { nameColor } from '../lib/colorName';
import { pointsForDay } from '../lib/cycle';
import { copyShareLink, shareMore, shareToInstagramStory } from '../lib/shareResult';
import { GlassSurface } from './GlassSurface';
import { PressableOpacity } from './PressableOpacity';
import { SHEET_WIDTH, ShareSheetImage, ShareSticker } from './ShareFrames';

type ShareActionsProps = {
  // The played day to share, "YYYY-MM-DD". Nothing shows until that day's
  // record is in the history.
  dateKey: string;
  style?: StyleProp<ViewStyle>;
};

// The three ways to share a played day, side by side: Instagram Story,
// More (the iPhone share sheet) and Link (copies the day's share page
// link, to paste into a Link sticker). Used on the result screen and on
// a past day's screen.
//
// Drawn glass, not Apple's live glass: on both screens these buttons sit
// inside views that fade in, and a fade above Apple's glass switches it
// off for good.
//
// The share card's two pictures (components/ShareFrames.tsx) are drawn out
// of sight, just off the left edge of the screen, so they can be turned
// into images the moment a button is tapped. They are never seen in the app.

// How long "Link copied" stays under the buttons, in milliseconds.
const COPIED_NOTE_MS = 4000;
export function ShareActions({ dateKey, style }: ShareActionsProps) {
  const { history } = useHistory();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const stickerRef = useRef<View>(null);
  const sheetRef = useRef<View>(null);
  const [busy, setBusy] = useState(false);
  const [copiedNote, setCopiedNote] = useState(false);
  // Set once Instagram opened with the Story: the link is copied when the
  // player comes back to Gamut. It can't be copied before, because
  // handing the sticker to Instagram replaces whatever is on the clipboard.
  const copyWhenBack = useRef(false);
  const noteTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const record = history[dateKey];
  const average =
    !record || record.scores.length === 0
      ? 0
      : Math.round(record.scores.reduce((sum, score) => sum + score, 0) / record.scores.length);

  // Copies the link and shows "Link copied" under the buttons for a moment.
  async function copyLink(hex: string, score: number) {
    try {
      await copyShareLink(hex, score);
    } catch {
      return; // Nothing copied, so nothing to announce.
    }
    setCopiedNote(true);
    if (noteTimer.current) clearTimeout(noteTimer.current);
    noteTimer.current = setTimeout(() => setCopiedNote(false), COPIED_NOTE_MS);
  }

  // Back from Instagram after a Story share: copy the link once.
  const hex = record?.hex;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !copyWhenBack.current || !hex) return;
      copyWhenBack.current = false;
      copyLink(hex, average);
    });
    return () => {
      subscription.remove();
      if (noteTimer.current) clearTimeout(noteTimer.current);
    };
  }, [hex, average]);

  if (!record) return null;

  // What the share card shows, for both of its pictures.
  const cardProps = {
    hex: record.hex,
    colorName: nameColor(record.hue, record.saturation, record.lightness),
    dateKey,
    scores: record.scores,
    photoUris: record.photoUris,
    average,
    passed: record.outcome === 'passed',
    points: pointsForDay(average),
  };

  async function run(view: View | null, action: (view: View) => Promise<void>) {
    if (busy || !view) return;
    setBusy(true);
    try {
      await action(view);
    } catch {
      // Closing Instagram or the share sheet without sharing lands here;
      // nothing to tell the player.
    } finally {
      setBusy(false);
    }
  }

  return (
    <View style={style}>
      <View style={styles.row}>
        <PressableOpacity
          style={styles.cell}
          onPress={() =>
            run(stickerRef.current, async (sticker) => {
              const opened = await shareToInstagramStory(sticker, record.hex, average);
              if (opened) copyWhenBack.current = true;
            })
          }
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
          onPress={() => run(sheetRef.current, shareMore)}
          accessibilityRole="button"
          accessibilityLabel="More ways to share"
        >
          <GlassSurface radius={999} style={styles.button}>
            <Ionicons name="share-outline" size={18} color={colors.textPrimary} />
            <Text style={[styles.label, busy && styles.busy]}>More</Text>
          </GlassSurface>
        </PressableOpacity>
        <PressableOpacity
          style={styles.cell}
          onPress={() => copyLink(record.hex, average)}
          accessibilityRole="button"
          accessibilityLabel="Copy link to this day"
        >
          <GlassSurface radius={999} style={styles.button}>
            <Ionicons name="link-outline" size={18} color={colors.textPrimary} />
            <Text style={styles.label}>Link</Text>
          </GlassSurface>
        </PressableOpacity>
      </View>
      {copiedNote && <Text style={styles.note}>Link copied · paste it in a Link sticker</Text>}

      <View
        style={styles.offscreen}
        pointerEvents="none"
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <ShareSticker ref={stickerRef} {...cardProps} />
        <ShareSheetImage ref={sheetRef} {...cardProps} />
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
    note: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
      textAlign: 'center',
      marginTop: spacing.lg,
    },
    // Out of sight to the left, at full size, ready to be captured.
    offscreen: {
      position: 'absolute',
      top: 0,
      left: -(SHEET_WIDTH + 40),
    },
  });
}
