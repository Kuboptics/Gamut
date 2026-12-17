import { Ionicons } from '@expo/vector-icons';
import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Polygon, Stop } from 'react-native-svg';

import { darkColors, type ThemeColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { type Badge } from '../lib/cycle';
import { hexToRgb, hslToRgb, rgbToHex, rgbToHsl } from '../lib/color';

type MedalProps = {
  badge: Badge;
  size: number;
  // Earned medals are shown at full strength. Not earned yet: the same
  // medal, dimmed, as a preview of what it will look like.
  earned: boolean;
  // Always use the dark theme's metals, for dark stages such as the cycle
  // results moment, whatever theme the app is in.
  onDark?: boolean;
};

const BADGE_COLOR_TOKENS: Record<Badge, 'tierBronze' | 'tierSilver' | 'tierGold' | 'tierDiamond'> = {
  bronze: 'tierBronze',
  silver: 'tierSilver',
  gold: 'tierGold',
  diamond: 'tierDiamond',
};

// How dim a medal that isn't earned yet looks: visible enough to see the
// metal and the emblem, clearly not yours yet.
const PREVIEW_OPACITY = 0.38;
// The recessed inner face, as a share of the medal.
const INNER_SCALE = 0.72;

export function shiftLightness(hex: string, step: number): string {
  const { h, s, l } = rgbToHsl(hexToRgb(hex));
  return rgbToHex(hslToRgb(h, s, Math.max(6, Math.min(94, l + step))));
}

// The points of a hexagon (pointy top) centered in a square of `size`.
export function hexagonPoints(size: number, scale: number): string {
  const center = size / 2;
  const radius = (size / 2 - 1) * scale;
  return Array.from({ length: 6 }, (_, index) => {
    const angle = (Math.PI / 3) * index - Math.PI / 2;
    return `${center + radius * Math.cos(angle)},${center + radius * Math.sin(angle)}`;
  }).join(' ');
}

// A cycle medal: a hexagon of metal in the medal's color, lit from the top
// left, with a darker rim, a recessed inner face lit the opposite way (so
// it reads as engraved) and a camera-aperture emblem at the center. Drawn
// with react-native-svg, so it ships as an OTA update.
// A medal's metal and its lit and shadowed shades.
export function medalShades(badge: Badge, colors: ThemeColors) {
  const metal = colors[BADGE_COLOR_TOKENS[badge]];
  return {
    metal,
    light: shiftLightness(metal, 24),
    dark: shiftLightness(metal, -24),
    deep: shiftLightness(metal, -38),
  };
}

export function Medal({ badge, size, earned, onDark = false }: MedalProps) {
  const { colors } = useTheme();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { metal, light, dark, deep } = medalShades(badge, onDark ? darkColors : colors);

  return (
    <View
      style={[{ width: size, height: size }, !earned && { opacity: PREVIEW_OPACITY }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Svg width={size} height={size}>
        <Defs>
          <LinearGradient id={`face${id}`} x1="0.15" y1="0" x2="0.85" y2="1">
            <Stop offset="0" stopColor={light} />
            <Stop offset="0.5" stopColor={metal} />
            <Stop offset="1" stopColor={dark} />
          </LinearGradient>
          <LinearGradient id={`inner${id}`} x1="0.15" y1="0" x2="0.85" y2="1">
            <Stop offset="0" stopColor={dark} />
            <Stop offset="1" stopColor={light} />
          </LinearGradient>
        </Defs>
        <Polygon
          points={hexagonPoints(size, 1)}
          fill={`url(#face${id})`}
          stroke={deep}
          strokeWidth={1}
          strokeLinejoin="round"
        />
        <Polygon
          points={hexagonPoints(size, INNER_SCALE)}
          fill={`url(#inner${id})`}
          stroke={light}
          strokeOpacity={0.6}
          strokeWidth={1}
          strokeLinejoin="round"
        />
      </Svg>
      <View style={styles.emblem} pointerEvents="none">
        <Ionicons name="aperture" size={size * 0.34} color={deep} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  emblem: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
