import { type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

// Wraps everything below AppHeader on a tab screen.
//
// It used to fade that content in (opacity) each time the tab was opened
// from another tab. That fade is gone on purpose: Apple's Liquid Glass
// (the Start round button, the Friends cycle switch) switches itself off
// for good when anything containing it fades, so tab switches are now
// instant, exactly like Apple's own apps. Kept as a component so the tab
// screens and their layout stay unchanged. (The fade lived in
// hooks/useFadeIn.ts.)
export function TabFade({ children }: { children: ReactNode }) {
  return <View style={styles.fill}>{children}</View>;
}

const styles = StyleSheet.create({
  // Takes all the space below the header, exactly like the content it
  // wraps did before, so the layout at rest is unchanged.
  fill: {
    flex: 1,
  },
});
