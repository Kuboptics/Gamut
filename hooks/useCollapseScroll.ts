import { useCallback, useMemo, useRef } from 'react';
import type { LayoutChangeEvent } from 'react-native';
import Animated, {
  Easing,
  scrollTo,
  useAnimatedRef,
  useDerivedValue,
  useScrollViewOffset,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { motionReduceMotion } from '../constants/motion';

// How long a card takes to fold closed, and the curve it follows. The
// card's shrinking and the page's glide share both, so they move as one.
export const COLLAPSE_MS = 420;
export const COLLAPSE_EASING = Easing.inOut(Easing.cubic);

// What a CollapsibleCard needs from the page it sits in.
export type CollapseScroll = {
  // Call at the moment a card starts folding `removedHeight` points of
  // content away (over COLLAPSE_MS, on COLLAPSE_EASING). If the page is
  // scrolled further down than it can be once that content is gone, it
  // glides up alongside, so it never has to jump.
  glideForCollapse: (removedHeight: number) => void;
};

// Why this exists: when an open card closes, the page gets shorter. If
// the reader had scrolled down into the card, iOS has to pull the page
// up to stay inside the shorter page, which looks like a glitch. This
// glides the page up in step with the card folding, always a little
// ahead of where iOS would have to pull it, so nothing jumps.
//
// Spread `scrollProps` onto the screen's Animated.ScrollView, and pass
// `collapseScroll` to each CollapsibleCard inside it.
export function useCollapseScroll() {
  const ref = useAnimatedRef<Animated.ScrollView>();
  const offset = useScrollViewOffset(ref);
  // The scroll view's own height and the height of everything inside
  // it, kept up to date as they change.
  const viewportHeight = useRef(0);
  const contentHeight = useRef(0);

  // The glide: from one offset to another as `progress` goes 0 to 1.
  // While no glide is running, progress is -1 and the page is left
  // alone, so it never fights the reader's own scrolling.
  const from = useSharedValue(0);
  const to = useSharedValue(0);
  const progress = useSharedValue(-1);
  useDerivedValue(() => {
    if (progress.value < 0) return;
    scrollTo(ref, 0, from.value + (to.value - from.value) * progress.value, false);
  });

  const glideForCollapse = useCallback(
    (removedHeight: number) => {
      const current = offset.value;
      // The furthest the page can be scrolled once the content is gone.
      const furthest = Math.max(0, contentHeight.current - removedHeight - viewportHeight.current);
      if (current <= furthest + 0.5) return;
      from.value = current;
      to.value = furthest;
      progress.value = 0;
      progress.value = withTiming(1, { duration: COLLAPSE_MS, easing: COLLAPSE_EASING, reduceMotion: motionReduceMotion }, () => {
        progress.value = -1;
      });
    },
    [offset, from, to, progress]
  );

  const scrollProps = useMemo(
    () => ({
      ref,
      scrollEventThrottle: 16,
      onLayout: (event: LayoutChangeEvent) => {
        viewportHeight.current = event.nativeEvent.layout.height;
      },
      onContentSizeChange: (_width: number, height: number) => {
        contentHeight.current = height;
      },
    }),
    [ref]
  );

  const collapseScroll = useMemo<CollapseScroll>(() => ({ glideForCollapse }), [glideForCollapse]);

  return { scrollProps, collapseScroll };
}
