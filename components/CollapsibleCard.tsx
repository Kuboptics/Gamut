import { Ionicons } from '@expo/vector-icons';
import { useRef, useState, type ReactNode } from 'react';
import { StyleSheet, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { motionDuration, motionEasing, motionReduceMotion } from '../constants/motion';
import { fonts, spacing } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import { COLLAPSE_EASING, COLLAPSE_MS, type CollapseScroll } from '../hooks/useCollapseScroll';
import { useReducedMotion } from '../hooks/useReducedMotion';
import { HeroText } from './HeroText';
import { GlassSurface } from './GlassSurface';
import { PressableOpacity } from './PressableOpacity';

type CollapsibleCardProps = {
  title: string;
  children: ReactNode;
  // Closed unless a screen asks otherwise. Never saved: every time the
  // screen opens, the card starts in this state again.
  defaultOpen?: boolean;
  // Called with the new state each time the header is tapped, for a
  // screen that needs to react (for example, dismissing the keyboard
  // when the card closes).
  onOpenChange?: (open: boolean) => void;
  // From the screen's useCollapseScroll (see hooks/useCollapseScroll.ts).
  // When given, the page glides up as the card folds, instead of
  // jumping.
  collapseScroll?: CollapseScroll;
};

// The title may grow a little with the iPhone's text-size setting, but
// not so much that it crowds the chevron.
const TITLE_MAX_FONT_SCALE = 1.2;

// A card that shows only its title until tapped, then opens to show its
// content. Used for the "How points work" card on Progress and the
// "How it works" card on Settings.
//
// The card is tinted with today's color, like the other cards on those
// screens. The whole header row (title on the left, chevron on the
// right) is one tap target, at least 44pt tall.
export function CollapsibleCard({
  title,
  children,
  defaultOpen = false,
  onOpenChange,
  collapseScroll,
}: CollapsibleCardProps) {
  const { colors } = useTheme();
  const reducedMotion = useReducedMotion();
  const [open, setOpen] = useState(defaultOpen);
  // True while the card is folding closed: the chevron has already
  // flipped and the content is shrinking away.
  const [closing, setClosing] = useState(false);
  // The open content's full height, measured as it lays out, so the fold
  // knows where to start and the page knows how much shorter it gets.
  const contentHeight = useRef(0);
  const openHeight = useSharedValue(0);
  // How far the fold has gone: -1 while the card is simply open (the
  // content takes its natural height), then 0 to 1 as it folds.
  const fold = useSharedValue(-1);
  const foldStyle = useAnimatedStyle(() => {
    if (fold.value < 0) return { opacity: 1 };
    return {
      // The content's box shrinks to nothing, so the card itself gets
      // shorter frame by frame and everything below follows it up.
      height: openHeight.value * (1 - fold.value),
      // The text fades a little ahead of the fold, so it's gone before
      // it gets cut by the shrinking box.
      opacity: Math.max(0, 1 - fold.value * 1.6),
    };
  });

  function finishClosing() {
    setOpen(false);
    setClosing(false);
  }

  function handleToggle() {
    if (closing) return;
    const nextOpen = !open;
    onOpenChange?.(nextOpen);
    if (nextOpen) {
      fold.value = -1;
      setOpen(true);
      return;
    }
    // Fold the content away, and let the page glide up in step with it
    // (same length, same curve). The content is only removed once it has
    // already shrunk to nothing, so its removal changes nothing on screen.
    setClosing(true);
    openHeight.value = contentHeight.current;
    fold.value = 0;
    fold.value = withTiming(1, { duration: COLLAPSE_MS, easing: COLLAPSE_EASING, reduceMotion: motionReduceMotion }, () => {
      runOnJS(finishClosing)();
    });
    collapseScroll?.glideForCollapse(contentHeight.current);
  }

  function handleContentLayout(event: LayoutChangeEvent) {
    // Only the natural height counts: while folding, the box reports its
    // shrinking height, which must not become the starting point.
    if (!closing) contentHeight.current = event.nativeEvent.layout.height;
  }

  const showsOpen = open && !closing;

  return (
    <GlassSurface radius={20} style={styles.panel}>
      <PressableOpacity
        style={styles.header}
        onPress={handleToggle}
        accessibilityRole="button"
        accessibilityState={{ expanded: showsOpen }}
        accessibilityLabel={title}
      >
        <CardTitle>{title}</CardTitle>
        <Ionicons name={showsOpen ? 'chevron-up' : 'chevron-down'} size={16} color={colors.textMuted} />
      </PressableOpacity>

      {/* Not rendered at all while closed, so it takes no space. When it
          opens it fades in, the same short timing the rest of the app
          uses, or appears instantly when Reduce Motion is on. Closing
          folds it away: the box shrinks to nothing while the text fades,
          and the page glides up alongside when the screen passes
          collapseScroll. The outer box has no padding, margin or border of
          its own, so it can shrink all the way to zero. */}
      {open && (
        <Animated.View style={[styles.fold, foldStyle]} onLayout={handleContentLayout}>
          <Animated.View
            style={styles.content}
            entering={reducedMotion ? undefined : FadeIn.duration(motionDuration.base).easing(motionEasing)}
          >
            {children}
          </Animated.View>
        </Animated.View>
      )}
    </GlassSurface>
  );
}

// The card's title text: the bold system face (HeroText) at
// typeScale.value. Exported, together with the layout styles below, so a
// non-collapsing card with a title row (Settings' Appearance) uses the
// exact same style instead of a copy.
export function CardTitle({ children }: { children: ReactNode }) {
  return (
    <HeroText style={styles.title} maxFontSizeMultiplier={TITLE_MAX_FONT_SCALE}>
      {children}
    </HeroText>
  );
}

// No theme colors in here (the chevron's color is set inline), so these
// styles don't need to follow the light/dark switch.
const styles = StyleSheet.create({
  // Layout only: the glass, edge and radius come from GlassSurface. The
  // side margin matches the Afterlight page margin (22).
  panel: {
    marginHorizontal: 22,
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.lg,
  },
  // Title on the left, chevron on the right. The whole row is the tap
  // target, at least 44pt tall.
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 44,
  },
  // Inter medium, the size of a section heading.
  title: {
    ...fonts.primaryMedium,
    fontSize: 17,
  },
  // The card's content, with a little room under the header row and the
  // same space between each block the screen puts inside it.
  // A clear gap under the title row, and the same 24 between each block
  // inside, so the open card reads as a title above its content.
  content: {
    paddingTop: spacing.lg,
    marginTop: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: 'rgba(127, 127, 127, 0.25)',
    gap: spacing.xl,
  },
  // The box that folds: clips its content as it shrinks.
  fold: {
    overflow: 'hidden',
  },
});

// The card's panel padding and title-row layout, for a screen building a
// card that should match this one (see CardTitle above).
export const cardLayoutStyles = {
  panel: styles.panel,
  header: styles.header,
};
