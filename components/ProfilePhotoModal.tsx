import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { motionEasing, motionReduceMotion } from '../constants/motion';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useOverlay } from '../context/OverlayContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { useModalContent } from '../hooks/useModalContent';
import type { Achievement } from '../lib/achievements';
import type { WornBorder } from '../lib/borderData';
import { getBorderPreview, setBorderPreview } from '../lib/borderPreview';
import { ACHIEVEMENT_BORDERS, type AchievementBorderId, type ChosenBorderId } from '../lib/borders';
import { getDailyTarget } from '../lib/dailyColor';
import { AmbientBackground } from './AmbientBackground';
import { Avatar } from './Avatar';
import { AvatarBorder, BORDER_PAD_RATIO } from './AvatarBorder';
import { borderDetails, BordersList, type BorderChoice } from './BordersList';
import { GlassSurface } from './GlassSurface';
import { PressableOpacity } from './PressableOpacity';

const MARGIN = 22;
const ROUND_BUTTON = 40;
const ACTION_HEIGHT = 56;
// Your photo, large enough for the Winner border's inscription.
const PHOTO_SIZE = 160;
// How long the large photo's border takes to change.
const CROSSFADE_MS = 250;

type ProfilePhotoModalProps = {
  visible: boolean;
  name: string;
  url?: string;
  // The border you wear now, drawn around the large photo.
  border: WornBorder | null;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onTakePhoto: () => void;
  onChooseFromLibrary: () => void;
  onRemove: () => void;
  borders: {
    // The cycle just finished (the Winner and Spectrum borders use it).
    lastCycle: number;
    // Whether you wear the Winner border this cycle.
    // Whether you won the Winner border for this cycle (it can be picked).
    winnerNow: boolean;
    // Whether you wear it now (a winner may pick another border instead).
    wearingWinner: boolean;
    // The border you chose, as saved on your profile, or null for none.
    chosen: ChosenBorderId | null;
    progress: Record<AchievementBorderId, Achievement>;
    // Development only: every border shows as unlocked (not Creator).
    unlockAll: boolean;
    // Your number if you are one of Gamut's creators (CREATOR · 001), else
    // null: the Creator border is locked.
    creatorSerial: number | null;
    // Saves a new choice; throws if it couldn't.
    onChoose: (border: ChosenBorderId | 'winner' | null) => Promise<void>;
  };
};

// Your profile: your photo large, wearing your border, with Take photo,
// Library and Remove photo, and below them every border. Opened from the
// photo on Settings. It is Apple's own page sheet: it slides up over
// Settings, and a swipe down closes it.
//
// The large photo is the borders' preview: tap a row and its border
// crossfades onto the photo, with its name and what it takes below. An
// unlocked border is worn at the same moment (saved in the background, and
// put back if the save fails); a locked one is only tried on.
export function ProfilePhotoModal(props: ProfilePhotoModalProps) {
  // Drawn from opening until it has slid away, so it never slides down
  // empty.
  const { shown, onDismiss } = useModalContent(props.visible);
  return (
    <Modal
      visible={props.visible}
      animationType="slide"
      presentationStyle="pageSheet"
      allowSwipeDismissal
      onRequestClose={props.onClose}
      onDismiss={onDismiss}
    >
      {shown && <ProfilePage {...props} />}
    </Modal>
  );
}

// The large photo's border, fading in, or fading out under the next one.
function BorderLayer({ border, leaving }: { border: WornBorder; leaving: boolean }) {
  const opacity = useSharedValue(0);
  useEffect(() => {
    opacity.value = withTiming(leaving ? 0 : 1, {
      duration: CROSSFADE_MS,
      easing: motionEasing,
      reduceMotion: motionReduceMotion,
    });
  }, [leaving, opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, style]} pointerEvents="none">
      {/* The Creator border calibrates as it appears here. */}
      <AvatarBorder
        border={border.id}
        size={PHOTO_SIZE}
        lastCycle={border.lastCycle}
        serial={border.serial}
        calibrate={border.id === 'creator'}
      />
    </Animated.View>
  );
}

function ProfilePage({
  visible,
  name,
  url,
  border,
  saving,
  error,
  onClose,
  onTakePhoto,
  onChooseFromLibrary,
  onRemove,
  borders,
}: ProfilePhotoModalProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  // The sheet starts below the status bar, so only the bottom (the home
  // indicator) needs room kept clear.
  const insets = useSafeAreaInsets();
  const { setOverlayOpen } = useOverlay();
  const [todayHex] = useState(() => getDailyTarget().hex);
  const photoRoom = Math.round(PHOTO_SIZE * BORDER_PAD_RATIO);
  const { lastCycle, winnerNow, progress, unlockAll, creatorSerial, onChoose } = borders;
  const creator = creatorSerial !== null;

  // The row shown on the large photo: the border you wear, to start with.
  const [focused, setFocused] = useState<BorderChoice>(() => border?.id ?? 'none');
  // A choice just tapped, shown as worn before the save comes back.
  const [optimistic, setOptimistic] = useState<{ value: ChosenBorderId | 'winner' | null } | null>(null);
  // What you wear: Winner, a border you chose, or none (null).
  const wearing = optimistic ? optimistic.value : borders.wearingWinner ? 'winner' : borders.chosen;
  const wearingWinner = wearing === 'winner';
  // The border you chose, worn whenever Winner isn't.
  const chosen = wearing === 'winner' ? borders.chosen : wearing;
  const [borderError, setBorderError] = useState<string | null>(null);
  // Saves run one after another, so quick taps land in the order made.
  const saveQueue = useRef<Promise<void>>(Promise.resolve());

  useEffect(() => {
    if (!visible) return;
    setOverlayOpen(true);
    Haptics.selectionAsync().catch(() => {});
    return () => setOverlayOpen(false);
  }, [visible, setOverlayOpen]);

  function pressBorder(choice: BorderChoice) {
    Haptics.selectionAsync().catch(() => {});
    setFocused(choice);
    if (borderDetails(choice, progress, unlockAll, winnerNow, lastCycle, creator).locked) return;
    // Gamut Dev only: a test border set with "Wear border" (Settings) would
    // keep covering the one you just picked, so picking one turns it off.
    // (Always off in players' apps.)
    if (getBorderPreview().border) setBorderPreview({ border: null });
    const value = choice === 'none' ? null : choice;
    if (value === wearing) return;
    setOptimistic({ value });
    setBorderError(null);
    saveQueue.current = saveQueue.current
      .then(() => onChoose(value))
      .catch((saveError) => {
        console.warn('[borders] save failed', saveError);
        setOptimistic(null);
        setBorderError("Couldn't save your border. Try again.");
      });
  }

  // The border on the large photo: the one you wear (which in Gamut Dev
  // may be the preview border), or the row you tapped.
  const shownBorder: WornBorder | null =
    focused === 'none'
      ? null
      : focused === border?.id
        ? border
        : { id: focused, lastCycle, ...(focused === 'creator' && creatorSerial ? { serial: creatorSerial } : {}) };
  // At most two borders on the photo: the one shown, and the one before
  // it fading out. Tapping quickly through the list drops older ones at
  // once instead of stacking several heavy borders.
  const shownKey = shownBorder?.id ?? 'none';
  const [layers, setLayers] = useState(() => [{ n: 0, key: shownKey, border: shownBorder }]);
  if (layers[layers.length - 1].key !== shownKey) {
    const last = layers[layers.length - 1];
    setLayers([last, { n: last.n + 1, key: shownKey, border: shownBorder }]);
  }
  // Once the old border has faded out, it goes (its light would otherwise
  // keep circling unseen).
  useEffect(() => {
    if (layers.length < 2) return;
    const timer = setTimeout(() => setLayers((current) => current.slice(-1)), CROSSFADE_MS + 50);
    return () => clearTimeout(timer);
  }, [layers]);
  const unlockedCount = ACHIEVEMENT_BORDERS.filter((id) => unlockAll || progress[id].unlocked).length;

  return (
    <View style={styles.screen}>
      {/* The day's color as soft light behind the sheet, as on every screen. */}
      <AmbientBackground hex={todayHex} />

      <View style={styles.header}>
        <Text style={styles.headerTitle} numberOfLines={1}>
          {name || 'Profile'}
        </Text>
        <PressableOpacity onPress={onClose} hitSlop={6} accessibilityLabel="Close">
          <GlassSurface radius={ROUND_BUTTON / 2} style={styles.roundButton}>
            <Ionicons name="close" size={20} color={colors.textPrimary} />
          </GlassSurface>
        </PressableOpacity>
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: insets.bottom + spacing.xl }]}
        showsVerticalScrollIndicator={false}
      >
        <View style={[styles.photoBlock, { paddingVertical: photoRoom }]}>
          <View style={styles.photo}>
            {/* Each border fades out as the next fades in over it. */}
            {layers.map((layer, index) =>
              layer.border ? (
                <BorderLayer key={layer.n} border={layer.border} leaving={index < layers.length - 1} />
              ) : null
            )}
            <Avatar name={name || 'Player'} size={PHOTO_SIZE} url={url} />
            {saving && (
              <View style={[styles.savingCover, { borderRadius: PHOTO_SIZE / 2 }]}>
                <ActivityIndicator color="#FFFFFF" />
              </View>
            )}
          </View>
        </View>

        <View style={styles.actionRow}>
          <PressableOpacity
            style={styles.actionFlex}
            onPress={onTakePhoto}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel="Take photo"
          >
            <GlassSurface radius={ACTION_HEIGHT / 2} tint={todayHex} style={styles.action}>
              <Ionicons name="camera-outline" size={20} color={colors.textPrimary} />
              <Text style={styles.actionLabel}>Take photo</Text>
            </GlassSurface>
          </PressableOpacity>
          <PressableOpacity
            style={styles.actionFlex}
            onPress={onChooseFromLibrary}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel="Choose from library"
          >
            <GlassSurface radius={ACTION_HEIGHT / 2} style={styles.action}>
              <Ionicons name="images-outline" size={20} color={colors.textPrimary} />
              <Text style={styles.actionLabel}>Library</Text>
            </GlassSurface>
          </PressableOpacity>
        </View>
        <View style={styles.photoFooter}>
          <Text style={styles.hint}>
            {saving ? 'Saving your photo…' : 'Only you and your friends can see your photo.'}
          </Text>
          {error && <Text style={styles.error}>{error}</Text>}
          {url ? (
            <PressableOpacity onPress={onRemove} disabled={saving} hitSlop={8}>
              <Text style={styles.removeLabel}>Remove photo</Text>
            </PressableOpacity>
          ) : null}
        </View>

        <View style={styles.sectionHeader}>
          <Text style={styles.sectionLabel}>Borders</Text>
          <Text style={styles.sectionCount}>
            {unlockedCount} of {ACHIEVEMENT_BORDERS.length} unlocked
          </Text>
        </View>
        {borderError && <Text style={styles.error}>{borderError}</Text>}
        <BordersList
          name={name || 'Player'}
          url={url}
          lastCycle={lastCycle}
          winnerNow={winnerNow}
          wearingWinner={wearingWinner}
          chosen={chosen}
          progress={progress}
          unlockAll={unlockAll}
          creator={creator}
          focused={focused}
          onPress={pressBorder}
        />
      </ScrollView>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: MARGIN,
      paddingTop: spacing.lg,
      paddingBottom: spacing.sm,
    },
    headerTitle: {
      ...fonts.primaryMedium,
      fontSize: 17,
      color: colors.textPrimary,
    },
    roundButton: {
      width: ROUND_BUTTON,
      height: ROUND_BUTTON,
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: {
      paddingHorizontal: MARGIN,
      gap: spacing.lg,
    },
    photoBlock: {
      alignItems: 'center',
      gap: spacing.sm,
    },
    savingCover: {
      ...StyleSheet.absoluteFillObject,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0,0,0,0.35)',
    },
    photo: {
      width: PHOTO_SIZE,
      height: PHOTO_SIZE,
    },
    photoFooter: {
      alignItems: 'center',
      gap: spacing.sm,
    },
    hint: {
      ...fonts.primary,
      fontSize: 14,
      color: colors.textMuted,
    },
    error: {
      ...fonts.primary,
      fontSize: 14,
      color: colors.signal,
      textAlign: 'center',
    },
    actionRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    actionFlex: {
      flex: 1,
    },
    action: {
      height: ACTION_HEIGHT,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    actionLabel: {
      ...fonts.primaryMedium,
      fontSize: 16,
      color: colors.textPrimary,
    },
    removeLabel: {
      ...fonts.primaryMedium,
      fontSize: 15,
      color: colors.signal,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'baseline',
      justifyContent: 'space-between',
      marginTop: spacing.lg,
      paddingHorizontal: spacing.xs,
    },
    // The same section label as Settings' own sections.
    sectionLabel: {
      ...fonts.primaryMedium,
      fontSize: 15,
      color: colors.textMuted,
    },
    sectionCount: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
    },
  });
