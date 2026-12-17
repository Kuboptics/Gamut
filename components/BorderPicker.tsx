import { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useThemedStyles } from '../context/ThemeContext';
import { WINNER_BORDER_NAMES, WINNER_BORDERS, type WinnerBorderId } from '../lib/winnerBorders';
import { Avatar } from './Avatar';
import { PressableOpacity } from './PressableOpacity';
import { PrimaryButton } from './PrimaryButton';
import { CROWN_GOLD } from './WinnerBorder';

// The winner's border picker: your own photo wearing each of the five
// borders, side by side, so you choose by seeing them on you. Opened from
// the winner moment and from Settings > Winner's border.

const PREVIEW_SIZE = 84;
// Apple's glass switches itself off if it is on screen while its window
// fades in, so the Select button's glass forms in just after the fade.
const GLASS_AFTER_FADE_MS = 350;

type BorderPickerProps = {
  visible: boolean;
  // The border you wear now, selected when the picker opens.
  current: WinnerBorderId;
  // The cycle that was won (Spectrum shows its colors).
  wonCycle: number;
  name: string;
  url?: string;
  // Called with the chosen border when you tap "Select".
  onWear: (border: WinnerBorderId) => void;
  onClose: () => void;
};

export function BorderPicker({ visible, current, wonCycle, name, url, onWear, onClose }: BorderPickerProps) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose} statusBarTranslucent>
      {/* Mounted only while open, so it starts on your current border. */}
      {visible && (
        <BorderPickerPage
          current={current}
          wonCycle={wonCycle}
          name={name}
          url={url}
          onWear={onWear}
          onClose={onClose}
        />
      )}
    </Modal>
  );
}

// The picker's page on its own, so the winner moment can show it in its
// own window and go straight from the crown to the borders.
export function BorderPickerPage({
  current,
  wonCycle,
  name,
  url,
  onWear,
  onClose,
}: Omit<BorderPickerProps, 'visible'>) {
  const styles = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<WinnerBorderId>(current);

  return (
    <View style={[styles.screen, { paddingTop: insets.top + spacing.xl, paddingBottom: insets.bottom + spacing.xl }]}>
      <View style={styles.header}>
        <Text style={styles.title}>Your winner&apos;s border</Text>
        <Text style={styles.subtitle}>Around your photo for all of Cycle {wonCycle + 1}</Text>
      </View>

      <View style={styles.grid}>
        {WINNER_BORDERS.map((border) => {
          const isSelected = border === selected;
          return (
            <PressableOpacity
              key={border}
              onPress={() => setSelected(border)}
              accessibilityRole="button"
              accessibilityState={{ selected: isSelected }}
              accessibilityLabel={WINNER_BORDER_NAMES[border]}
              style={styles.option}
            >
              <Avatar name={name} size={PREVIEW_SIZE} url={url} border={{ id: border, wonCycle }} />
              <Text style={[styles.optionName, isSelected && styles.optionNameSelected]}>
                {WINNER_BORDER_NAMES[border]}
              </Text>
              {/* A small gold bar under the chosen one. */}
              <View style={[styles.selectedMark, isSelected && styles.selectedMarkOn]} />
            </PressableOpacity>
          );
        })}
      </View>

      <View style={styles.buttons}>
        <PrimaryButton
          label="Select"
          onPress={() => onWear(selected)}
          variant="glass"
          glassReady
          glassDelay={GLASS_AFTER_FADE_MS}
          glassFormIn
        />
        <PressableOpacity onPress={onClose} hitSlop={8} accessibilityRole="button" style={styles.cancel}>
          <Text style={styles.cancelText}>Cancel</Text>
        </PressableOpacity>
      </View>
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
      paddingHorizontal: spacing.xl,
      justifyContent: 'space-between',
    },
    header: {
      alignItems: 'center',
      gap: spacing.sm,
    },
    title: {
      ...fonts.primaryMedium,
      fontSize: 22,
      color: colors.textPrimary,
    },
    subtitle: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.textMuted,
      textAlign: 'center',
    },
    grid: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      justifyContent: 'center',
      rowGap: spacing.lg,
    },
    // Each option leaves room around the photo for the border's glow and
    // laurels, which reach outside the avatar.
    option: {
      width: '50%',
      alignItems: 'center',
      paddingTop: spacing.lg,
      gap: spacing.md,
    },
    optionName: {
      ...fonts.primary,
      fontSize: 14,
      color: colors.textMuted,
      marginTop: spacing.sm,
    },
    optionNameSelected: {
      ...fonts.primaryMedium,
      color: colors.textPrimary,
    },
    selectedMark: {
      width: 16,
      height: 2,
      borderRadius: 1,
      backgroundColor: 'transparent',
    },
    selectedMarkOn: {
      backgroundColor: CROWN_GOLD.base,
    },
    buttons: {
      alignItems: 'stretch',
      gap: spacing.sm,
    },
    cancel: {
      alignSelf: 'center',
      paddingVertical: spacing.md,
    },
    cancelText: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.textMuted,
    },
  });
