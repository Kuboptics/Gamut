import { useEffect } from 'react';
import { StyleSheet, Text, TextInput, View, type TextInputProps, type TextStyle } from 'react-native';
import Animated, { Easing, useAnimatedProps, useSharedValue, withDelay, withTiming } from 'react-native-reanimated';

// A number counting up from 0 and easing into its final value, the same
// count-up as the round's score on the result screen (app/summary.tsx).
//
// The difference is where it runs. The result screen changes React state
// every frame, which is fine there. During the winner moment's confetti
// those per-frame React redraws cost frames, so here the number is counted
// on the animation thread and written straight into the text (the trick
// the camera's exposure readout uses, components/camera/ExposureDial.tsx).

const AnimatedTextInput = Animated.createAnimatedComponent(TextInput);

// "1117" to "1,117", on the animation thread.
export function withThousands(value: number): string {
  'worklet';
  const digits = String(Math.round(value));
  let result = '';
  for (let index = 0; index < digits.length; index++) {
    if (index > 0 && (digits.length - index) % 3 === 0) result += ',';
    result += digits[index];
  }
  return result;
}

type CountUpNumberProps = {
  value: number;
  style: TextStyle;
  delayMs: number;
  durationMs: number;
  // Reduce Motion: show the final number at once.
  instant: boolean;
};

export function CountUpNumber({ value, style, delayMs, durationMs, instant }: CountUpNumberProps) {
  const target = Math.max(0, Math.round(value));
  const shown = useSharedValue(instant ? target : 0);
  useEffect(() => {
    if (instant) {
      shown.value = target;
      return;
    }
    shown.value = 0;
    shown.value = withDelay(delayMs, withTiming(target, { duration: durationMs, easing: Easing.out(Easing.cubic) }));
  }, [instant, target, delayMs, durationMs, shown]);

  const textProps = useAnimatedProps(() => {
    const text = withThousands(shown.value);
    return { text, defaultValue: text } as unknown as TextInputProps;
  });

  const finalText = withThousands(target);
  return (
    <View accessible accessibilityLabel={finalText}>
      {/* Invisible final number: gives the box its final width, so the
          layout never shifts while counting. */}
      <Text style={[style, styles.digits, styles.hidden]} allowFontScaling={false}>
        {finalText}
      </Text>
      <AnimatedTextInput
        editable={false}
        pointerEvents="none"
        allowFontScaling={false}
        defaultValue={instant ? finalText : '0'}
        animatedProps={textProps}
        style={[style, styles.digits, styles.input]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  // Same-width digits, so the number doesn't wobble while counting.
  digits: {
    fontVariant: ['tabular-nums'],
  },
  hidden: {
    opacity: 0,
  },
  input: {
    ...StyleSheet.absoluteFillObject,
    padding: 0,
    margin: 0,
    textAlign: 'right',
  },
});
