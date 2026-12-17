import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useEffect, useState, type ComponentProps } from 'react';
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useOverlay } from '../context/OverlayContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { useModalContent } from '../hooks/useModalContent';
import type { WornBorder } from '../lib/borderData';
import { getDailyTarget } from '../lib/dailyColor';
import { AmbientBackground } from './AmbientBackground';
import { Avatar } from './Avatar';
import { BORDER_PAD_RATIO } from './AvatarBorder';
import { BordersGrid } from './BordersGrid';
import { GlassSurface } from './GlassSurface';
import { PressableOpacity } from './PressableOpacity';

const MARGIN = 22;
const ROUND_BUTTON = 40;
const ACTION_HEIGHT = 56;
// Your photo, large enough for the Winner border's inscription.
const PHOTO_SIZE = 160;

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
  // Everything the borders grid needs but your name and photo.
  borders: Omit<ComponentProps<typeof BordersGrid>, 'name' | 'url'>;
  // A border that couldn't be saved.
  borderError: string | null;
};

// Your profile: your photo large, wearing your border, with Take photo,
// Library and Remove photo, and below them every border to choose from.
// Opened from the photo on Settings. It is Apple's own page sheet: it
// slides up over Settings, and a swipe down closes it.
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
  borderError,
}: ProfilePhotoModalProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  // The sheet starts below the status bar, so only the bottom (the home
  // indicator) needs room kept clear.
  const insets = useSafeAreaInsets();
  const { setOverlayOpen } = useOverlay();
  const [todayHex] = useState(() => getDailyTarget().hex);
  const photoRoom = Math.round(PHOTO_SIZE * BORDER_PAD_RATIO);

  useEffect(() => {
    if (!visible) return;
    setOverlayOpen(true);
    Haptics.selectionAsync().catch(() => {});
    return () => setOverlayOpen(false);
  }, [visible, setOverlayOpen]);

  return (
    <View style={styles.screen}>
      {/* The day's color as soft light behind the sheet, as on every screen. */}
      <AmbientBackground hex={todayHex} />

      <View style={styles.header}>
        <Text style={styles.headerTitle}>Profile</Text>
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
        <View style={[styles.photoBlock, { paddingTop: photoRoom }]}>
          <View>
            <Avatar name={name || 'Player'} size={PHOTO_SIZE} url={url} border={border} />
            {saving && (
              <View style={[styles.savingCover, { borderRadius: PHOTO_SIZE / 2 }]}>
                <ActivityIndicator color="#FFFFFF" />
              </View>
            )}
          </View>
          <Text style={[styles.name, { marginTop: photoRoom }]} numberOfLines={1}>
            {name}
          </Text>
          <Text style={styles.hint}>{saving ? 'Saving your photo…' : 'Only you and your friends can see it.'}</Text>
          {error && <Text style={styles.error}>{error}</Text>}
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
        {url ? (
          <PressableOpacity style={styles.removeButton} onPress={onRemove} disabled={saving} hitSlop={8}>
            <Text style={styles.removeLabel}>Remove photo</Text>
          </PressableOpacity>
        ) : null}

        <View style={styles.divider} />
        <Text style={styles.sectionTitle}>Borders</Text>
        {borderError && <Text style={styles.error}>{borderError}</Text>}
        <BordersGrid name={name || 'Player'} url={url} {...borders} />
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
    name: {
      ...fonts.primary,
      fontSize: 24,
      lineHeight: 30,
      color: colors.textPrimary,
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
    removeButton: {
      alignSelf: 'center',
    },
    removeLabel: {
      ...fonts.primaryMedium,
      fontSize: 15,
      color: colors.signal,
    },
    divider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.textPrimary + '1F',
      marginTop: spacing.sm,
    },
    sectionTitle: {
      ...fonts.primaryMedium,
      fontSize: 17,
      color: colors.textPrimary,
    },
  });
