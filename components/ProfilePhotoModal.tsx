import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect } from 'react';
import { ActivityIndicator, Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { motionEasing, motionReduceMotion } from '../constants/motion';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useOverlay } from '../context/OverlayContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { getDailyTarget } from '../lib/dailyColor';
import { AmbientBackground } from './AmbientBackground';
import { Avatar } from './Avatar';
import { GlassSurface } from './GlassSurface';
import { PressableOpacity } from './PressableOpacity';

const MARGIN = 22;
const ROUND_BUTTON = 40;
const ACTION_HEIGHT = 56;
// The photo at its largest: most of the screen width, capped for big
// phones so it stays a portrait, not a wall.
const MAX_PHOTO = 300;

type ProfilePhotoModalProps = {
  visible: boolean;
  name: string;
  url?: string;
  saving: boolean;
  error: string | null;
  onClose: () => void;
  onTakePhoto: () => void;
  onChooseFromLibrary: () => void;
  onRemove: () => void;
};

function enterRise(delay: number) {
  return FadeInDown.duration(380).delay(delay).easing(motionEasing).reduceMotion(motionReduceMotion);
}

// Your profile photo, full screen over the day's light: the photo large
// in the middle, with Take photo and Choose from library below it, and
// Remove photo when you have one. Opened from the photo on Settings.
export function ProfilePhotoModal({
  visible,
  name,
  url,
  saving,
  error,
  onClose,
  onTakePhoto,
  onChooseFromLibrary,
  onRemove,
}: ProfilePhotoModalProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { setOverlayOpen } = useOverlay();
  const photoSize = Math.min(MAX_PHOTO, width - MARGIN * 2 - spacing.xxl * 2);
  const todayHex = getDailyTarget().hex;

  useEffect(() => {
    if (!visible) return;
    setOverlayOpen(true);
    Haptics.selectionAsync().catch(() => {});
    return () => setOverlayOpen(false);
  }, [visible, setOverlayOpen]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <View style={styles.screen}>
        <AmbientBackground hex={todayHex} />

        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <Text style={styles.headerTitle}>Profile photo</Text>
          <PressableOpacity onPress={onClose} hitSlop={6} accessibilityLabel="Close">
            <GlassSurface radius={ROUND_BUTTON / 2} style={styles.roundButton}>
              <Ionicons name="close" size={20} color={colors.textPrimary} />
            </GlassSurface>
          </PressableOpacity>
        </View>

        <View style={styles.body}>
          <Animated.View entering={enterRise(60)} style={styles.photoBlock}>
            <View>
              <Avatar name={name || 'Player'} size={photoSize} url={url} />
              {saving && (
                <View style={[styles.savingCover, { borderRadius: photoSize / 2 }]}>
                  <ActivityIndicator color="#FFFFFF" />
                </View>
              )}
            </View>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            <Text style={styles.hint}>{saving ? 'Saving your photo…' : 'Only you and your friends can see it.'}</Text>
            {error && <Text style={styles.error}>{error}</Text>}
          </Animated.View>
        </View>

        <Animated.View
          entering={enterRise(140)}
          style={[styles.actions, { paddingBottom: insets.bottom + spacing.xl }]}
        >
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
          {url ? (
            <PressableOpacity style={styles.removeButton} onPress={onRemove} disabled={saving} hitSlop={8}>
              <Text style={styles.removeLabel}>Remove photo</Text>
            </PressableOpacity>
          ) : (
            <View style={styles.removeButton} />
          )}
        </Animated.View>
      </View>
    </Modal>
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
    body: {
      flex: 1,
      justifyContent: 'center',
      paddingHorizontal: MARGIN,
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
    name: {
      ...fonts.primary,
      fontSize: 24,
      lineHeight: 30,
      color: colors.textPrimary,
      marginTop: spacing.lg,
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
    actions: {
      paddingHorizontal: MARGIN,
      gap: spacing.lg,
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
    removeButton: {
      alignSelf: 'center',
      minHeight: 22,
    },
    removeLabel: {
      ...fonts.primaryMedium,
      fontSize: 15,
      color: colors.signal,
    },
  });
