import { Image, Modal, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';

import { motionEasing, motionReduceMotion } from '../constants/motion';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useThemedStyles } from '../context/ThemeContext';
import { GlassSurface } from './GlassSurface';

const MARGIN = 32;
// Big enough to really see the photo, but a preview, not full screen.
const MAX_PHOTO = 320;

type AvatarPreviewModalProps = {
  visible: boolean;
  name: string;
  url?: string;
  onClose: () => void;
};

// A player's profile photo, larger, on a glass card over a dimmed screen.
// Opens with a gentle zoom from the photo; tap anywhere to close.
export function AvatarPreviewModal({ visible, name, url, onClose }: AvatarPreviewModalProps) {
  const styles = useThemedStyles(makeStyles);
  const { width } = useWindowDimensions();
  const photoSize = Math.min(MAX_PHOTO, width - MARGIN * 2 - spacing.lg * 2);

  return (
    <Modal visible={visible && !!url} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      <Pressable style={styles.backdrop} onPress={onClose} accessibilityRole="button" accessibilityLabel="Close photo">
        <Animated.View entering={ZoomIn.duration(320).easing(motionEasing).reduceMotion(motionReduceMotion)}>
          <GlassSurface radius={32} style={styles.card}>
            {url ? (
              <Image
                source={{ uri: url }}
                style={[styles.photo, { width: photoSize, height: photoSize }]}
                accessibilityLabel={`${name}'s profile photo`}
              />
            ) : (
              <View style={{ width: photoSize, height: photoSize }} />
            )}
            <Animated.View entering={FadeIn.duration(260).delay(120).reduceMotion(motionReduceMotion)}>
              <Text style={styles.name} numberOfLines={1}>
                {name}
              </Text>
            </Animated.View>
          </GlassSurface>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    backdrop: {
      flex: 1,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: 'rgba(0, 0, 0, 0.72)',
      paddingHorizontal: MARGIN,
    },
    card: {
      padding: spacing.lg,
      gap: spacing.lg,
      alignItems: 'center',
      backgroundColor: colors.background + 'CC',
    },
    photo: {
      borderRadius: 22,
      borderCurve: 'continuous',
    },
    name: {
      ...fonts.primary,
      fontSize: 20,
      color: colors.textPrimary,
      paddingBottom: spacing.xs,
    },
  });
