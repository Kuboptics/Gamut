// The "monochrome instrument" design system from CLAUDE.md. Everything on
// screen is black/white/grey except the game's own colors (target, shot,
// score) — those are the only place hues are allowed to appear.
//
// Theme foundation: darkColors is today's palette, byte-for-byte
// unchanged. lightColors is its light counterpart, same keys, checked
// against WCAG AA (4.5:1) for every text color — see the one adjustment
// noted below. `colors` keeps pointing at darkColors so the 33 existing
// files that import it directly keep rendering exactly as before; they
// migrate to context/ThemeContext.tsx's useTheme() in a later step, not
// this one.
export type ThemeColors = typeof darkColors;

export const darkColors = {
  // Afterlight palette: a warm charcoal ramp (slight brown cast, never
  // blue), with warm off-white text. The day's color adds atmosphere on
  // top through components/AmbientBackground.tsx, never through these.
  background: '#10100E',
  surface: '#191916',
  border: '#2E2D29',
  secondarySurface: '#24231F',
  textPrimary: '#F2F0E8',
  textMuted: '#B9B5AA',
  // Used extremely sparingly, only for live/alert states like the countdown dot.
  signal: '#D71921',
  // A deliberate, narrow exception to the single-signal-color rule
  // above: small per-photo/per-round PASS indicators (currently the
  // Today completed state and the day-detail view), paired with
  // `signal` red for FAIL.
  positive: '#3FA34D',
  // Another narrow, deliberate exception, same footing as `positive`:
  // the Progress tab's flame icon. A warm red-orange in the same family
  // as `signal` (not a random hue) so the one always-colored tab bar
  // icon still reads as on-brand.
  flame: '#E8481A',
  // The friends leaderboard's top-3 medal set — deliberately muted,
  // desaturated metals (not bright arcade gold/silver/bronze), so the
  // podium reads as restrained instrument detail rather than a game
  // trophy. Rank #1 uses medalGold in place of `signal` red.
  medalGold: '#B3944F',
  medalSilver: '#9CA3AA',
  medalBronze: '#8C6A4E',
  // The four badge tiers (Diamond, Gold, Silver, Bronze): the all-time
  // gem on the friend profile and the colored dots in the Progress tab's
  // "How points work" ladder. A separate, brighter set from the medal*
  // rank colors above. These are used as text/icon colors, so light mode
  // below has its own darker values that clear 4.5:1 on light surfaces.
  tierDiamond: '#5CD5E0',
  tierGold: '#E0A24E',
  tierSilver: '#B8BEC6',
  tierBronze: '#C77B4A',
  // Another narrow, deliberate exception: a muted blue reserved for
  // genuine hyperlinks out of the app (currently just Settings' Privacy
  // Policy row), so a tappable web link still reads with its familiar
  // blue-and-underline convention rather than blending into plain text.
  link: '#6db3f2',
  // The grey of skeleton loading boxes (components/PlaceholderBar.tsx).
  // Same value as secondarySurface in dark mode. Light mode uses the
  // border value instead, because secondarySurface's #ECE9E3 nearly
  // vanishes on a tinted near-white panel once the box pulses down.
  placeholder: '#24231F',
};

// Light counterpart to darkColors above, same keys and same narrow
// exceptions (signal/positive/flame/medal*/link stay the same hues in
// both modes — only the neutral chrome flips). Every text color
// (textPrimary, textMuted, signal, positive, link) was checked at
// 4.5:1 (WCAG AA) against both background and surface below.
// textMuted, signal, positive and link are also a shade darker than
// they'd need to be for those two, so they keep 4.5:1 on the day-tinted
// light panels too (see getDailyAccent in lib/dailyColor.ts), where
// blue-tinted panels are the darkest case.
export const lightColors: ThemeColors = {
  background: '#F3F0E8',
  surface: '#FFFFFF',
  border: '#DDD8CC',
  secondarySurface: '#E9E5DA',
  textPrimary: '#191916',
  textMuted: '#57554F',
  signal: '#CE1820',
  // Adjusted from the proposed #2E8B3E, which failed 4.5:1 as text on
  // both light surfaces (3.88:1 on background, 4.30:1 on surface).
  // Darkened only (same hue ~130°, same saturation, lower lightness)
  // until it cleared 4.5:1 against the worse of the two — now 4.52:1 on
  // background, 5.01:1 on surface. Then darkened one small step more
  // (#2A7F39 to #277736) for the day-tinted panels, see above.
  positive: '#277736',
  flame: '#E8481A',
  medalGold: '#B3944F',
  medalSilver: '#9CA3AA',
  medalBronze: '#8C6A4E',
  // Same hues as the dark tier colors, darkened until each clears 4.5:1
  // against both light surfaces.
  tierDiamond: '#197B84',
  tierGold: '#9A641B',
  tierSilver: '#66707E',
  tierBronze: '#A35E32',
  link: '#196ABB',
  // Same value as `border` above — see darkColors.placeholder for why.
  placeholder: '#DDD8CC',
};

// Still today's palette, unchanged in shape or behavior — every current
// caller keeps resolving to darkColors exactly as before. Migrating a
// file to the resolved theme instead of this static export is a
// separate, later step.
export const colors: ThemeColors = darkColors;

// RN needs fontFamily and fontWeight as separate style properties, so
// each entry here is a small style fragment — spread it (`...fonts.x`)
// into a StyleSheet.create block rather than assigning it straight to
// fontFamily.
// `as const` below keeps each fontWeight a specific literal ('400' etc.)
// instead of widening to the general `string` type — React Native's
// fontWeight style prop only accepts specific literals like '400', not
// any string, so this is required for the spreads below to type-check.
export const fonts = {
  // Inter, the interface family: labels, body copy, buttons, list rows.
  // Each weight is its own font file, so the family name picks the
  // weight and fontWeight stays '400' (iOS would otherwise look for a
  // bolder face that isn't registered and fall back to the system font).
  primary: { fontFamily: 'Inter_400Regular', fontWeight: '400' } as const,
  primaryMedium: { fontFamily: 'Inter_500Medium', fontWeight: '400' } as const,
  primarySemiBold: { fontFamily: 'Inter_600SemiBold', fontWeight: '400' } as const,
  primaryBold: { fontFamily: 'Inter_600SemiBold', fontWeight: '400' } as const,
  // Screen titles and other hero text. Hierarchy comes from size, not a
  // heavier weight.
  display: { fontFamily: 'Inter_600SemiBold', fontWeight: '400' } as const,
  // Big thin numbers, like the round score (78 /100).
  light: { fontFamily: 'Inter_300Light', fontWeight: '400' } as const,
  // Space Mono: hex codes, timestamps, frame numbers and other metadata,
  // the app's camera-readout voice.
  mono: { fontFamily: 'SpaceMono_400Regular', fontWeight: '400' } as const,
  // Fugaz One — the Gamut wordmark in the shared header (see
  // components/AppHeader.tsx's wordmarkTitle style) and the leaderboard's
  // rank numerals (see app/(tabs)/friends.tsx's rank style).
  wordmark: { fontFamily: 'FugazOne_400Regular', fontWeight: '400' } as const,
};

// The two data readouts — the target hex code and the daily drop
// countdown — don't get a third font. They're `primarySemiBold` (system
// font) with tabular figures, via the ReadoutText component, so digits
// stay precise and legible instead of decorative.

// A small, consistent radius scale for "instrument chrome" — panels and
// buttons. Photographic content (swatches, photo thumbnails) stays
// hard-edged (no radius) per CLAUDE.md's "hard-edged, minimal radius"
// rule; this is the deliberate, minimal exception for the chrome around
// it, so control surfaces read as tactile rather than sharp-cut.
export const radius = {
  sm: 4,
  md: 10,
};

// A consistent spacing scale. Every gap, padding, and margin in the app
// should come from here rather than an arbitrary number, so spacing
// reads as deliberate instead of ad hoc.
export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
  xxxl: 48,
};

// Approx iOS native tab bar height above the home indicator — tune on
// device. Added on top of useSafeAreaInsets().bottom (the home-indicator
// inset alone) so content clears the translucent NativeTabs bar too.
export const TAB_BAR_CLEARANCE = 52;

// Type scale: real size contrast between the different roles text plays
// on screen, from the huge Result score down to small caption labels.
export const typeScale = {
  display: 96, // the Result score
  specimen: 28, // hex value under the big Today target swatch
  value: 20, // hex value under the small Result swatches, countdown digits
  button: 17, // button label text
  // Small caption labels, in sentence case. 13 rather than the old 11,
  // since they are no longer uppercase with wide letter spacing, which
  // made 11 look bigger than it was.
  label: 13,
};
