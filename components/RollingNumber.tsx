import { useEffect } from 'react';
import { StyleSheet, Text, View, type TextStyle } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

// A number that rolls into place digit by digit, like the wheels of a
// mechanical counter (an instrument readout, in Gamut's spirit).
//
// Why not just count up with React state? Changing text 60 times a second
// makes React redraw every frame, and during a busy animation (the winner
// moment's confetti) those redraws cost frames. Here every digit is a
// tall strip of numbers that only slides up and down, which the phone's
// graphics chip does on its own: nothing is redrawn while it rolls.

// Each strip holds 0 to 9 twice, so a digit can spin once fully and still
// land on its value (it travels from 0 to value + 10).
const STRIP = Array.from({ length: 20 }, (_, index) => String(index % 10));

type RollingNumberProps = {
  value: number;
  // Text style of the digits. Must include fontSize and lineHeight: the
  // lineHeight is the height of the window each digit rolls behind.
  style: TextStyle & { lineHeight: number };
  // When to start rolling, and how long the last digit takes to land.
  delayMs: number;
  durationMs: number;
  // Reduce Motion: show the number at once.
  instant: boolean;
};

export function RollingNumber({ value, style, delayMs, durationMs, instant }: RollingNumberProps) {
  const text = Math.max(0, Math.round(value)).toLocaleString('en-US');
  const digitCount = text.replace(/\D/g, '').length;
  let digitIndex = 0;
  return (
    <View style={styles.row} accessible accessibilityLabel={text}>
      {text.split('').map((character, position) => {
        if (!/\d/.test(character)) {
          // The thousands comma stays still.
          return (
            <Text key={position} style={[style, styles.digitText]} allowFontScaling={false}>
              {character}
            </Text>
          );
        }
        const index = digitIndex++;
        return (
          <Digit
            key={position}
            digit={Number(character)}
            style={style}
            // Left digits land first, the last digit last, like a count-up.
            delayMs={delayMs}
            durationMs={durationMs * (0.6 + (0.4 * (index + 1)) / digitCount)}
            instant={instant}
          />
        );
      })}
    </View>
  );
}

function Digit({
  digit,
  style,
  delayMs,
  durationMs,
  instant,
}: {
  digit: number;
  style: TextStyle & { lineHeight: number };
  delayMs: number;
  durationMs: number;
  instant: boolean;
}) {
  const target = digit + 10;
  const travel = useSharedValue(instant ? target : 0);
  useEffect(() => {
    if (instant) {
      travel.value = target;
      return;
    }
    travel.value = 0;
    travel.value = withDelay(delayMs, withTiming(target, { duration: durationMs, easing: Easing.out(Easing.cubic) }));
  }, [instant, target, delayMs, durationMs, travel]);
  const stripStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -travel.value * style.lineHeight }] }));
  return (
    <View style={{ height: style.lineHeight, overflow: 'hidden' }}>
      <Animated.View style={stripStyle}>
        {STRIP.map((label, index) => (
          <Text key={index} style={[style, styles.digitText]} allowFontScaling={false}>
            {label}
          </Text>
        ))}
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  // Every digit the same width, so the number doesn't wobble as it rolls.
  digitText: {
    fontVariant: ['tabular-nums'],
  },
});
