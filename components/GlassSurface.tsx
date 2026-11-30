import { type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';

import { useTheme } from '../context/ThemeContext';
import { withOpacity } from './AmbientBackground';

type GlassSurfaceProps = {
  children?: ReactNode;
  style?: StyleProp<ViewStyle>;
  radius?: number;
  // Optional color mixed into the glass, strongest on the left and fading
  // to the right, like light catching one edge. Used for the day's color
  // on Today's main button.
  tint?: string;
  // Optional Reanimated layout transition, so the card grows or shrinks
  // smoothly when its content changes (for example placeholder rows
  // replaced by a longer list).
  layout?: ComponentProps<typeof Animated.View>['layout'];
};

// How much light the glass catches. The top-left corner is brightest and
// the bottom-right nearly clear, which is what makes a flat panel read as
// a sheet of glass over the ambient glow instead of a solid card.
const SHEEN = {
  dark: { from: 0.11, to: 0.025, edge: 'rgba(255, 255, 255, 0.14)' },
  light: { from: 0.75, to: 0.4, edge: 'rgba(25, 25, 22, 0.09)' },
};
const TINT = { from: 0.42, to: 0.06 };

// Apple-style translucent material without real blur (blur would need a
// new native module and an App Store build): a soft diagonal sheen, an
// optional color tint, and a thin bright edge. The sheen and tint are
// React Native's built-in gradients, drawn by the graphics chip and resized
// with the card automatically. (They were drawn with react-native-svg
// before, which painted on the main thread, measured each card first, and
// froze a tab's first open for about 0.1 s.) Children render on top. The
// glass never covers the daily color plate.
export function GlassSurface({ children, style, radius = 16, tint, layout }: GlassSurfaceProps) {
  const { scheme } = useTheme();
  const sheen = SHEEN[scheme];
  // The sheen is white light in both modes; only its strength changes.
  // It runs corner to corner, brightest at the top left.
  const sheenLayer = `linear-gradient(to bottom right, rgba(255, 255, 255, ${sheen.from}), rgba(255, 255, 255, ${sheen.to}))`;
  // The tint is strongest on the left, like light catching one edge. The
  // first gradient listed is drawn on top.
  const backgroundImage = tint
    ? `linear-gradient(to right, ${withOpacity(tint, TINT.from)}, ${withOpacity(tint, TINT.to)}), ${sheenLayer}`
    : sheenLayer;

  return (
    <Animated.View
      style={[
        styles.surface,
        { borderRadius: radius, borderColor: sheen.edge, experimental_backgroundImage: backgroundImage },
        style,
      ]}
      layout={layout}
    >
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  surface: {
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: 'continuous',
    overflow: 'hidden',
  },
});
