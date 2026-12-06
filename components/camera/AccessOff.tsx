import { Ionicons } from '@expo/vector-icons';
import { Linking, StyleSheet, Text, View } from 'react-native';

import { fonts } from '../../constants/theme';
import { SpringPress } from './Buttons';
import { C, GLASS } from './cameraStyle';

// Shown in place of the picture when camera access is off for Gamut: a
// calm note and a way straight to the iPhone's Settings.
export function AccessOff() {
  return (
    <View style={styles.wrap}>
      <View style={[GLASS, styles.icon]}>
        <Ionicons name="camera-outline" size={24} color={C.textPrimary} />
      </View>
      <Text style={styles.title}>Camera access is off</Text>
      <Text style={styles.body}>{"Turn it on in Settings to shoot today's frames with Gamut."}</Text>
      <SpringPress onPress={() => Linking.openSettings()} style={[GLASS, styles.button]} accessibilityLabel="Open Settings">
        <Text style={styles.buttonText}>Open Settings</Text>
      </SpringPress>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: C.surface,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 40,
    gap: 10,
  },
  icon: { width: 56, height: 56, borderRadius: 28, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
  title: { ...fonts.primaryMedium, fontSize: 20, color: C.textPrimary, textAlign: 'center' },
  body: { ...fonts.primary, fontSize: 15, lineHeight: 21, color: C.textMuted, textAlign: 'center' },
  button: { marginTop: 12, height: 44, paddingHorizontal: 22, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  buttonText: { ...fonts.primaryMedium, fontSize: 15, color: C.textPrimary },
});
