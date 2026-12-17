import { Ionicons } from '@expo/vector-icons';
import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, ClipPath, Defs, G, LinearGradient, Path, Polygon, Stop } from 'react-native-svg';

import { type ThemeColors } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { type Badge } from '../lib/cycle';
import { hexToRgb, hslToRgb, rgbToHex, rgbToHsl } from '../lib/color';

type MedalProps = {
  badge: Badge;
  size: number;
  // Earned medals are shown at full strength. Not earned yet: the same
  // medal, dimmed, as a preview of what it will look like.
  earned: boolean;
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

export function Medal({ badge, size, earned }: MedalProps) {
  const { colors } = useTheme();
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const { metal, light, dark, deep } = medalShades(badge, colors);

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
        {badge === 'bronze' && <Rust id={id} size={size} />}
      </Svg>
      <View style={styles.emblem} pointerEvents="none">
        <Ionicons name="aperture" size={size * 0.34} color={deep} />
      </View>
    </View>
  );
}

// Bronze has been left out in the rain: a big flaky patch of rust on its
// lower right, a smaller one with a drip on the upper left, specks of
// rust, and a few spots of the green patina old bronze grows. Drawn in a
// 100 x 100 box scaled to the medal, and kept inside its hexagon.
const RUST_DARK = '#7A3517';
const RUST = '#A24E24';
const RUST_LIGHT = '#C2733F';
const PATINA = '#6F9A84';

function Rust({ id, size }: { id: string; size: number }) {
  return (
    <>
      <Defs>
        <ClipPath id={`hex${id}`}>
          <Polygon points={hexagonPoints(size, 1)} />
        </ClipPath>
      </Defs>
      <G clipPath={`url(#hex${id})`}>
        <G transform={`scale(${size / 100})`}>
          {/* The big patch, lower right, with a lighter flaky middle. */}
          <Path
            d="M60 70 Q66 60 78 63 Q90 66 95 76 Q90 88 78 92 Q67 95 63 87 Q57 80 60 70 Z"
            fill={RUST_DARK}
            opacity={0.9}
          />
          <Path d="M66 73 Q72 67 80 70 Q86 75 82 81 Q75 86 69 82 Q64 78 66 73 Z" fill={RUST} />
          <Path d="M72 75 Q76 73 78 76 Q77 79 73 79 Z" fill={RUST_LIGHT} />
          {/* The small patch, upper left, and the drip running from it. */}
          <Path d="M16 27 Q22 18 31 21 Q37 27 31 33 Q24 37 18 33 Q14 31 16 27 Z" fill={RUST_DARK} opacity={0.85} />
          <Path d="M21 27 Q25 23 29 26 Q29 30 25 31 Z" fill={RUST} />
          <Path d="M24 33 Q26.5 40 25.5 47 Q24.5 50 23.5 47 Q22.5 40 22 34 Z" fill={RUST_DARK} opacity={0.8} />
          {/* A stain on the left. */}
          <Path d="M10 58 Q17 53 23 59 Q22 67 15 67 Q10 64 10 58 Z" fill={RUST} opacity={0.7} />
          {/* Specks of rust. */}
          <Circle cx={56} cy={14} r={1.6} fill={RUST_DARK} />
          <Circle cx={61} cy={19} r={1.1} fill={RUST} />
          <Circle cx={88} cy={56} r={1.6} fill={RUST_DARK} />
          <Circle cx={35} cy={88} r={1.4} fill={RUST} />
          <Circle cx={50} cy={93} r={1} fill={RUST_DARK} />
          {/* Green patina. */}
          <Circle cx={41} cy={83} r={3} fill={PATINA} opacity={0.75} />
          <Circle cx={47} cy={87} r={1.8} fill={PATINA} opacity={0.7} />
          <Circle cx={83} cy={38} r={2.4} fill={PATINA} opacity={0.7} />
          <Circle cx={29} cy={49} r={1.6} fill={PATINA} opacity={0.6} />
        </G>
      </G>
    </>
  );
}

const styles = StyleSheet.create({
  emblem: {
    ...StyleSheet.absoluteFillObject,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
