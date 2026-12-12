import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { type AnimatedStyle } from 'react-native-reanimated';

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
  // 'glass' draws the button as Apple's real Liquid Glass on iPhones that
  // have it (iOS 26 and later), and as Gamut's drawn glass on older ones
  // (see `liquid` in components/GlassSurface.tsx). Tinted with `tint` if
  // given.
  variant?: 'solid' | 'glass';
  tint?: string;
  // Glass only: when Apple's glass switches on. Only needed when the
  // button sits inside something that fades in, because a fade above
  // Apple's glass switches it off for good. See `ready` and `appearDelay`
  // in components/GlassSurface.tsx.
  glassReady?: boolean;
  glassDelay?: number;
  // Glass only: see `formIn` in components/GlassSurface.tsx.
  glassFormIn?: boolean;
  // Glass only: an animated style (usually an opacity) for everything
  // drawn inside the glass (label, arrow, sheen, tint, rim) but not the
  // glass itself, which a fade would switch off.
  contentStyle?: StyleProp<AnimatedStyle<ViewStyle>>;
  // While true the label is dimmed, to show the button is working (for
  // example "Signing in…"). Use this rather than lowering the opacity of
  // the whole button, which would switch Apple's glass off.
  busy?: boolean;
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
  glassReady,
  glassDelay,
  glassFormIn,
  contentStyle,
  busy = false,
}: PrimaryButtonProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();

  if (variant === 'glass') {
    return (
      // dim false: the press shows as Apple's glass reacting to the touch,
      // never as the button fading (which would switch the glass off).
      <PressableOpacity
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={busy ? { busy } : undefined}
        style={style}
        dim={false}
      >
        <GlassSurface
          radius={BUTTON_HEIGHT / 2}
          tint={tint}
          liquid
          interactive
          ready={glassReady}
          appearDelay={glassDelay}
          formIn={glassFormIn}
          lookStyle={contentStyle}
          style={styles.glass}
        >
          <Animated.View style={[styles.glassContent, contentStyle]}>
            <BodyText style={[styles.glassLabel, busy && styles.busy]}>{label}</BodyText>
            {showArrow && (
              <Ionicons name="arrow-forward" size={20} color={colors.textPrimary} style={[styles.edgeArrow, busy && styles.busy]} />
            )}
          </Animated.View>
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
    // The dimmed label of a working button (see `busy`).
    busy: {
      opacity: 0.5,
    },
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
    // Fills the glass and centres the label, as the glass itself did.
    glassContent: {
      ...StyleSheet.absoluteFillObject,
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
