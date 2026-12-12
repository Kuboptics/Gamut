import { requireOptionalNativeModule } from 'expo';
import { GlassView, type GlassViewProps } from 'expo-glass-effect';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { Platform, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import Animated, { useReducedMotion, type AnimatedStyle } from 'react-native-reanimated';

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
  // replaced by a longer list). Not used by liquid glass.
  layout?: ComponentProps<typeof Animated.View>['layout'];
  // Use Apple's real Liquid Glass (iOS 26 and later): the background is
  // blurred and bent at the edges, with a lit rim, like the launch video.
  // On older iPhones, or an app build without the glass library, it falls
  // back to the drawn glass below, so nothing breaks.
  liquid?: boolean;
  // Liquid glass only. Apple's two glass styles: 'clear' is see-through
  // (the buttons), 'regular' is frosted with a thicker, more 3D edge (the
  // Friends switch, like the camera's zoom pill).
  kind?: 'clear' | 'regular';
  // Liquid glass only. The glass reacts when touched (a small glow and
  // stretch, as in Apple's own buttons).
  interactive?: boolean;
  // Liquid glass only. False holds Apple's glass back (for example during
  // a pull-to-refresh); it switches on once this is true again.
  ready?: boolean;
  // Liquid glass only. How long to wait, once `ready` is true, before
  // Apple's glass switches on (milliseconds). Only needed when something
  // above the glass fades in: the wait must outlast that fade (see
  // GLASS_APPEAR_DELAY).
  appearDelay?: number;
  // Liquid glass only. When the glass switches on, it forms in with
  // Apple's own animation instead of switching on silently. For glass
  // that appears as part of a reveal (Continue on the result).
  formIn?: boolean;
  // Liquid glass only. An animated style (usually an opacity) for the drawn
  // sheen, tint and rim. Lets them fade in while the glass forms in,
  // without fading the glass itself (which would switch it off).
  lookStyle?: StyleProp<AnimatedStyle<ViewStyle>>;
};

// True only when Apple's Liquid Glass can be drawn: an iPhone on iOS 26 or
// later, running an app build that includes the expo-glass-effect native
// library. "Optional" means it returns null instead of crashing when an
// older build lacks the library (for example the 1.3.0 App Store build).
const nativeGlass =
  Platform.OS === 'ios'
    ? requireOptionalNativeModule<{ isLiquidGlassAvailable?: boolean }>('ExpoGlassEffect')
    : null;
export const LIQUID_GLASS_AVAILABLE = !!nativeGlass?.isLiquidGlassAvailable;

// The one rule of Apple's glass: it switches itself off, for good, when
// anything containing it fades (opacity below 1). That is why tab switches
// are instant and screens slide in rather than fade (see TabFade and the
// root Stack in app/_layout.tsx). With nothing fading above it, the glass
// is on from the first frame: no wait. Where glass has to appear or leave
// as part of an animation (the score reveal, the camera's review), the
// views around it never fade: the glass forms in and dissolves out with
// Apple's own animation (`formIn`, or `animate` in useGlassAppear) while
// only what is drawn inside it fades.
export const GLASS_APPEAR_DELAY = 0;

// Switches Apple's glass on `delay` ms after `active` turns true, and off
// again at once when it turns false (for example when the tab is left,
// because the tab fades out and back in). With `animate`, Apple animates
// the glass forming (never with Reduce Motion on).
export function useGlassAppear(
  active: boolean,
  delay = GLASS_APPEAR_DELAY,
  kind: 'regular' | 'clear' = 'regular',
  animate = true
) {
  const reducedMotion = useReducedMotion();
  // With no wait, the glass is on from the very first frame.
  const [shown, setShown] = useState(active && delay === 0);
  useEffect(() => {
    if (!active) {
      setShown(false);
      return;
    }
    if (delay === 0) {
      setShown(true);
      return;
    }
    const timer = setTimeout(() => setShown(true), delay);
    return () => clearTimeout(timer);
  }, [active, delay]);
  // With `animate`, the glass forms in and dissolves out with Apple's own
  // animation. That is the only safe way to make glass appear or leave:
  // fading the views around it would switch it off for good.
  const animated = animate && !reducedMotion;
  const style: GlassViewProps['glassEffectStyle'] = shown
    ? { style: kind, animate: animated, animationDuration: 0.4 }
    : animated
      ? { style: 'none', animate: true, animationDuration: 0.2 }
      : 'none';
  return { shown, style };
}

// What is drawn on top of Apple's liquid glass to match the launch video
// and the store screenshots: Apple's "clear" glass alone is nearly
// invisible over Gamut's dark background, so a soft sheen, a thin lit rim
// and (on the main buttons) the day's color fading from the left are
// added over it. Lighter than the drawn glass, so it stays see-through.
const LIQUID_LOOK = {
  dark: { from: 0.09, to: 0.015, edge: 'rgba(255, 255, 255, 0.2)' },
  light: { from: 0.35, to: 0.1, edge: 'rgba(25, 25, 22, 0.12)' },
};
const LIQUID_TINT = { from: 0.36, to: 0.04 };

// How much light the glass catches. The top-left corner is brightest and
// the bottom-right nearly clear, which is what makes a flat panel read as
// a sheet of glass over the ambient glow instead of a solid card.
export const SHEEN = {
  dark: { from: 0.11, to: 0.025, edge: 'rgba(255, 255, 255, 0.14)' },
  light: { from: 0.75, to: 0.4, edge: 'rgba(25, 25, 22, 0.09)' },
};
export const TINT = { from: 0.42, to: 0.06 };

// Apple-style translucent material. With `liquid` on a phone that supports
// it, this is Apple's real Liquid Glass. Otherwise it is drawn without real
// blur: a soft diagonal sheen, an optional color tint, and a thin bright
// edge. The sheen and tint are React Native's built-in gradients, drawn by
// the graphics chip and resized with the card automatically. (They were
// drawn with react-native-svg before, which painted on the main thread,
// measured each card first, and froze a tab's first open for about 0.1 s.)
// Children render on top. The glass never covers the daily color plate.
export function GlassSurface(props: GlassSurfaceProps) {
  if (props.liquid && LIQUID_GLASS_AVAILABLE) return <LiquidGlass {...props} />;
  return <DrawnGlass {...props} />;
}

function LiquidGlass({
  children,
  style,
  radius = 16,
  tint,
  kind = 'clear',
  interactive = false,
  ready = true,
  appearDelay = GLASS_APPEAR_DELAY,
  formIn = false,
  lookStyle,
}: GlassSurfaceProps) {
  const { scheme } = useTheme();
  // Without formIn, no forming animation: the drawn look is already
  // showing, so Apple's blur just quietly joins it when it has to wait.
  const glass = useGlassAppear(ready, appearDelay, kind, formIn);

  const look = LIQUID_LOOK[scheme];
  const sheenLayer = `linear-gradient(to bottom right, rgba(255, 255, 255, ${look.from}), rgba(255, 255, 255, ${look.to}))`;
  const backgroundImage = tint
    ? `linear-gradient(to right, ${withOpacity(tint, LIQUID_TINT.from)}, ${withOpacity(tint, LIQUID_TINT.to)}), ${sheenLayer}`
    : sheenLayer;

  return (
    <GlassView
      glassEffectStyle={glass.style}
      // Follow Gamut's own light or dark setting, not the phone's.
      colorScheme={scheme}
      isInteractive={interactive}
      style={[styles.liquid, { borderRadius: radius }, style]}
    >
      {/* The drawn sheen, tint and lit rim, behind the children. */}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.look,
          { borderRadius: radius, borderColor: look.edge, experimental_backgroundImage: backgroundImage },
          lookStyle,
        ]}
      />
      {children}
    </GlassView>
  );
}

function DrawnGlass({ children, style, radius = 16, tint, layout }: GlassSurfaceProps) {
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
  // Apple draws its own rim and light, so no border or gradient here. No
  // clipping either: touched glass stretches a little past its edges.
  liquid: {
    borderCurve: 'continuous',
  },
  look: {
    ...StyleSheet.absoluteFillObject,
    borderWidth: StyleSheet.hairlineWidth,
    borderCurve: 'continuous',
  },
});
