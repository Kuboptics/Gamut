import { useId, useState, type ComponentProps, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutChangeEvent, type StyleProp, type ViewStyle } from 'react-native';
import Animated from 'react-native-reanimated';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { useTheme } from '../context/ThemeContext';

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
// new native module and an App Store build): a soft diagonal sheen drawn
// with react-native-svg, an optional color tint, and a thin bright edge.
// Children render on top. The glass never covers the daily color plate.
export function GlassSurface({ children, style, radius = 16, tint, layout }: GlassSurfaceProps) {
  const { scheme } = useTheme();
  // React's ids contain punctuation (like « and »), stripped so url(#id)
  // always resolves.
  const id = useId().replace(/[^a-zA-Z0-9]/g, '');
  const sheen = SHEEN[scheme];
  // The sheen is white light in both modes; only its strength changes.
  const base = '#FFFFFF';
  // The surface's real size in points. The sheen is drawn at this exact
  // size and redrawn whenever it changes: with percentage sizes, iOS kept
  // the gradient at the first size it saw, so a card that opened (like
  // How points work) showed a lighter band ending halfway down.
  const [size, setSize] = useState({ width: 0, height: 0 });

  function handleLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    if (width !== size.width || height !== size.height) setSize({ width, height });
  }

  return (
    <Animated.View
      style={[styles.surface, { borderRadius: radius, borderColor: sheen.edge }, style]}
      onLayout={handleLayout}
      layout={layout}
    >
      {size.width > 0 && size.height > 0 && (
        <View style={StyleSheet.absoluteFill} pointerEvents="none">
          <Svg key={`${size.width}x${size.height}`} width={size.width} height={size.height}>
            <Defs>
              <LinearGradient id={`sheen${id}`} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={base} stopOpacity={sheen.from} />
                <Stop offset="1" stopColor={base} stopOpacity={sheen.to} />
              </LinearGradient>
              {tint && (
                <LinearGradient id={`tint${id}`} x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor={tint} stopOpacity={TINT.from} />
                  <Stop offset="1" stopColor={tint} stopOpacity={TINT.to} />
                </LinearGradient>
              )}
            </Defs>
            <Rect x="0" y="0" width={size.width} height={size.height} fill={`url(#sheen${id})`} />
            {tint && <Rect x="0" y="0" width={size.width} height={size.height} fill={`url(#tint${id})`} />}
          </Svg>
        </View>
      )}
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
