import { View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TAB_BAR_CLEARANCE } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { AMBIENT_INTENSITY, withOpacity } from './AmbientBackground';

// How far above the tab bar's clearance the fade starts.
const FADE_LEAD = 40;

// The fade's strength from its top (0%) to the screen's bottom edge
// (100%), eased so it starts gently and has no visible line where it
// begins.
const FADE_STOPS = [
  { at: 0, opacity: 0 },
  { at: 20, opacity: 0.22 },
  { at: 40, opacity: 0.6 },
  { at: 60, opacity: 0.88 },
  { at: 80, opacity: 1 },
];

// The page's lower left glow (see AmbientBackground) as seen through the
// fade: full strength at the bottom edge, fading out toward the fade's
// top. Stops run from the bottom left corner (0%) outward (100%).
const GLOW_STOPS = [
  { at: 0, share: 1 },
  { at: 20, share: 0.88 },
  { at: 40, share: 0.68 },
  { at: 60, share: 0.42 },
  { at: 80, share: 0.17 },
  { at: 100, share: 0 },
];

type TabBarFadeProps = {
  // The day's color, the same one given to the screen's AmbientBackground.
  hex: string;
};

// A soft fade at the bottom of a scrolling tab, so the content melts into
// the page just before it reaches the floating tab bar instead of showing
// sharply through it. It paints the page itself (background color, plus
// the lower left glow) from clear to solid, so the fade matches what is
// behind it. Drawn with React Native's built-in gradients (graphics chip).
// A real blur would need a native library and a new store build. Place it
// after the scroll content; it never receives touches.
export function TabBarFade({ hex }: TabBarFadeProps) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const fadeHeight = insets.bottom + TAB_BAR_CLEARANCE + FADE_LEAD;
  const glowStrength = AMBIENT_INTENSITY[scheme].bottomLeft;

  const glowLayer = `radial-gradient(58% ${fadeHeight}px at 0% 100%, ${GLOW_STOPS.map(
    (stop) => `${withOpacity(hex, glowStrength * stop.share)} ${stop.at}%`
  ).join(', ')})`;
  const fadeLayer = `linear-gradient(to bottom, ${FADE_STOPS.map(
    (stop) => `${withOpacity(colors.background, stop.opacity)} ${stop.at}%`
  ).join(', ')})`;

  return (
    <View
      style={{
        position: 'absolute',
        left: 0,
        right: 0,
        bottom: 0,
        height: fadeHeight,
        // The first gradient listed is drawn on top.
        experimental_backgroundImage: `${glowLayer}, ${fadeLayer}`,
      }}
      pointerEvents="none"
      accessibilityElementsHidden
    />
  );
}
