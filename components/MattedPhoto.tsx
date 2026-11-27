import { useEffect, useState } from 'react';
import { Image, StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';

import { motionEasing, motionReduceMotion } from '../constants/motion';
import { GlassSurface } from './GlassSurface';

// The glass border around the photo, and the corner radii. The outer
// radius is the inner one plus the border, so both curves run parallel
// and the photo reads as set into the glass, like a print in a mat.
const MAT = 10;
const PHOTO_RADIUS = 18;
const OUTER_RADIUS = PHOTO_RADIUS + MAT;

// The largest box with the image's aspect ratio that fits `available`.
function containSize(
  image: { width: number; height: number },
  available: { width: number; height: number }
): { width: number; height: number } {
  const imageRatio = image.width / image.height;
  const availableRatio = available.width / available.height;
  if (imageRatio > availableRatio) return { width: available.width, height: available.width / imageRatio };
  return { width: available.height * imageRatio, height: available.height };
}

// A photo set into a rounded glass mat, centered in whatever space its
// parent gives it (the parent sets the size, for example flex: 1). The mat
// hugs the real picture, never its letterboxed box, and the photo only
// appears once its shape is known, so nothing jumps.
export function MattedPhoto({ uri }: { uri: string }) {
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [imageSize, setImageSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    setImageSize(null);
    if (!uri) return;
    let cancelled = false;
    Image.getSize(
      uri,
      (width, height) => {
        if (!cancelled) setImageSize({ width, height });
      },
      () => {
        // Unknown shape: show it square rather than not at all.
        if (!cancelled) setImageSize({ width: 1, height: 1 });
      }
    );
    return () => {
      cancelled = true;
    };
  }, [uri]);

  function handleLayout(event: LayoutChangeEvent) {
    const { width, height } = event.nativeEvent.layout;
    setArea({ width, height });
  }

  const ready = imageSize && area.width > MAT * 2 && area.height > MAT * 2;
  const picture = ready
    ? containSize(imageSize, { width: area.width - MAT * 2, height: area.height - MAT * 2 })
    : null;

  return (
    <View style={styles.area} onLayout={handleLayout}>
      {picture && (
        <Animated.View
          style={{ width: picture.width + MAT * 2, height: picture.height + MAT * 2 }}
          entering={FadeIn.duration(320).easing(motionEasing).reduceMotion(motionReduceMotion)}
        >
          <GlassSurface radius={OUTER_RADIUS} style={styles.mat}>
            <View style={styles.clip}>
              <Image source={{ uri }} style={styles.photo} resizeMode="cover" />
            </View>
          </GlassSurface>
        </Animated.View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  area: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mat: {
    flex: 1,
    padding: MAT,
  },
  clip: {
    flex: 1,
    overflow: 'hidden',
    borderRadius: PHOTO_RADIUS,
    borderCurve: 'continuous',
  },
  photo: {
    width: '100%',
    height: '100%',
  },
});
