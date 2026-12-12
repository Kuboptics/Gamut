import { Ionicons } from '@expo/vector-icons';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientBackground } from '../components/AmbientBackground';
import { BackButton } from '../components/BackButton';
import { GlassSurface, LIQUID_GLASS_AVAILABLE } from '../components/GlassSurface';
import { PressableOpacity } from '../components/PressableOpacity';
import { motionEasing, motionReduceMotion } from '../constants/motion';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { PHOTOS_PER_ROUND } from '../context/RoundContext';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { wcagContrastTextColor } from '../lib/color';
import { nameColor } from '../lib/colorName';
import { getDailyTarget } from '../lib/dailyColor';

// The page margin from the Afterlight design.
const MARGIN = 22;
const ICON_CIRCLE = 52;

// One short hint per frame, the same lines the preview shows.
const FRAMING_TIPS = ['Fill the frame with the color', 'Even a small patch counts', 'Get close for a true match'];

function enterRise(delay: number) {
  return FadeInDown.duration(360).delay(delay).easing(motionEasing).reduceMotion(motionReduceMotion);
}

type ChoiceProps = {
  icon: keyof typeof Ionicons.glyphMap;
  title: string;
  subtitle: string;
  tint?: string;
  onPress: () => void;
};

// One of the two ways to add a photo: a glass card with an icon, a title
// and one line under it.
function Choice({ icon, title, subtitle, tint, onPress }: ChoiceProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  return (
    <PressableOpacity onPress={onPress} accessibilityRole="button" accessibilityLabel={title} dim={false}>
      {/* Apple's Liquid Glass where available. */}
      <GlassSurface radius={24} tint={tint} style={styles.choice} liquid interactive>
        <View style={styles.choiceIcon}>
          <Ionicons name={icon} size={24} color={colors.textPrimary} />
        </View>
        <View style={styles.choiceText}>
          <Text style={styles.choiceTitle}>{title}</Text>
          <Text style={styles.choiceSubtitle}>{subtitle}</Text>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
      </GlassSurface>
    </PressableOpacity>
  );
}

// Adds a photo to one frame of today's round, from Gamut's own camera
// (app/camera.tsx: the phone's real lenses, brightness, today's color in
// the frame) or from the photo library. Shows which frame this is and the color being hunted, so
// the choice happens with the target in mind.
export default function CaptureScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const styles = useThemedStyles(makeStyles);
  const target = getDailyTarget();
  const colorName = nameColor(target.hue, target.saturation, target.lightness);
  // Black or white, whichever reads best on today's color.
  const plateText = wcagContrastTextColor(target.hex);
  // Which of the round's 3 slots this photo is for, passed straight
  // through from wherever this screen was opened (Today's main button, or
  // tapping a specific slot to (re)capture just that one).
  const { slot } = useLocalSearchParams<{ slot: string }>();
  const slotIndex = Number(slot);
  const hasFrame = Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < PHOTOS_PER_ROUND;
  const [permissionNote, setPermissionNote] = useState<string | null>(null);

  function goToPreview(photoUri: string) {
    // Replace (not push) so the round's Capture <-> Preview screens
    // never pile up in the navigation stack: back always leads to Today.
    router.replace({ pathname: '/preview', params: { photoUri, slot } });
  }

  async function handleTakePhoto() {
    setPermissionNote(null);
    // The same iPhone camera permission as before, asked here so the
    // prompt appears over this screen, not over a black camera.
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) {
      setPermissionNote('Camera access is off. Turn it on in the iPhone Settings app to take a photo.');
      return;
    }

    // Gamut's own camera (app/camera.tsx). It has its own Retake / Keep,
    // so it fills the frame itself and goes straight back to Today.
    // Replace (not push), like the Preview screen, so the round's screens
    // never pile up: closing the camera comes back here.
    router.replace({ pathname: '/camera', params: { slot } });
  }

  async function handlePickFromLibrary() {
    setPermissionNote(null);
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setPermissionNote('Photo access is off. Turn it on in the iPhone Settings app to choose a photo.');
      return;
    }

    const result = await ImagePicker.launchImageLibraryAsync({ quality: 1 });
    if (result.canceled) return;

    goToPreview(result.assets[0].uri);
  }

  return (
    <View style={styles.screen}>
      <AmbientBackground hex={target.hex} />

      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <BackButton />
      </View>

      <View style={[styles.body, { paddingBottom: insets.bottom + spacing.xl }]}>
        <Animated.View style={styles.titleBlock} entering={enterRise(0)}>
          {hasFrame && (
            <Text style={styles.frameLabel}>
              FRAME {String(slotIndex + 1).padStart(2, '0')} / {String(PHOTOS_PER_ROUND).padStart(2, '0')}
            </Text>
          )}
          <Text style={styles.title} accessibilityRole="header">
            Add a photo
          </Text>
          <Text style={styles.tip}>{FRAMING_TIPS[(hasFrame ? slotIndex : 0) % FRAMING_TIPS.length]}</Text>
        </Animated.View>

        {/* The color being hunted, large, like the plate on Today. It
            fills the room between the title and the choices. */}
        <Animated.View
          style={[styles.plate, { backgroundColor: target.hex }]}
          entering={enterRise(60)}
          accessible
          accessibilityLabel={`Today's color: ${colorName}, ${target.hex}`}
        >
          <Text style={[styles.plateName, { color: plateText }]}>{colorName}</Text>
          <Text style={[styles.plateHex, { color: plateText }]}>{target.hex.toUpperCase()}</Text>
        </Animated.View>

        <View style={styles.choices}>
          {/* With Apple's Liquid Glass the cards don't fade in: a fade
              above the glass would switch it off. */}
          <Animated.View entering={LIQUID_GLASS_AVAILABLE ? undefined : enterRise(80)}>
            <Choice
              icon="camera-outline"
              title="Take a photo"
              subtitle="Open the camera"
              tint={target.hex}
              onPress={handleTakePhoto}
            />
          </Animated.View>
          <Animated.View entering={LIQUID_GLASS_AVAILABLE ? undefined : enterRise(140)}>
            <Choice
              icon="images-outline"
              title="Choose from library"
              subtitle="Use a photo you already have"
              onPress={handlePickFromLibrary}
            />
          </Animated.View>
          {permissionNote && <Text style={styles.note}>{permissionNote}</Text>}
        </View>
      </View>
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
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.sm,
    },
    // Title at the top, the color plate taking the middle, the two
    // choices at the bottom within thumb reach.
    body: {
      flex: 1,
      paddingHorizontal: MARGIN,
      gap: spacing.xl,
    },
    titleBlock: {
      gap: spacing.sm,
      paddingTop: spacing.md,
    },
    plate: {
      flex: 1,
      minHeight: 120,
      borderRadius: 24,
      borderCurve: 'continuous',
      padding: spacing.xl,
      justifyContent: 'flex-end',
      gap: 2,
    },
    plateName: {
      ...fonts.primary,
      fontSize: 28,
      lineHeight: 34,
      letterSpacing: -0.3,
    },
    plateHex: {
      ...fonts.mono,
      fontSize: 13,
      opacity: 0.75,
    },
    frameLabel: {
      ...fonts.mono,
      fontSize: 13,
      letterSpacing: 1,
      color: colors.textMuted,
    },
    title: {
      ...fonts.primary,
      fontSize: 30,
      lineHeight: 36,
      letterSpacing: -0.4,
      color: colors.textPrimary,
    },
    choices: {
      gap: spacing.md,
    },
    choice: {
      minHeight: 96,
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.lg,
      paddingHorizontal: spacing.xl,
      paddingVertical: spacing.lg,
    },
    choiceIcon: {
      width: ICON_CIRCLE,
      height: ICON_CIRCLE,
      borderRadius: ICON_CIRCLE / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.textPrimary + '14',
    },
    choiceText: {
      flex: 1,
      gap: 2,
    },
    choiceTitle: {
      ...fonts.primaryMedium,
      fontSize: 17,
      color: colors.textPrimary,
    },
    choiceSubtitle: {
      ...fonts.primary,
      fontSize: 14,
      color: colors.textMuted,
    },
    note: {
      ...fonts.primary,
      fontSize: 14,
      lineHeight: 20,
      color: colors.signal,
    },
    tip: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.textMuted,
    },
  });
