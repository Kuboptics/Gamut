import { useEffect, useRef, useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { useFrameCallback, useSharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { fonts } from '../constants/theme';
import { isServedFromDevServer } from '../lib/devServer';

type FpsMeterProps = {
  // The part of the round on screen right now (for example "developing"
  // or "reveal"), so the worst values are kept separately for each.
  phase: string;
};

type Sample = { ui: number; js: number; uiGap: number; jsGap: number };

// How often the readout updates.
const SAMPLE_MS = 500;

// A development-only performance meter, so performance is measured on the
// real phone instead of guessed. For both threads:
// - UI: the thread that draws, where Reanimated animations run.
// - JS: the thread that runs the app's logic and React renders.
// it shows frames per second (120 is perfect on a ProMotion iPhone, 60 on
// others) and the longest single frame in milliseconds (8 is perfect at
// 120 Hz; anything over about 34 is a hitch you can see, even when the
// average frame rate looks fine). Worst values are kept per phase.
// Rendered only when the app runs from the dev server (lib/devServer.ts),
// never for players.
export function FpsMeter({ phase }: FpsMeterProps) {
  if (!isServedFromDevServer()) return null;
  return <FpsMeterReadout phase={phase} />;
}

function FpsMeterReadout({ phase }: FpsMeterProps) {
  const insets = useSafeAreaInsets();
  const uiFrames = useSharedValue(0);
  const uiMaxGap = useSharedValue(0);
  const jsFramesRef = useRef(0);
  const jsMaxGapRef = useRef(0);
  const phaseRef = useRef(phase);
  phaseRef.current = phase;
  const worstRef = useRef<Record<string, Sample>>({});
  const [now, setNow] = useState<Sample>({ ui: 0, js: 0, uiGap: 0, jsGap: 0 });
  const [worst, setWorst] = useState<Record<string, Sample>>({});

  // UI thread: count frames and remember the longest gap between two.
  useFrameCallback((frame) => {
    uiFrames.value += 1;
    const gap = frame.timeSincePreviousFrame ?? 0;
    if (gap > uiMaxGap.value) uiMaxGap.value = gap;
  });

  // JS thread: the same, with requestAnimationFrame.
  useEffect(() => {
    let frameId: number;
    let previous: number | null = null;
    function tick(timestamp: number) {
      jsFramesRef.current += 1;
      if (previous !== null) jsMaxGapRef.current = Math.max(jsMaxGapRef.current, timestamp - previous);
      previous = timestamp;
      frameId = requestAnimationFrame(tick);
    }
    frameId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(frameId);
  }, []);

  // Every SAMPLE_MS, turn the counts into frames per second (using the
  // real elapsed time, since a busy JS thread can make this timer late),
  // read the longest gaps, and reset them for the next window.
  useEffect(() => {
    let lastTime = Date.now();
    let lastUi = uiFrames.value;
    let lastJs = jsFramesRef.current;
    const interval = setInterval(() => {
      const time = Date.now();
      const seconds = (time - lastTime) / 1000;
      const sample: Sample = {
        ui: Math.round((uiFrames.value - lastUi) / seconds),
        js: Math.round((jsFramesRef.current - lastJs) / seconds),
        uiGap: Math.round(uiMaxGap.value),
        jsGap: Math.round(jsMaxGapRef.current),
      };
      lastTime = time;
      lastUi = uiFrames.value;
      lastJs = jsFramesRef.current;
      uiMaxGap.value = 0;
      jsMaxGapRef.current = 0;
      setNow(sample);
      const key = phaseRef.current;
      const previous = worstRef.current[key];
      worstRef.current = {
        ...worstRef.current,
        [key]: previous
          ? {
              ui: Math.min(previous.ui, sample.ui),
              js: Math.min(previous.js, sample.js),
              uiGap: Math.max(previous.uiGap, sample.uiGap),
              jsGap: Math.max(previous.jsGap, sample.jsGap),
            }
          : sample,
      };
      setWorst(worstRef.current);
    }, SAMPLE_MS);
    return () => clearInterval(interval);
  }, [uiFrames, uiMaxGap]);

  return (
    <View style={[styles.box, { top: insets.top + 4 }]} pointerEvents="none">
      <Text style={styles.text}>
        now UI {now.ui}/{now.uiGap}ms JS {now.js}/{now.jsGap}ms [{phase}]
      </Text>
      {Object.entries(worst).map(([key, value]) => (
        <Text key={key} style={styles.text}>
          {key}: UI {value.ui}/{value.uiGap}ms JS {value.js}/{value.jsGap}ms
        </Text>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    position: 'absolute',
    left: 8,
    backgroundColor: 'rgba(0, 0, 0, 0.75)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 4,
  },
  text: {
    ...fonts.mono,
    fontSize: 11,
    color: '#7CFC8A',
  },
});
