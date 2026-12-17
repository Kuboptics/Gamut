// The "monochrome instrument" design system from CLAUDE.md. Everything on
// screen is black/white/grey except the game's own colors (target, shot,
// score) — those are the only place hues are allowed to appear.
//
// The app has one palette, darkColors (a light theme existed until
// 2026-12-17). `colors` below is the same palette, for files that import
// it directly instead of using context/ThemeContext.tsx's useTheme().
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
  // rank colors above.
  tierDiamond: '#5CD5E0',
  tierGold: '#E0A24E',
  tierSilver: '#B8BEC6',
  // Bronze is a dull, brownish, slightly sorry metal (and its medal is
  // rusty, components/Medal.tsx), so it never reads as Gold.
  tierBronze: '#8A6646',
  // Another narrow, deliberate exception: a muted blue reserved for
  // genuine hyperlinks out of the app (currently just Settings' Privacy
  // Policy row), so a tappable web link still reads with its familiar
  // blue-and-underline convention rather than blending into plain text.
  link: '#6db3f2',
  // The grey of skeleton loading boxes (components/PlaceholderBar.tsx).
  placeholder: '#24231F',
};

// The same palette, for files that import it directly.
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
