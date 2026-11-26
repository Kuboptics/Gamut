import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';

import { useTheme } from '../../context/ThemeContext';
import { CountdownProvider } from '../../lib/CountdownContext';

// Web-only stand-in for _layout.tsx, used by the local web preview. The
// iOS app uses NativeTabs (the system tab bar), which on web renders as a
// strip across the top of the screen and covers the header. This draws a
// plain bottom tab bar instead, so the preview looks like the phone. Metro
// only picks this file when bundling for web; the iOS app never loads it.
type IconName = keyof typeof Ionicons.glyphMap;

const TAB_ICONS: Record<string, IconName> = {
  index: 'camera',
  progress: 'calendar-outline',
  friends: 'people',
  settings: 'settings-sharp',
};

export default function TabsLayoutWeb() {
  const { colors } = useTheme();

  return (
    <CountdownProvider>
      <Tabs
        screenOptions={({ route }) => ({
          headerShown: false,
          tabBarActiveTintColor: colors.textPrimary,
          tabBarInactiveTintColor: colors.textMuted,
          tabBarStyle: {
            position: 'absolute',
            backgroundColor: colors.surface,
            borderTopColor: colors.border,
          },
          tabBarIcon: ({ color, size }) => <Ionicons name={TAB_ICONS[route.name]} size={size} color={color} />,
        })}
      >
        <Tabs.Screen name="index" options={{ title: 'Today' }} />
        <Tabs.Screen name="progress" options={{ title: 'Progress' }} />
        <Tabs.Screen name="friends" options={{ title: 'Friends' }} />
        <Tabs.Screen name="settings" options={{ title: 'Settings' }} />
      </Tabs>
    </CountdownProvider>
  );
}
