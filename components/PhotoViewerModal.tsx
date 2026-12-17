import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import {
  Alert,
  FlatList,
  Image,
  Modal,
  PanResponder,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
  type GestureResponderEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type PanResponderGestureState,
} from 'react-native';
import Animated, { runOnJS, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { motionDuration, motionEasing } from '../constants/motion';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useAuth } from '../context/AuthContext';
import type { WornBorder } from '../lib/borderData';
import { useOverlay } from '../context/OverlayContext';
import { PASS_THRESHOLD, PHOTOS_PER_ROUND } from '../context/RoundContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { getDailyTarget } from '../lib/dailyColor';
import type { LeaderboardEntry } from '../lib/leaderboard';
import { todayKey } from '../lib/streak';
import { supabase } from '../lib/supabase';
import { AmbientBackground } from './AmbientBackground';
import { Avatar } from './Avatar';
import { GlassSurface } from './GlassSurface';
import { PressableOpacity } from './PressableOpacity';

type PhotoViewerModalProps = {
  entry: LeaderboardEntry | null;
  initialIndex: number;
  onClose: () => void;
  // Profile photo links by user id, for the header avatar.
  avatarUrls?: Record<string, string>;
  // Players' borders, by player (lib/borderData.ts).
  playerBorders?: Record<string, WornBorder>;
};

// The page margin from the Afterlight design.
const MARGIN = 22;
// Fixed heights for the header and footer. Known before the first frame,
// so the photo area is right from the start. (Measuring them made the
// photo appear in the wrong place and jump a moment later.)
const HEADER_HEIGHT = 56;
const FOOTER_HEIGHT = 64;
const PHOTO_GAP = spacing.lg;
const DISMISS_DISTANCE_THRESHOLD = 60;
const AVATAR_SIZE = 36;
const ROUND_BUTTON = 40;

// A mostly vertical, downward drag: the swipe that closes the viewer.
// Horizontal drags go to the photo pager instead.
function isVerticalDownDrag(gesture: PanResponderGestureState): boolean {
  return gesture.dy > 10 && gesture.dy > Math.abs(gesture.dx) * 2;
}

// The photos that actually have a URL, keeping each one's round slot.
function visiblePhotos(entry: LeaderboardEntry): { url: string; index: number }[] {
  return entry.thumbnailUrls
    .map((url, index) => ({ url, index }))
    .filter((photo): photo is { url: string; index: number } => !!photo.url);
}

// Where a round slot sits among the visible photos.
function positionForSlot(entry: LeaderboardEntry, slotIndex: number): number {
  return Math.max(
    0,
    visiblePhotos(entry).findIndex((photo) => photo.index === slotIndex)
  );
}

// The largest box with the image's shape that fits the available area,
// so the rounded corners land on the picture itself.
function containSize(
  image: { width: number; height: number } | null,
  available: { width: number; height: number }
): { width: number; height: number } {
  if (!image || available.width <= 0 || available.height <= 0) return available;
  const imageRatio = image.width / image.height;
  const availableRatio = available.width / available.height;
  if (imageRatio > availableRatio) return { width: available.width, height: available.width / imageRatio };
  return { width: available.height * imageRatio, height: available.height };
}

// The viewer's opening: the backdrop dissolves in, then the photo rises
// a short way into place, a beat behind it, so opening a photo feels like
// the rest of the app's calm entrances rather than a cut.
const VIEWER_FADE_MS = 320;
const PHOTO_RISE_MS = 420;
const PHOTO_RISE_DELAY_MS = 90;
const PHOTO_RISE_DISTANCE = 18;

// One photo, centered in its area. It stays invisible until its real
// shape is known, then rises and fades in at its final size, so it never
// shows at a wrong size and snaps.
function PhotoFrame({
  url,
  area,
}: {
  url: string;
  area: { top: number; left: number; width: number; height: number };
}) {
  const styles = useThemedStyles(makeStyles);
  const reducedMotion = useReducedMotion();
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);
  const opacity = useSharedValue(0);
  const rise = useSharedValue(PHOTO_RISE_DISTANCE);

  useEffect(() => {
    setImageSize(null);
    opacity.value = 0;
    rise.value = PHOTO_RISE_DISTANCE;
    let cancelled = false;
    Image.getSize(
      url,
      (imageWidth, imageHeight) => {
        if (cancelled) return;
        setImageSize({ width: imageWidth, height: imageHeight });
        if (reducedMotion) {
          opacity.value = 1;
          rise.value = 0;
          return;
        }
        const timing = { duration: PHOTO_RISE_MS, easing: motionEasing };
        opacity.value = withDelay(PHOTO_RISE_DELAY_MS, withTiming(1, timing));
        rise.value = withDelay(PHOTO_RISE_DELAY_MS, withTiming(0, timing));
      },
      () => {
        // Unknown size: show it in the full area rather than not at all.
        if (cancelled) return;
        opacity.value = 1;
        rise.value = 0;
      }
    );
    return () => {
      cancelled = true;
    };
  }, [url, opacity, rise, reducedMotion]);

  const fadeStyle = useAnimatedStyle(() => ({ opacity: opacity.value, transform: [{ translateY: rise.value }] }));
  const pictureBox = containSize(imageSize, area);

  return (
    <View style={[styles.photoSlot, area]}>
      <Animated.View style={[styles.pictureBox, pictureBox, fadeStyle]}>
        <Image source={{ uri: url }} style={styles.photo} resizeMode="contain" />
      </Animated.View>
    </View>
  );
}

// A friend's photos of today, full screen, over the day's ambient light.
// Swipe sideways between their photos, swipe down or tap to close. The
// header shows who and their score today; the footer shows the frame,
// its score and the day's color. Friends' photos can be reported.
export function PhotoViewerModal({ entry, initialIndex, onClose, avatarUrls, playerBorders }: PhotoViewerModalProps) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const { setOverlayOpen } = useOverlay();
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);

  // Keeps showing the last entry while the viewer fades out, after the
  // parent has already cleared `entry`.
  const [renderedEntry, setRenderedEntry] = useState(entry);
  const [modalVisible, setModalVisible] = useState(false);
  const [pageIndex, setPageIndex] = useState(initialIndex);
  const opacity = useSharedValue(0);

  useEffect(() => {
    if (!entry) return;
    setRenderedEntry(entry);
    setPageIndex(positionForSlot(entry, initialIndex));
    setModalVisible(true);
    setOverlayOpen(true);
    opacity.value = reducedMotion ? 1 : withTiming(1, { duration: VIEWER_FADE_MS, easing: motionEasing });
    Haptics.selectionAsync().catch(() => {});
    // Opens on a new entry only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [entry]);

  useEffect(() => {
    return () => setOverlayOpen(false);
  }, [setOverlayOpen]);

  function finishClose() {
    setModalVisible(false);
    setOverlayOpen(false);
    onClose();
  }

  function requestClose() {
    if (reducedMotion) {
      finishClose();
      return;
    }
    opacity.value = withTiming(0, { duration: motionDuration.base, easing: motionEasing }, (finished) => {
      if (finished) runOnJS(finishClose)();
    });
  }

  const backdropStyle = useAnimatedStyle(() => ({ opacity: opacity.value }));

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: () => false,
      onMoveShouldSetPanResponder: (_event: GestureResponderEvent, gesture: PanResponderGestureState) =>
        isVerticalDownDrag(gesture),
      onPanResponderRelease: (_event: GestureResponderEvent, gesture: PanResponderGestureState) => {
        if (gesture.dy > DISMISS_DISTANCE_THRESHOLD) requestClose();
      },
    })
  ).current;

  function handleMomentumScrollEnd(event: NativeSyntheticEvent<NativeScrollEvent>) {
    const nextIndex = Math.round(event.nativeEvent.contentOffset.x / width);
    if (nextIndex !== pageIndex) {
      setPageIndex(nextIndex);
      Haptics.selectionAsync().catch(() => {});
    }
  }

  // Known from the first frame: fixed header and footer heights.
  const headerBottom = insets.top + spacing.sm + HEADER_HEIGHT;
  const footerTop = height - insets.bottom - spacing.lg - FOOTER_HEIGHT;
  const photoArea = {
    top: headerBottom + PHOTO_GAP,
    left: MARGIN,
    width: Math.max(0, width - MARGIN * 2),
    height: Math.max(0, footerTop - PHOTO_GAP - (headerBottom + PHOTO_GAP)),
  };

  if (!renderedEntry) return null;
  // A non-null copy for the functions below.
  const shown: LeaderboardEntry = renderedEntry;
  const photos = visiblePhotos(shown);
  const initialPosition = positionForSlot(shown, initialIndex);
  const canReport = !!user && shown.userId !== user.id;
  const dayHex = shown.hex ?? getDailyTarget().hex;
  const isYou = user?.id === shown.userId;
  const currentSlot = photos[pageIndex]?.index ?? photos[0]?.index ?? 0;
  const currentScore = shown.scores[currentSlot];

  async function submitReport(reason: string) {
    try {
      const { error } = await supabase.from('reports').insert({
        reporter_id: user?.id,
        reported_user_id: shown.userId,
        reported_display_name: shown.displayName,
        photo_slot: currentSlot,
        date_key: todayKey(),
        reason,
      });
      if (error) throw error;
      Alert.alert('Report sent', "Thanks. We'll review this.");
    } catch {
      Alert.alert('Report not sent', "Couldn't send that report. Try again.");
    }
  }

  function handleReportPress() {
    Alert.alert('Report this photo?', "Tell us what's wrong. Our team will review it.", [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Inappropriate', onPress: () => submitReport('inappropriate') },
      { text: 'Spam', onPress: () => submitReport('spam') },
      { text: 'Harassment', onPress: () => submitReport('harassment') },
    ]);
  }

  return (
    <Modal visible={modalVisible} transparent animationType="none" onRequestClose={requestClose} statusBarTranslucent>
      <Animated.View style={[styles.backdrop, backdropStyle]} {...panResponder.panHandlers}>
        <AmbientBackground hex={dayHex} />

        <FlatList
          key={shown.userId}
          data={photos}
          keyExtractor={(photo) => String(photo.index)}
          horizontal
          pagingEnabled
          showsHorizontalScrollIndicator={false}
          initialScrollIndex={initialPosition}
          getItemLayout={(_data, position) => ({ length: width, offset: width * position, index: position })}
          onMomentumScrollEnd={handleMomentumScrollEnd}
          renderItem={({ item }) => (
            <Pressable style={{ width, height }} onPress={requestClose} accessibilityLabel="Close photo">
              <PhotoFrame url={item.url} area={photoArea} />
            </Pressable>
          )}
        />

        {/* Who, and their score today. */}
        <View style={[styles.header, { top: insets.top + spacing.sm }]} pointerEvents="box-none">
          <View style={styles.identity}>
            <Avatar
              name={shown.displayName}
              size={AVATAR_SIZE}
              url={avatarUrls?.[shown.userId]}
              ringColor={isYou ? dayHex : undefined}
              border={playerBorders?.[shown.userId] ?? null}
              // Still over the photo, so nothing moves but the photos.
              borderStill
            />
            <View style={styles.identityText}>
              <Text style={styles.name} numberOfLines={1}>
                {isYou ? 'You' : shown.displayName}
              </Text>
              {shown.todayAverage !== null && (
                <Text style={styles.subtitle}>
                  Today · {shown.todayAverage}/100{' '}
                  <Text style={{ color: shown.passedToday ? colors.positive : colors.signal }}>
                    {shown.passedToday ? 'Pass' : 'Fail'}
                  </Text>
                </Text>
              )}
            </View>
          </View>
          <View style={styles.headerActions}>
            {canReport && (
              <PressableOpacity onPress={handleReportPress} hitSlop={6} accessibilityLabel="Report photo">
                <GlassSurface radius={ROUND_BUTTON / 2} style={styles.roundButton}>
                  <Ionicons name="flag-outline" size={18} color={colors.textPrimary} />
                </GlassSurface>
              </PressableOpacity>
            )}
            <PressableOpacity onPress={requestClose} hitSlop={6} accessibilityLabel="Close">
              <GlassSurface radius={ROUND_BUTTON / 2} style={styles.roundButton}>
                <Ionicons name="close" size={20} color={colors.textPrimary} />
              </GlassSurface>
            </PressableOpacity>
          </View>
        </View>

        {/* The frame shown, its score next to the day's color, and one
            dot per photo. */}
        <View style={[styles.footer, { bottom: insets.bottom + spacing.lg }]} pointerEvents="none">
          <View style={styles.footerRow}>
            <Text style={styles.frameLabel}>
              FRAME {String(currentSlot + 1).padStart(2, '0')} / {String(PHOTOS_PER_ROUND).padStart(2, '0')}
            </Text>
            <View style={styles.scoreGroup}>
              <View style={[styles.swatch, { backgroundColor: dayHex }]} />
              {currentScore !== undefined && (
                <Text style={styles.score}>
                  {currentScore}
                  <Text style={styles.scoreOutOf}>/100</Text>
                </Text>
              )}
              {currentScore !== undefined && (
                <View
                  style={[
                    styles.passDot,
                    { backgroundColor: currentScore >= PASS_THRESHOLD ? colors.positive : colors.signal },
                  ]}
                />
              )}
            </View>
          </View>
          {photos.length > 1 && (
            <View style={styles.dots}>
              {photos.map((photo, position) => (
                <View key={photo.index} style={[styles.dot, position === pageIndex && styles.dotActive]} />
              ))}
            </View>
          )}
        </View>
      </Animated.View>
    </Modal>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      backgroundColor: colors.background,
    },
    photoSlot: {
      position: 'absolute',
      alignItems: 'center',
      justifyContent: 'center',
    },
    pictureBox: {
      overflow: 'hidden',
      borderRadius: 20,
      borderCurve: 'continuous',
    },
    photo: {
      width: '100%',
      height: '100%',
    },
    header: {
      position: 'absolute',
      left: 0,
      right: 0,
      height: HEADER_HEIGHT,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: MARGIN,
      gap: spacing.md,
    },
    identity: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    identityText: {
      flex: 1,
      gap: 2,
    },
    name: {
      ...fonts.primaryMedium,
      fontSize: 16,
      color: colors.textPrimary,
    },
    subtitle: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
    },
    headerActions: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    roundButton: {
      width: ROUND_BUTTON,
      height: ROUND_BUTTON,
      alignItems: 'center',
      justifyContent: 'center',
    },
    footer: {
      position: 'absolute',
      left: MARGIN,
      right: MARGIN,
      height: FOOTER_HEIGHT,
      justifyContent: 'center',
      gap: spacing.md,
    },
    footerRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
    },
    frameLabel: {
      ...fonts.mono,
      fontSize: 13,
      letterSpacing: 1,
      color: colors.textMuted,
    },
    scoreGroup: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    swatch: {
      width: 22,
      height: 22,
      borderRadius: 6,
      borderCurve: 'continuous',
    },
    score: {
      ...fonts.light,
      fontSize: 22,
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    scoreOutOf: {
      fontSize: 14,
      color: colors.textMuted,
    },
    passDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
    },
    dots: {
      flexDirection: 'row',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    dot: {
      width: 6,
      height: 6,
      borderRadius: 3,
      backgroundColor: colors.textPrimary + '40',
    },
    dotActive: {
      backgroundColor: colors.textPrimary,
    },
  });
