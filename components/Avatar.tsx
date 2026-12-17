import { useEffect } from 'react';
import { Image, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { motionDuration, motionEasing } from '../constants/motion';
import { fonts, type ThemeColors } from '../constants/theme';
import { useThemedStyles } from '../context/ThemeContext';
import { useReducedMotion } from '../hooks/useReducedMotion';
import type { WornBorder } from '../lib/borderData';
import { AvatarBorder } from './AvatarBorder';

// The first letter of each of the first two words of a name.
export function initialsOf(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  return (
    words
      .slice(0, 2)
      .map((word) => word[0]?.toUpperCase() ?? '')
      .join('') || '?'
  );
}

type AvatarProps = {
  name: string;
  size: number;
  // The player's profile photo link, if they have one.
  url?: string | null;
  // A colored ring, used for your own avatar (the day's color).
  ringColor?: string;
  // The border this player wears (components/AvatarBorder.tsx), worn
  // for the cycle after the one they won. Replaces ringColor.
  border?: WornBorder | null;
  // Holds the border's light still (small previews).
  borderStill?: boolean;
  style?: StyleProp<ViewStyle>;
};

// A player's round avatar: their profile photo when they have one,
// otherwise their initials. The initials stay underneath and the photo
// fades in over them once it has loaded, so nothing jumps.
export function Avatar({ name, size, url, ringColor, border, borderStill, style }: AvatarProps) {
  const styles = useThemedStyles(makeStyles);
  const reducedMotion = useReducedMotion();
  const photoOpacity = useSharedValue(0);
  const photoStyle = useAnimatedStyle(() => ({ opacity: photoOpacity.value }));

  // A new photo starts hidden again until it has loaded.
  useEffect(() => {
    photoOpacity.value = 0;
  }, [url, photoOpacity]);

  // The outer view keeps the avatar's size, so a border (drawn behind,
  // slightly bigger) never moves anything around it.
  return (
    <View style={[{ width: size, height: size }, style]}>
      {border && (
        <AvatarBorder
          border={border.id}
          size={size}
          lastCycle={border.lastCycle}
          serial={border.serial}
          still={borderStill}
        />
      )}
      <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}>
        <Text style={[styles.initials, { fontSize: Math.round(size * 0.34) }]} allowFontScaling={false}>
          {initialsOf(name)}
        </Text>
        {url ? (
          <Animated.View style={[StyleSheet.absoluteFill, photoStyle]}>
            <Image
              key={url}
              source={{ uri: url }}
              style={styles.photo}
              onLoad={() => {
                photoOpacity.value = reducedMotion
                  ? 1
                  : withTiming(1, { duration: motionDuration.base, easing: motionEasing });
              }}
              accessibilityIgnoresInvertColors
            />
          </Animated.View>
        ) : null}
        {/* The edge, drawn over the photo rather than around it, so the
            photo fills the circle right to its rim: a hairline that keeps
            the circle visible where a dark photo meets the black
            background, or the colored ring when there is one. */}
        <View
          pointerEvents="none"
          style={[
            StyleSheet.absoluteFill,
            { borderRadius: size / 2 },
            ringColor && !border ? { borderColor: ringColor, borderWidth: 1.5 } : styles.edge,
          ]}
        />
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    circle: {
      alignItems: 'center',
      justifyContent: 'center',
      overflow: 'hidden',
      backgroundColor: colors.textPrimary + '14',
    },
    edge: {
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.textPrimary + '33',
    },
    initials: {
      ...fonts.primaryMedium,
      color: colors.textPrimary,
    },
    photo: {
      width: '100%',
      height: '100%',
    },
  });
