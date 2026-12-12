import type { ReactNode } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { motionEasing, motionReduceMotion } from '../constants/motion';
import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useTheme, useThemedStyles } from '../context/ThemeContext';
import { AmbientBackground } from './AmbientBackground';
import { BackButton } from './BackButton';
import { LIQUID_GLASS_AVAILABLE } from './GlassSurface';

const MARGIN = 22;


function enterRise(delay: number) {
  return FadeInDown.duration(360).delay(delay).easing(motionEasing).reduceMotion(motionReduceMotion);
}

type AuthScaffoldProps = {
  title: string;
  subtitle?: string;
  children: ReactNode;
};

// The shared frame for sign in and create account: a back button, a
// title with one line under it, then the form. Kept neutral (no daily
// color), like the camera, so signing in looks the same every day.
export function AuthScaffold({ title, subtitle, children }: AuthScaffoldProps) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  return (
    <View style={styles.screen}>
      {/* A soft, colorless glow, so the glass cards read the same as on
          the other screens. */}
      <AmbientBackground hex={colors.textMuted} />
      <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
          <BackButton />
        </View>
        <ScrollView
          contentContainerStyle={[styles.content, { paddingBottom: spacing.xxl + insets.bottom }]}
          keyboardShouldPersistTaps="handled"
        >
          {/* With Apple's Liquid Glass nothing here rises in: the screen
              already slides in, and a fade above the glass Sign in button
              would switch its glass off (it would then pop on late). */}
          <Animated.View style={styles.titleBlock} entering={LIQUID_GLASS_AVAILABLE ? undefined : enterRise(0)}>
            <Text style={styles.title} accessibilityRole="header">
              {title}
            </Text>
            {subtitle ? <Text style={styles.subtitle}>{subtitle}</Text> : null}
          </Animated.View>
          <Animated.View style={styles.body} entering={LIQUID_GLASS_AVAILABLE ? undefined : enterRise(80)}>
            {children}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    flex: {
      flex: 1,
    },
    header: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.sm,
    },
    content: {
      paddingHorizontal: MARGIN,
      paddingTop: spacing.lg,
      gap: spacing.xl,
    },
    titleBlock: {
      gap: spacing.sm,
    },
    title: {
      ...fonts.primary,
      fontSize: 30,
      lineHeight: 36,
      letterSpacing: -0.4,
      color: colors.textPrimary,
    },
    subtitle: {
      ...fonts.primary,
      fontSize: 15,
      lineHeight: 21,
      color: colors.textMuted,
    },
    body: {
      gap: spacing.lg,
    },
  });
