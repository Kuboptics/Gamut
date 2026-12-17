import { useState } from 'react';
import { Modal, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts, spacing, type ThemeColors } from '../constants/theme';
import { useThemedStyles } from '../context/ThemeContext';
import { useModalContent } from '../hooks/useModalContent';
import { getDailyTarget } from '../lib/dailyColor';
import { WINNER_BORDER_NAMES, WINNER_BORDERS, type WinnerBorderId } from '../lib/winnerBorders';
import { AmbientBackground } from './AmbientBackground';
import { Avatar } from './Avatar';
import { PressableOpacity } from './PressableOpacity';
import { PrimaryButton } from './PrimaryButton';
import { WINNER_BORDER_PAD_RATIO } from './WinnerBorder';

// The winner's border picker: your own photo wearing each of the four
// borders, side by side, so you choose by seeing them on you. Opened from
// the winner moment and from Settings > Winner's border.
//
// It is Apple's own page sheet: it slides up over the screen behind it,
// which steps back, and a swipe down closes it. Nothing fades, so the
// Select button's glass is there from the very first frame.

const PREVIEW_SIZE = 84;
// How far the borders reach outside the photo, plus a little air.
const BORDER_ROOM = Math.round(PREVIEW_SIZE * WINNER_BORDER_PAD_RATIO) + spacing.xs;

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
  // Called when you tap Cancel or swipe the sheet down.
  onClose: () => void;
  // Called once the sheet has finished sliding away.
  onDismissed?: () => void;
};

export function BorderPicker({
  visible,
  current,
  wonCycle,
  name,
  url,
  onWear,
  onClose,
  onDismissed,
}: BorderPickerProps) {
  // Drawn from opening until it has slid away, so it starts on your
  // current border and never slides down empty.
  const { shown, onDismiss } = useModalContent(visible);
  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      allowSwipeDismissal
      onRequestClose={onClose}
      onDismiss={() => {
        onDismiss();
        onDismissed?.();
      }}
    >
      {shown && (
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

// What the sheet shows.
function BorderPickerPage({
  current,
  wonCycle,
  name,
  url,
  onWear,
  onClose,
}: Omit<BorderPickerProps, 'visible' | 'onDismissed'>) {
  const styles = useThemedStyles(makeStyles);
  // The sheet starts below the status bar, so only the bottom (the home
  // indicator) needs room kept clear.
  const insets = useSafeAreaInsets();
  const [selected, setSelected] = useState<WinnerBorderId>(current);

  return (
    <View style={[styles.screen, { paddingBottom: insets.bottom + spacing.xl }]}>
      {/* The day's color as soft light behind the sheet, as on every screen. */}
      <AmbientBackground hex={getDailyTarget().hex} />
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
              {/* The chosen one sits on a soft tile, the same highlight as
                  your own row on the leaderboard. */}
              <View style={[styles.tile, isSelected && styles.tileSelected]}>
                <Avatar name={name} size={PREVIEW_SIZE} url={url} border={{ id: border, wonCycle }} />
                <Text style={[styles.optionName, isSelected && styles.optionNameSelected]}>
                  {WINNER_BORDER_NAMES[border]}
                </Text>
              </View>
            </PressableOpacity>
          );
        })}
      </View>

      <View style={styles.buttons}>
        <PrimaryButton label="Select" onPress={() => onWear(selected)} variant="glass" />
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
      paddingTop: spacing.xxl,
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
    },
    option: {
      width: '50%',
      padding: spacing.xs,
    },
    // Each tile leaves room above the photo for the border's glow and
    // laurels, which reach outside the avatar.
    tile: {
      alignItems: 'center',
      paddingTop: BORDER_ROOM,
      paddingBottom: spacing.md,
      gap: spacing.md,
      borderRadius: 16,
      borderCurve: 'continuous',
    },
    tileSelected: {
      backgroundColor: colors.textPrimary + '12',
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
