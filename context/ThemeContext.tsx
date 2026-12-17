// The app's colors. Gamut has one look, the dark "monochrome instrument"
// from CLAUDE.md: there used to be a light theme too, removed on
// 2026-12-17 because the app was designed for the dark one.
//
// The hooks below stay so every screen keeps reading its colors the same
// way (useTheme().colors, useThemedStyles(makeStyles)).

import { useMemo } from 'react';
import { Appearance, StyleSheet } from 'react-native';

import { darkColors, type ThemeColors } from '../constants/theme';

// Tells iOS the app is dark, so its own native parts (the tab bar, the
// keyboard, alerts) are dark too, even on a phone set to light mode.
// app.json still says "automatic" (changing it needs a new App Store
// build), so this call is what keeps them dark. Runs once, when the app
// loads this file. Wrapped in try/catch so a platform quirk can never
// crash the app.
try {
  Appearance.setColorScheme('dark');
} catch {
  // Best-effort only.
}

const THEME = { colors: darkColors };

export function useTheme(): { colors: ThemeColors } {
  return THEME;
}

// Builds a StyleSheet from the app's colors, once per `makeStyles`:
//
//   const makeStyles = (colors: ThemeColors) => StyleSheet.create({
//     container: { backgroundColor: colors.background },
//   });
//
//   function MyScreen() {
//     const styles = useThemedStyles(makeStyles);
//     return <View style={styles.container} />;
//   }
//
// `makeStyles` should be a plain function declared once at module scope
// (as above), not created inline inside the component on every render.
export function useThemedStyles<T extends StyleSheet.NamedStyles<T>>(makeStyles: (colors: ThemeColors) => T): T {
  return useMemo(() => makeStyles(darkColors), [makeStyles]);
}
