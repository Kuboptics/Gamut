import { StyleSheet, View } from 'react-native';

import { useTheme } from '../context/ThemeContext';

type AmbientBackgroundProps = {
  // The day's target color. The glow is generated from it, so every day
  // gets its own atmosphere without anyone art-directing 365 backgrounds.
  hex: string;
};

// How strongly the day's color shows in each glow, at its brightest
// point. Tuned to the Afterlight board: clearly golden light at the left
// edges, fading to plain charcoal well before the middle of the screen,
// so it reads as light falling on the page, never as a colored shape.
// Light mode needs less, since a tint shows more on a pale page.
// Exported for TabBarFade, which redraws the lower left glow.
export const AMBIENT_INTENSITY = {
  dark: { topLeft: 0.26, bottomLeft: 0.2, right: 0.14 },
  light: { topLeft: 0.16, bottomLeft: 0.12, right: 0.07 },
};

// A "#RRGGBB" color with an opacity from 0 to 1, as "#RRGGBBAA".
export function withOpacity(hex: string, opacity: number): string {
  const alpha = Math.round(Math.min(1, Math.max(0, opacity)) * 255)
    .toString(16)
    .padStart(2, '0');
  return `${hex.slice(0, 7)}${alpha}`;
}

// One soft glow: an ellipse sized as a share of the screen's width and
// height, centered at a point given the same way, fading to nothing.
function glow(hex: string, opacity: number, size: string, at: string): string {
  return `radial-gradient(${size} at ${at}, ${withOpacity(hex, opacity)} 0%, ${withOpacity(hex, 0)} 100%)`;
}

// A soft light from the day's color, cast behind the whole screen: a broad
// glow from the upper left (where light usually comes from), a second one
// rising from the lower left, and a faint one on the right edge, all
// fading to nothing. Drawn with React Native's built-in gradients, which
// the graphics chip renders. (They were drawn with react-native-svg
// before, which paints on the main thread and froze every tab's first
// open for about 0.1 s.) Sits under everything and never receives touches.
//
// This only ever adds atmosphere. The true daily color is always shown
// separately, as a flat plate, and is never drawn by this component.
export function AmbientBackground({ hex }: AmbientBackgroundProps) {
  const { scheme } = useTheme();
  const intensity = AMBIENT_INTENSITY[scheme];
  // The first gradient listed is drawn on top.
  const backgroundImage = [
    glow(hex, intensity.right, '42% 42%', '100% 42%'),
    glow(hex, intensity.bottomLeft, '58% 58%', '0% 100%'),
    glow(hex, intensity.topLeft, '62% 62%', '8% 22%'),
  ].join(', ');

  return (
    <View
      style={[StyleSheet.absoluteFill, { experimental_backgroundImage: backgroundImage }]}
      pointerEvents="none"
      accessibilityElementsHidden
    />
  );
}
