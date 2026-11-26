import { useId } from 'react';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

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
const INTENSITY = {
  dark: { topLeft: 0.26, bottomLeft: 0.2, right: 0.14 },
  light: { topLeft: 0.16, bottomLeft: 0.12, right: 0.07 },
};

// A soft light from the day's color, cast behind the whole screen: a
// broad glow from the upper left (where light usually comes from), a
// second one rising from the lower left, and a faint one on the right
// edge, all fading to nothing. Drawn
// with react-native-svg (already in the store build), so it ships as an
// OTA update. Sits under everything and never receives touches.
//
// This only ever adds atmosphere. The true daily color is always shown
// separately, as a flat plate, and is never drawn by this component.
export function AmbientBackground({ hex }: AmbientBackgroundProps) {
  const { scheme } = useTheme();
  // Unique gradient ids, so two backgrounds mounted at once (for example
  // during a tab fade) never share gradient definitions. React's ids
  // contain punctuation (like « and »), stripped so url(#id) always works.
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const intensity = INTENSITY[scheme];

  // The View fills the screen; the SVG fills the View. Sizing the SVG
  // through a plain View (rather than a style on the Svg itself) keeps it
  // full-screen on the web preview too, where an unsized SVG defaults to
  // 300 x 150 and would clip the glow to a hard-edged box.
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none" accessibilityElementsHidden>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={`topLeft${id}`} cx="8%" cy="22%" r="62%">
            <Stop offset="0%" stopColor={hex} stopOpacity={intensity.topLeft} />
            <Stop offset="100%" stopColor={hex} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`bottomLeft${id}`} cx="0%" cy="100%" r="58%">
            <Stop offset="0%" stopColor={hex} stopOpacity={intensity.bottomLeft} />
            <Stop offset="100%" stopColor={hex} stopOpacity={0} />
          </RadialGradient>
          <RadialGradient id={`right${id}`} cx="100%" cy="42%" r="42%">
            <Stop offset="0%" stopColor={hex} stopOpacity={intensity.right} />
            <Stop offset="100%" stopColor={hex} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#topLeft${id})`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#bottomLeft${id})`} />
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#right${id})`} />
      </Svg>
    </View>
  );
}
