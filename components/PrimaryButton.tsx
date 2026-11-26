import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { wcagContrastTextColor } from '../lib/color';
import { BodyText } from './BodyText';
import { GlassSurface } from './GlassSurface';
import { PressableOpacity } from './PressableOpacity';

type PrimaryButtonProps = {
  label: string;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
  // Optional fill color for the solid button. The label then picks black
  // or white text by contrast against it. Without it, the solid button is
  // off-white (dark mode) or near-black (light mode).
  fill?: string;
  // A forward arrow at the right edge, for buttons that move the player on
  // to the next step (Start round, Continue).
  showArrow?: boolean;
  // 'glass' draws the button as translucent material over the ambient
  // glow (components/GlassSurface.tsx), tinted with `tint` if given. This
  // is the Afterlight style for the main action on Today and the result.
  variant?: 'solid' | 'glass';
  tint?: string;
};

// Height of the main button, from the Afterlight design.
const BUTTON_HEIGHT = 56;

// The app's one main action per screen: a full-width pill.
export function PrimaryButton({
  label,
  onPress,
  style,
  fill,
  showArrow = false,
  variant = 'solid',
  tint,
}: PrimaryButtonProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();

  if (variant === 'glass') {
    return (
      <PressableOpacity onPress={onPress} accessibilityRole="button" accessibilityLabel={label} style={style}>
        <GlassSurface radius={BUTTON_HEIGHT / 2} tint={tint} style={styles.glass}>
          <BodyText style={styles.glassLabel}>{label}</BodyText>
          {showArrow && (
            <Ionicons name="arrow-forward" size={20} color={colors.textPrimary} style={styles.edgeArrow} />
          )}
        </GlassSurface>
      </PressableOpacity>
    );
  }

  const labelColor = fill ? { color: wcagContrastTextColor(fill) } : null;
  return (
    <PressableOpacity
      style={[styles.button, fill ? { backgroundColor: fill } : null, style]}
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={label}
    >
      <View style={styles.content}>
        <BodyText style={[styles.label, labelColor]}>{label}</BodyText>
        {showArrow && <Ionicons name="arrow-forward" size={17} style={[styles.arrow, labelColor]} />}
      </View>
    </PressableOpacity>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    button: {
      backgroundColor: colors.textPrimary,
      borderRadius: BUTTON_HEIGHT / 2,
      height: BUTTON_HEIGHT,
      justifyContent: 'center',
      paddingHorizontal: spacing.xl,
    },
    content: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    label: {
      ...fonts.primarySemiBold,
      fontSize: 16,
      color: colors.background,
    },
    arrow: {
      color: colors.background,
    },
    glass: {
      height: BUTTON_HEIGHT,
      alignItems: 'center',
      justifyContent: 'center',
    },
    glassLabel: {
      ...fonts.primaryMedium,
      fontSize: 18,
      color: colors.textPrimary,
    },
    edgeArrow: {
      position: 'absolute',
      right: spacing.xl,
    },
  });
