import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { AppState, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useHistory } from '../context/HistoryContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { nameColor } from '../lib/colorName';
import { pointsForDay } from '../lib/cycle';
import { shouldCopyOnReturn } from '../lib/shareAutoCopy';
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

// How long the Link button shows "Copied" after a copy, in milliseconds,
// and how long its fades take: a quick fade in, a slow fade back to "Link".
const COPIED_MS = 10000;
const FADE_IN_MS = 250;
const FADE_OUT_MS = 900;
export function ShareActions({ dateKey, style }: ShareActionsProps) {
  const { history } = useHistory();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const stickerRef = useRef<View>(null);
  const sheetRef = useRef<View>(null);
  const [busy, setBusy] = useState(false);
  // True for a moment after the link is copied: the Link button turns
  // green with a check mark, the same green as a passed round.
  const [copied, setCopied] = useState(false);
  // Set once Instagram opened with the Story: the link is copied when the
  // player comes back to Gamut. It can't be copied before, because
  // handing the sticker to Instagram replaces whatever is on the clipboard.
  // Holds when that happened (Date.now()), or null when there is nothing
  // to copy; lib/shareAutoCopy.ts decides whether a return still counts.
  const storySharedAt = useRef<number | null>(null);
  const copiedTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // 0 shows "Link", 1 shows the green "Copied"; in between, the two
  // buttons cross-fade. Reanimated skips the fade when the iPhone's
  // Reduce Motion setting is on.
  const copiedFade = useSharedValue(0);
  useEffect(() => {
    copiedFade.value = withTiming(copied ? 1 : 0, { duration: copied ? FADE_IN_MS : FADE_OUT_MS });
  }, [copied, copiedFade]);
  const linkStyle = useAnimatedStyle(() => ({ opacity: 1 - copiedFade.value }));
  const copiedStyle = useAnimatedStyle(() => ({ opacity: copiedFade.value }));

  const record = history[dateKey];
  const average =
    !record || record.scores.length === 0
      ? 0
      : Math.round(record.scores.reduce((sum, score) => sum + score, 0) / record.scores.length);

  // Copies the link, then the Link button shows "Copied" for a moment,
  // with a light tap from the phone.
  async function copyLink(hex: string, score: number) {
    try {
      await copyShareLink(hex, score);
    } catch {
      return; // Nothing copied, so nothing to show.
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setCopied(true);
    if (copiedTimer.current) clearTimeout(copiedTimer.current);
    copiedTimer.current = setTimeout(() => setCopied(false), COPIED_MS);
  }

  // Leaving the screen: stop the timer that turns "Copied" back into "Link".
  useEffect(() => {
    return () => {
      if (copiedTimer.current) clearTimeout(copiedTimer.current);
    };
  }, []);

  // Back from Instagram after a Story share: copy the link once.
  const hex = record?.hex;
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state !== 'active' || !hex) return;
      const copyNow = shouldCopyOnReturn(storySharedAt.current, Date.now());
      storySharedAt.current = null; // Only the first return counts.
      if (copyNow) copyLink(hex, average);
    });
    return () => subscription.remove();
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
              if (opened) storySharedAt.current = Date.now();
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
          accessibilityLabel={copied ? 'Link copied' : 'Copy link to this day'}
        >
          {/* Two buttons on top of each other, "Link" and the green "Copied",
              cross-fading into one another. */}
          <Animated.View style={linkStyle}>
            <GlassSurface radius={999} style={styles.button}>
              <Ionicons name="link-outline" size={18} color={colors.textPrimary} />
              <Text style={styles.label}>Link</Text>
            </GlassSurface>
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, copiedStyle]} pointerEvents="none">
            <GlassSurface radius={999} tint={colors.positive} style={styles.button}>
              <Ionicons name="checkmark" size={18} color={colors.textPrimary} />
              <Text style={styles.label}>Copied</Text>
            </GlassSurface>
          </Animated.View>
        </PressableOpacity>
      </View>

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
    // Out of sight to the left, at full size, ready to be captured.
    offscreen: {
      position: 'absolute',
      top: 0,
      left: -(SHEET_WIDTH + 40),
    },
  });
}
