// The look and motion shared by every piece of Gamut's camera
// (app/camera.tsx and the other files in this folder). All of it was
// tuned on a phone in the look-only test screen before the real camera
// was built.
//
// Styled in Gamut's own language: the warm charcoal page, the glass of
// Today's photo slots and buttons (a soft diagonal sheen and a thin
// bright edge), ruler ticks, Space Mono readouts, and the staggered
// "rise in" entrance of the other screens. The chrome stays neutral on
// purpose: any color near the viewfinder would bias the eye while
// matching, so today's color dot is the only hue on screen.
import { StyleSheet, type ViewStyle } from 'react-native';
import { Easing, FadeInDown } from 'react-native-reanimated';

import { motionEasing, motionReduceMotion } from '../../constants/motion';
import { darkColors } from '../../constants/theme';

// The camera is always dark, whatever the app theme.
export const C = darkColors;
// Active states (zoom, dial marker, lock tag) use the app's warm
// off-white, never a hue.
export const ACTIVE = C.textPrimary;
// iPhone focus yellow, for the tap ring only: the one sign players
// recognise instantly as "focusing here".
export const FOCUS_YELLOW = '#F2D24A';

// Gamut's glass (components/GlassSurface.tsx), fixed to its dark-mode
// values so it looks the same even when the app is in light mode.
export const GLASS: ViewStyle = {
  borderWidth: StyleSheet.hairlineWidth,
  borderColor: 'rgba(255, 255, 255, 0.14)',
  borderCurve: 'continuous',
  overflow: 'hidden',
  experimental_backgroundImage: 'linear-gradient(to bottom right, rgba(255, 255, 255, 0.11), rgba(255, 255, 255, 0.025))',
};

// --- Motion ---
// A soft spring with a little overshoot: the "liquid" feel.
export const LIQUID = { damping: 13, stiffness: 170, mass: 0.9, reduceMotion: motionReduceMotion };
// The same, settling without overshoot, for things that must land exactly.
export const SETTLE = { damping: 22, stiffness: 190, mass: 0.9, reduceMotion: motionReduceMotion };
// The press-down half of a button: quick and firm.
export const PRESS_IN = { damping: 18, stiffness: 400, reduceMotion: motionReduceMotion };
// How a lens tap glides the zoom, like the iPhone camera.
export const ZOOM_TIMING = { duration: 450, easing: Easing.bezier(0.33, 0, 0.2, 1), reduceMotion: motionReduceMotion };

// The entrance used across Gamut (see enterRise in app/capture.tsx):
// each block rises a little and fades in, one after the other.
export function enterRise(delay: number) {
  return FadeInDown.duration(360).delay(delay).easing(motionEasing).reduceMotion(motionReduceMotion);
}

// --- Zoom ---
// The highest zoom offered, front and back (pinching stops here even if
// the phone could go further: past it the picture is mostly blur).
export const BACK_MAX_ZOOM = 10;
export const FRONT_MAX_ZOOM = 3;
export const ZOOM_BTN = 38;
export const ZOOM_GAP = 4;

// --- Brightness dial ---
export const TICK = 9; // pixels per 0.1 EV
export const PX_PER_EV = TICK * 10;

// --- Viewfinder and focus square ---
export const VF_RADIUS = 12;
// The shutter button's outer ring, also the height of the shutter row.
export const SHUTTER_SIZE = 76;
export const FOCUS_BOX = 104;
export const CORNER = 18;
export const LINE = 1;
export const DOT = 14;
// The white of the viewfinder's marks (the centre square's corners).
export const MARK = 'rgba(242,240,232,0.9)';
// How far out the corners start before they slide in and lock, like the
// autofocus brackets elsewhere in Gamut (components/FocusBrackets.tsx).
export const LOCK_SPREAD = 10;

// --- Flash ---
export type FlashMode = 'off' | 'on' | 'auto';
// Same order as the iPhone camera's flash menu.
export const FLASH_OPTIONS: { mode: FlashMode; label: string }[] = [
  { mode: 'auto', label: 'AUTO' },
  { mode: 'on', label: 'ON' },
  { mode: 'off', label: 'OFF' },
];
