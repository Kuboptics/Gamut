// Gamut's own camera, opened by "Take a photo" (app/capture.tsx).
//
// A live picture in a 3:4 viewfinder, with the phone's real lenses as zoom
// buttons, a brightness dial, and a small dot of today's color in the
// fixed centre square to hold up against the subject. After the shutter,
// the shot freezes in the viewfinder with Retake and Keep, and today's
// color beside it. Keep puts the photo in its frame (and in the iPhone's
// photo library, see lib/saveKeptPhoto.ts), then goes back to Today.
//
// The camera itself is react-native-vision-camera. Zoom and brightness
// live in animated values that the gestures change on the animation
// thread; small reactions pass the new values on to the camera.
import { useIsFocused } from '@react-navigation/native';
import * as Haptics from 'expo-haptics';
import * as ImagePicker from 'expo-image-picker';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Alert, AppState, Image, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  cancelAnimation,
  Easing,
  FadeIn,
  FadeOut,
  runOnJS,
  useAnimatedReaction,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Camera, useCameraDevice, usePhotoOutput, type CameraRef, type DeviceFilter } from 'react-native-vision-camera';

import { AccessOff } from '../components/camera/AccessOff';
import { CameraGlass, FALLBACK_GLASS, FlashOption, GlassIconButton, SpringPress } from '../components/camera/Buttons';
import { LIQUID_GLASS_AVAILABLE } from '../components/GlassSurface';
import {
  ACTIVE,
  BACK_MAX_ZOOM,
  C,
  enterRise,
  FLASH_OPTIONS,
  FOCUS_BOX,
  FRONT_MAX_ZOOM,
  SETTLE,
  SHUTTER_SIZE,
  VF_RADIUS,
  ZOOM_TIMING,
  type FlashMode,
} from '../components/camera/cameraStyle';
import { ExposureDial } from '../components/camera/ExposureDial';
import { FlyingShot, FrameProgress, type Rect } from '../components/camera/FrameProgress';
import { EXPOSE_IN, EXPOSE_OUT, EXPOSE_RETURN, EXPOSE_WIPE, ExposeShutter } from '../components/camera/ExposeShutter';
import { ReviewButtons, ReviewColorCard } from '../components/camera/Review';
import { FocusRing, FocusSquare, GridLines } from '../components/camera/ViewfinderMarks';
import { ZoomSelector } from '../components/camera/ZoomSelector';
import { motionEasing, motionReduceMotion } from '../constants/motion';
import { fonts } from '../constants/theme';
import { PHOTOS_PER_ROUND, useRound } from '../context/RoundContext';
import { displayZoomMultiplier, evRange, formatZoom, lensButtons, meteringModes, rawToEv } from '../lib/cameraMath';
import { getGrid, getShowDot, setGrid as saveGrid, setShowDot as saveShowDot } from '../lib/cameraPrefs';
import { nameColor } from '../lib/colorName';
import { getDailyTarget } from '../lib/dailyColor';
import { saveKeptPhoto } from '../lib/saveKeptPhoto';

// The shortest time the shutter stays shut, from the press to the start
// of the wipe onto the shot.
const MIN_HOLD_MS = 300;
// How long the review's pieces take to come and go.
const REVIEW_IN = { duration: 240, easing: motionEasing, reduceMotion: motionReduceMotion };
const REVIEW_OUT = { duration: 180, easing: motionEasing, reduceMotion: motionReduceMotion };
// The controls' rise-in as the camera opens. Not with Apple's Liquid Glass:
// most controls are glass, and a fade above the glass would switch it off.
// The screen already slides in, so the controls simply arrive with it.
function glassEnter(delay: number) {
  return LIQUID_GLASS_AVAILABLE ? undefined : enterRise(delay);
}

// The back camera is asked for with all its lenses, so one "virtual"
// camera can glide from ultra wide to telephoto like the iPhone camera.
const BACK_LENS_FILTER: DeviceFilter = { physicalDevices: ['ultra-wide-angle', 'wide-angle', 'telephoto'] };

function noop() {}

export default function CameraScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const target = getDailyTarget();
  const colorName = nameColor(target.hue, target.saturation, target.lightness);

  // Which of the round's three frames this photo is for, and the photos
  // already taken, for the frame panes at the top.
  const { slot } = useLocalSearchParams<{ slot: string }>();
  const slotIndex = Number(slot);
  const isValidSlot = Number.isInteger(slotIndex) && slotIndex >= 0 && slotIndex < PHOTOS_PER_ROUND;
  const { slots, setSlot } = useRound();

  // Same guard as the Preview screen: never shoot without a real frame to
  // put the photo in.
  useEffect(() => {
    if (isValidSlot) return;
    Alert.alert('Photo not saved', 'Something went wrong placing that photo. Try again.', [
      { text: 'OK', onPress: () => router.replace('/') },
    ]);
  }, [isValidSlot, router]);

  // A 3:4 viewfinder with a small margin each side, like a matted print.
  const vfWidth = width - 16;
  const vfHeight = Math.round((vfWidth * 4) / 3);

  // ---------------- Camera access ----------------
  // Checked when the camera opens and each time the app comes back to the
  // front (for example after a trip to Settings). "Add a photo" already
  // asked, so a first-time prompt here is only a fallback.
  const [access, setAccess] = useState<'checking' | 'granted' | 'off'>('checking');
  const [appActive, setAppActive] = useState(AppState.currentState === 'active');
  useEffect(() => {
    const check = async () => {
      try {
        let permission = await ImagePicker.getCameraPermissionsAsync();
        if (permission.status === 'undetermined') permission = await ImagePicker.requestCameraPermissionsAsync();
        setAccess(permission.granted ? 'granted' : 'off');
      } catch {
        setAccess('off');
      }
    };
    check();
    const sub = AppState.addEventListener('change', (state) => {
      setAppActive(state === 'active');
      if (state === 'active') check();
    });
    return () => sub.remove();
  }, []);
  const isFocused = useIsFocused();

  // ---------------- Device ----------------
  const [front, setFront] = useState(false);
  const backDevice = useCameraDevice('back', BACK_LENS_FILTER);
  const frontDevice = useCameraDevice('front');
  const device = front ? frontDevice : backDevice;
  const cameraRef = useRef<CameraRef>(null);
  // Full-size JPEG photos (12 MP, 3:4, the viewfinder's shape), the same
  // kind of file the iPhone camera used to hand over.
  // 'balanced' processing, the iPhone Camera's usual setting. 'quality'
  // (several frames merged for fine detail) made each shot take about a
  // second to arrive; the colors, and so the score, are the same.
  const photoOutput = usePhotoOutput({ containerFormat: 'jpeg', quality: 1, qualityPrioritization: 'balanced' });

  // ---------------- Turning with the phone ----------------
  // The screen stays upright, but the icons and zoom labels turn to stay
  // readable when the phone is held sideways. The camera reports by how
  // many degrees; the turn always takes the short way round.
  const rotation = useSharedValue(0);
  const rotationNow = useRef(0);
  function handleUIRotation(degrees: number) {
    const diff = ((((degrees - rotationNow.current) % 360) + 540) % 360) - 180;
    rotationNow.current += diff;
    rotation.value = withTiming(rotationNow.current, { duration: 250, easing: motionEasing, reduceMotion: motionReduceMotion });
  }

  // ---------------- Grid and dot (remembered) ----------------
  const [grid, setGrid] = useState(false);
  const [showDot, setShowDot] = useState(true);
  const gridVisible = useSharedValue(0);
  useEffect(() => {
    getGrid().then(setGrid);
    getShowDot().then(setShowDot);
  }, []);
  useEffect(() => {
    gridVisible.value = withTiming(grid ? 1 : 0, { duration: 180, easing: motionEasing, reduceMotion: motionReduceMotion });
  }, [grid, gridVisible]);
  function toggleGrid() {
    setGrid(!grid);
    saveGrid(!grid);
  }
  function toggleDot() {
    setShowDot(!showDot);
    saveShowDot(!showDot);
  }

  const [flash, setFlash] = useState<FlashMode>('off');
  const [flashMenu, setFlashMenu] = useState(false);
  const [ring, setRing] = useState({ x: 0, y: 0, id: 0, locked: false });

  // ---------------- Zoom ----------------
  // Everything on screen uses the zoom numbers the iPhone shows (0.5, 1,
  // 5). The camera itself counts in raw numbers where its widest lens is
  // 1, so values are divided by `zoomScale` on the way to it (see
  // displayZoomMultiplier in lib/cameraMath.ts).
  const hasUltraWide = device?.physicalDevices.some((d) => d.type === 'ultra-wide-angle') ?? false;
  const zoomScale = device ? displayZoomMultiplier(hasUltraWide, device.zoomLensSwitchFactors) : 1;
  const lenses = device
    ? lensButtons(
        device.minZoom * zoomScale,
        device.zoomLensSwitchFactors.map((f) => f * zoomScale),
      )
    : [1];
  const minZoom = (device?.minZoom ?? 1) * zoomScale;
  const maxZoom = Math.min((device?.maxZoom ?? 1) * zoomScale, front ? FRONT_MAX_ZOOM : BACK_MAX_ZOOM);
  // The camera's raw limits, kept where the zoom reaction can read the
  // latest ones (it is called from the animation thread).
  const rawZoom = useRef({ scale: 1, min: 1, max: 1 });
  const rawMin = device?.minZoom ?? 1;
  const rawMax = device?.maxZoom ?? 1;
  useEffect(() => {
    rawZoom.current = { scale: zoomScale, min: rawMin, max: rawMax };
  }, [zoomScale, rawMin, rawMax]);
  function toRawZoom(z: number) {
    const { scale, min, max } = rawZoom.current;
    return Math.min(max, Math.max(min, z / scale));
  }
  // `zoom` is the live value: lens taps animate it, pinching sets it. Each
  // change is passed to the camera right away. `zoomProp` is the same
  // value once it stops moving (a quarter second later): it is what the
  // camera starts from if it has to restart, so it never jumps back.
  const zoom = useSharedValue(1);
  const [zoomProp, setZoomProp] = useState(1);
  const zoomSettle = useRef<ReturnType<typeof setTimeout> | null>(null);
  function applyZoom(z: number) {
    cameraRef.current?.controller?.setZoom(toRawZoom(z)).catch(noop);
    if (zoomSettle.current) clearTimeout(zoomSettle.current);
    zoomSettle.current = setTimeout(() => setZoomProp(z), 250);
  }
  useAnimatedReaction(
    () => Math.round(zoom.value * 100) / 100,
    (cur, prev) => {
      if (prev !== null && cur !== prev) runOnJS(applyZoom)(cur);
    },
  );
  // The live label while pinching, in tenths.
  const [zoomTenths, setZoomTenths] = useState(10);
  useAnimatedReaction(
    () => Math.round(zoom.value * 10),
    (cur, prev) => {
      if (cur !== prev) runOnJS(setZoomTenths)(cur);
    },
  );
  const zoomNow = zoomTenths / 10;
  // After a tap, the tapped lens is active and shows its own number at
  // once while the picture glides there. While pinching (tappedLens is
  // null) the active button shows the live value, like iOS.
  const [tappedLens, setTappedLens] = useState<number | null>(1);
  const activeLens =
    tappedLens !== null && lenses.includes(tappedLens)
      ? tappedLens
      : ([...lenses].reverse().find((l) => l <= zoomNow + 0.05) ?? lenses[0]);
  const lastLens = useRef(activeLens);
  useEffect(() => {
    // A light tick whenever the zoom moves onto another lens.
    if (lastLens.current !== activeLens) Haptics.selectionAsync();
    lastLens.current = activeLens;
  }, [activeLens]);
  function goToLens(l: number) {
    setTappedLens(l);
    zoom.value = withTiming(l, ZOOM_TIMING);
  }

  // ---------------- Brightness ----------------
  // The dial moves evRaw on the animation thread; each 0.1 step is passed
  // to the camera. Phones that can't change exposure get no dial.
  const evRaw = useSharedValue(0);
  const range = device ? evRange(device.minExposureBias, device.maxExposureBias) : { min: -2, max: 2 };
  const canExpose = device?.supportsExposureBias ?? false;
  // `exposureProp` is the dial's value once it stops moving. Every new
  // camera session starts from it (VisionCamera applies it), so the
  // picture never keeps a brightness the dial doesn't show.
  const [exposureProp, setExposureProp] = useState(0);
  const exposureSettle = useRef<ReturnType<typeof setTimeout> | null>(null);
  const exposureNow = useRef(0);
  function applyExposure(ev: number) {
    exposureNow.current = ev;
    cameraRef.current?.controller?.setExposureBias(ev).catch(noop);
    if (exposureSettle.current) clearTimeout(exposureSettle.current);
    exposureSettle.current = setTimeout(() => setExposureProp(ev), 250);
  }
  useAnimatedReaction(
    () => Math.round(rawToEv(evRaw.value) * 10) / 10,
    (cur, prev) => {
      if (prev !== null && cur !== prev) runOnJS(applyExposure)(cur);
    },
  );
  // When a camera (re)starts: give it the dial's brightness, and unless
  // the player is holding a focus lock, let it focus and expose on its
  // own again, so a lock from before can never survive unseen (the
  // iPhone keeps these settings between sessions).
  const lockedNow = useRef(false);
  function handleStarted() {
    applyExposure(exposureNow.current);
    if (!lockedNow.current) cameraRef.current?.resetFocus().catch(noop);
  }

  // ---------------- Camera flip ----------------
  // The picture squeezes thin and dims, swaps, and springs back open.
  // Flat only: a 3D turn let the tilted picture slice through the square.
  // Zoom and brightness start over on the other camera, like the iPhone.
  const flip = useSharedValue(0);
  function swapCamera() {
    setFront((f) => !f);
    lockedNow.current = false;
    setRing((r) => ({ ...r, locked: false }));
  }
  function flipCamera() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setFlashMenu(false);
    setTappedLens(1);
    cancelAnimation(zoom);
    zoom.value = 1;
    setZoomProp(1);
    cancelAnimation(evRaw);
    evRaw.value = withSpring(0, SETTLE);
    exposureNow.current = 0;
    setExposureProp(0);
    flip.value = withSequence(
      withTiming(1, { duration: 170, easing: Easing.in(Easing.quad), reduceMotion: motionReduceMotion }, (done) => {
        if (done) runOnJS(swapCamera)();
      }),
      withTiming(-1, { duration: 0 }),
      withSpring(0, SETTLE),
    );
  }
  const flipStyle = useAnimatedStyle(() => {
    const f = Math.min(1, Math.abs(flip.value));
    return { opacity: 1 - f * 0.7, transform: [{ scaleX: Math.max(0.05, 1 - f * 0.95) }, { scaleY: 1 - f * 0.06 }] };
  });

  // ---------------- Centre square ----------------
  // The corners lock on shortly after the camera opens.
  const lock = useSharedValue(0);
  useEffect(() => {
    lock.value = withDelay(280, withTiming(1, { duration: 420, easing: motionEasing, reduceMotion: motionReduceMotion }));
  }, [lock]);

  // ---------------- Shutter and review ----------------
  // The shutter is a very short dim of the picture (the "click"). The
  // photo then stays frozen in the viewfinder while Retake and Keep take
  // the place of the shutter row. Retake brings the live camera straight
  // back. Keep sends the photo flying into its frame pane, which pops as
  // it fills, and then goes back to Today.
  const vfMeasure = useRef<View>(null);
  const paneMeasure = useRef<View>(null);
  const [capturing, setCapturing] = useState(false);
  const [shotUri, setShotUri] = useState<string | null>(null);
  // The shot is taken (the exposure is over) about a third of a second
  // after the press, but the iPhone then needs about half a second more to
  // process and save it, and iOS can't hand over a still of the live
  // picture in the meantime. So at the press the instrument shutter
  // (components/camera/ExposeShutter.tsx) covers the live picture
  // (cover: 0 live, 1 covered), the review starts, and the moment the
  // shot is ready a scan line wipes the cover away onto it (wipe: 0 to 1).
  const cover = useSharedValue(0);
  const wipe = useSharedValue(0);
  // 1 while the frame's corners glide back to the centre square on Retake.
  const returning = useSharedValue(0);
  // When the shutter was pressed, so a very quick photo still holds the
  // shutter for MIN_HOLD_MS: every shot then feels the same, and the
  // readout never just flickers.
  const pressAt = useRef(0);
  // The light tick when the shot appears, waiting out that minimum hold.
  const readyTick = useRef<ReturnType<typeof setTimeout> | null>(null);
  // The centre square hands over to the shutter's own corners at the very
  // start of the press (they start in exactly the same place), so it is
  // hidden at once rather than faded.
  const squareStyle = useAnimatedStyle(() => ({ opacity: cover.value > 0 ? 0 : 1 }));
  // The shot stays still and is simply uncovered by the wipe. Hidden until
  // it is ready (shotP: 0 waiting, 1 shown).
  const shotP = useSharedValue(0);
  const shotStyle = useAnimatedStyle(() => ({ opacity: shotP.value }));
  const [review, setReview] = useState(false);
  const [keeping, setKeeping] = useState(false);
  const [fly, setFly] = useState<{ from: Rect; to: Rect } | null>(null);
  const [landed, setLanded] = useState(false);
  const flyP = useSharedValue(0);
  const panePop = useSharedValue(1);
  // reviewP: 0 is the live camera, 1 is the frozen shot. keepP fades the
  // review away once Keep is tapped (the live controls stay hidden).
  const reviewP = useSharedValue(0);
  const keepP = useSharedValue(0);
  // Everything that only makes sense on the live picture fades out while
  // reviewing, so the shot is seen clean.
  const liveStyle = useAnimatedStyle(() => ({ opacity: 1 - reviewP.value }));
  // With Apple's Liquid Glass, a group of controls holding glass must never
  // fade as a whole (that switches the glass off for good). So the group
  // stays put (liveGroupStyle is nothing), only what is drawn inside each
  // glass control fades (liveContentStyle), and the glass itself dissolves
  // out and forms back in with Apple's animation (glassActive).
  const liveGroupStyle = LIQUID_GLASS_AVAILABLE ? undefined : liveStyle;
  const liveContentStyle = LIQUID_GLASS_AVAILABLE ? liveStyle : undefined;
  // Retake, Keep and the color card rise a few points as they fade in.
  const reviewStyle = useAnimatedStyle(() => ({
    opacity: reviewP.value * (1 - keepP.value),
    transform: [{ translateY: (1 - reviewP.value) * 10 }],
  }));
  // The same, split in two for Apple's Liquid Glass (Retake is glass): the
  // row only moves, and only Retake's label and Keep fade.
  const reviewMoveStyle = useAnimatedStyle(() => ({ transform: [{ translateY: (1 - reviewP.value) * 10 }] }));
  const reviewFadeStyle = useAnimatedStyle(() => ({ opacity: reviewP.value * (1 - keepP.value) }));

  async function shoot() {
    if (capturing || review || !device || access !== 'granted') return;
    setCapturing(true);
    setFlashMenu(false);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
    // The review starts now, not when the photo is ready: the live picture
    // goes behind the shutter and Retake / Keep come in (they only respond
    // once the photo has arrived), so it's clear at once that the shot is
    // taken.
    shotP.value = 0;
    wipe.value = 0;
    returning.value = 0;
    pressAt.current = Date.now();
    cover.value = withTiming(1, EXPOSE_IN);
    setReview(true);
    keepP.value = 0;
    reviewP.value = withDelay(60, withTiming(1, REVIEW_IN));
    try {
      const file = await photoOutput.capturePhotoToFile({ flashMode: device.hasFlash ? flash : 'off' }, {});
      const uri = file.filePath.startsWith('file://') ? file.filePath : `file://${file.filePath}`;
      setShotUri(uri);
    } catch (error) {
      // For example a phone call took the camera. Back to the live picture.
      console.warn('[camera] photo capture failed', error);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error);
      setReview(false);
      cover.value = withTiming(0, EXPOSE_OUT);
      reviewP.value = withTiming(0, REVIEW_OUT);
    } finally {
      setCapturing(false);
    }
  }

  function retake() {
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    setReview(false);
    setShotUri(null);
    shotP.value = 0;
    if (readyTick.current) clearTimeout(readyTick.current);
    // The live picture comes straight back, and the frame's corners glide
    // back in over it to become the centre square again.
    wipe.value = 0;
    returning.value = 1;
    cover.value = withTiming(0, EXPOSE_RETURN, (done) => {
      if (done) returning.value = 0;
    });
    reviewP.value = withTiming(0, REVIEW_OUT);
  }

  function land() {
    setLanded(true);
    setFly(null);
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
    panePop.value = withSequence(
      withTiming(1.45, { duration: 110, easing: motionEasing, reduceMotion: motionReduceMotion }),
      withSpring(1, SETTLE),
    );
    // A short beat to see the pane filled, then back to Today (replace,
    // so the round's screens never pile up), as Keep always did.
    setTimeout(() => router.replace('/'), 450);
  }

  function keep() {
    if (!shotUri || keeping) return;
    try {
      setSlot(slotIndex, shotUri);
    } catch (error) {
      // Same as the Preview screen: say so, and stay here so Keep or
      // Retake can be tried again.
      console.error('setSlot failed:', error);
      Alert.alert('Photo not saved', "That photo couldn't be saved. Try again.");
      return;
    }
    // A copy for the iPhone's photo library. Not waited for: it never
    // blocks the game, and never fails loudly.
    saveKeptPhoto(shotUri);
    setKeeping(true);
    keepP.value = withTiming(1, REVIEW_OUT);
    // Where the picture and the pane sit on screen right now.
    vfMeasure.current?.measureInWindow((fx, fy, fw, fh) => {
      paneMeasure.current?.measureInWindow((tx, ty, tw, th) => {
        if (!fw || !tw) {
          land();
          return;
        }
        flyP.value = 0;
        setFly({ from: { x: fx, y: fy, w: fw, h: fh }, to: { x: tx, y: ty, w: tw, h: th } });
        flyP.value = withDelay(
          70,
          withTiming(1, { duration: 420, easing: Easing.bezier(0.45, 0, 0.15, 1), reduceMotion: motionReduceMotion }, (done) => {
            if (done) runOnJS(land)();
          }),
        );
      });
    });
  }

  // ---------------- Viewfinder touches ----------------
  // Tap: focus and expose there (the yellow ring shows where). Hold half a
  // second: lock focus and exposure there. Two fingers: pinch to zoom.
  // The centre square never moves.
  function focusAt(x: number, y: number, wantLock: boolean) {
    setFlashMenu(false);
    const modes = meteringModes(device?.supportsFocusMetering ?? false, device?.supportsExposureMetering ?? false);
    // A camera that can't measure at a point can't lock either.
    const locked = wantLock && modes.length > 0;
    lockedNow.current = locked;
    setRing((r) => ({ x, y, id: r.id + 1, locked }));
    if (locked) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium);
      // The corners spread a little and lock back on, like the autofocus
      // brackets elsewhere in Gamut.
      lock.value = withSequence(
        withTiming(0.5, { duration: 90, easing: motionEasing, reduceMotion: motionReduceMotion }),
        withTiming(1, { duration: 280, easing: motionEasing, reduceMotion: motionReduceMotion }),
      );
    }
    if (modes.length === 0) return;
    cameraRef.current
      ?.focusTo(
        { x, y },
        locked
          ? { modes, adaptiveness: 'locked', autoResetAfter: null }
          : { modes, adaptiveness: 'continuous' },
      )
      .catch(noop);
  }
  const liveTouches = !review && access === 'granted' && !!device;
  const tap = Gesture.Tap()
    .enabled(liveTouches)
    .runOnJS(true)
    .onEnd((e, success) => {
      if (success) focusAt(e.x, e.y, false);
    });
  const hold = Gesture.LongPress()
    .enabled(liveTouches)
    .minDuration(500)
    .runOnJS(true)
    .onStart((e) => focusAt(e.x, e.y, true));
  const pinchStart = useSharedValue(1);
  const pinch = Gesture.Pinch()
    .enabled(liveTouches)
    .onStart(() => {
      cancelAnimation(zoom);
      pinchStart.value = zoom.value;
      runOnJS(setTappedLens)(null);
    })
    .onUpdate((e) => {
      zoom.value = Math.min(maxZoom, Math.max(minZoom, pinchStart.value * e.scale));
    });
  const viewfinderGesture = Gesture.Race(pinch, Gesture.Exclusive(hold, tap));

  const hideControls = access === 'off';

  return (
    <View style={styles.screen}>
      <StatusBar style="light" />

      {/* Top bar: close on the left, frame panes centred, flash and the
          color dot switch on the right. */}
      <Animated.View entering={glassEnter(0)} style={[styles.topBar, { paddingTop: insets.top + 6 }]}>
        <GlassIconButton
          onPress={() => router.replace({ pathname: '/capture', params: { slot } })}
          icon="close"
          label="Close camera"
          iconSize={20}
          rotation={rotation}
        />
        <Animated.View
          pointerEvents={review || hideControls ? 'none' : 'auto'}
          style={[styles.topRight, liveGroupStyle, hideControls && styles.hidden]}
        >
          {device?.hasFlash && (
            <GlassIconButton
              on={flash === 'on'}
              onPress={() => setFlashMenu(!flashMenu)}
              icon={flash === 'off' ? 'flash-off-outline' : flash === 'on' ? 'flash' : 'flash-outline'}
              label={`Flash ${flash}, change`}
              rotation={rotation}
              glassActive={!review && !hideControls}
              contentStyle={liveContentStyle}
            />
          )}
          <GlassIconButton
            on={showDot}
            onPress={toggleDot}
            icon="color-palette-outline"
            label="Show today's color"
            rotation={rotation}
            glassActive={!review && !hideControls}
            contentStyle={liveContentStyle}
          />
        </Animated.View>
        <View pointerEvents="none" style={[styles.topCenter, { top: insets.top + 6 }]}>
          <FrameProgress
            slots={slots}
            current={slotIndex}
            landedUri={landed ? shotUri : null}
            pop={panePop}
            currentRef={paneMeasure}
          />
        </View>
      </Animated.View>

      {/* Viewfinder. The flash menu sits over it but outside its touch
          area, so choosing a flash mode never also moves the focus. */}
      <View style={[styles.vfFrame, { width: vfWidth, height: vfHeight }]}>
        <GestureDetector gesture={viewfinderGesture}>
          <Animated.View
            entering={FadeIn.duration(320).delay(60).reduceMotion(motionReduceMotion)}
            style={[styles.viewfinder, { width: vfWidth, height: vfHeight }]}
          >
            <View ref={vfMeasure} collapsable={false} pointerEvents="none" style={StyleSheet.absoluteFill} />
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, flipStyle]}>
              {access === 'granted' && device && (
                <Camera
                  ref={cameraRef}
                  style={StyleSheet.absoluteFill}
                  resizeMode="cover"
                  isActive={isFocused && appActive && !keeping}
                  device={device}
                  outputs={[photoOutput]}
                  zoom={Math.min(device.maxZoom, Math.max(device.minZoom, zoomProp / zoomScale))}
                  exposure={canExpose ? Math.min(range.max, Math.max(range.min, exposureProp)) : undefined}
                  orientationSource="device"
                  onUIRotationChanged={handleUIRotation}
                  onStarted={handleStarted}
                  onError={(error) => console.warn('[camera] error', error)}
                />
              )}
              {/* The frozen shot, waiting behind the shutter until it is wiped
                  away. */}
              {shotUri && (
                <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, shotStyle]}>
                  <Image
                    source={{ uri: shotUri }}
                    style={StyleSheet.absoluteFill}
                    resizeMode="cover"
                    onLoad={() => {
                      // Show the shot behind the shutter, then wipe onto it,
                      // with a light tick as it appears. Never before the
                      // shutter has been shut for MIN_HOLD_MS.
                      shotP.value = 1;
                      const wait = Math.max(0, MIN_HOLD_MS - (Date.now() - pressAt.current));
                      wipe.value = withDelay(wait, withTiming(1, EXPOSE_WIPE));
                      readyTick.current = setTimeout(() => Haptics.selectionAsync(), wait);
                    }}
                  />
                </Animated.View>
              )}
              {/* The instrument shutter (see cover and wipe). */}
              <ExposeShutter
                cover={cover}
                wipe={wipe}
                returning={returning}
                timing={review && !shotUri}
                width={vfWidth}
                height={vfHeight}
                hex={target.hex}
                showDot={showDot}
              />
            </Animated.View>

            {/* The live-only overlays, faded out together while reviewing. */}
            <Animated.View pointerEvents="none" style={[StyleSheet.absoluteFill, liveStyle]}>
              <GridLines visible={gridVisible} />
              <Animated.View style={[StyleSheet.absoluteFill, squareStyle]}>
                <FocusSquare
                  lock={lock}
                  showDot={showDot}
                  hex={target.hex}
                  left={vfWidth / 2 - FOCUS_BOX / 2}
                  top={vfHeight / 2 - FOCUS_BOX / 2}
                />
              </Animated.View>
              <FocusRing x={ring.x} y={ring.y} id={ring.id} locked={ring.locked} />
              {ring.locked && (
                <Animated.View
                  entering={FadeIn.duration(200).reduceMotion(motionReduceMotion)}
                  exiting={FadeOut.duration(200).reduceMotion(motionReduceMotion)}
                  style={styles.lockBadge}
                >
                  <Text style={styles.lockText}>AE/AF LOCK</Text>
                </Animated.View>
              )}
            </Animated.View>

            {access === 'off' && <AccessOff />}
            {/* The thin bright edge of Gamut's glass, framing the picture. */}
            <View pointerEvents="none" style={styles.vfEdge} />
          </Animated.View>
        </GestureDetector>
        {/* The zoom capsule floats over the bottom of the picture, as in
            the iPhone camera, so its glass bends the live image behind it.
            The viewfinder keeps the photo's exact 3:4 shape (what you frame
            is what is scored), and the capsule sits outside its touch area,
            so choosing a lens never also moves the focus. */}
        <Animated.View entering={glassEnter(120)} style={styles.zoomInFrame} pointerEvents="box-none">
          <Animated.View
            pointerEvents={review || hideControls ? 'none' : 'auto'}
            style={[liveGroupStyle, hideControls && styles.hidden]}
          >
            <ZoomSelector
              lenses={lenses}
              activeLens={activeLens}
              activeLabel={tappedLens === null ? formatZoom(zoomNow) : formatZoom(activeLens)}
              onSelect={goToLens}
              rotation={rotation}
              glassActive={!review && !hideControls}
              contentStyle={liveContentStyle}
            />
          </Animated.View>
        </Animated.View>
        {flashMenu && (
          <Animated.View
            entering={LIQUID_GLASS_AVAILABLE ? undefined : FadeIn.duration(160).reduceMotion(motionReduceMotion)}
            exiting={FadeOut.duration(140).reduceMotion(motionReduceMotion)}
            style={[FALLBACK_GLASS, styles.flashMenu, LIQUID_GLASS_AVAILABLE && styles.flashMenuLiquid]}
          >
            {/* With Apple's glass the menu doesn't fade in: its glass
                forms in with Apple's own animation instead. */}
            <CameraGlass radius={18} />
            {FLASH_OPTIONS.map((o) => (
              <FlashOption
                key={o.mode}
                label={o.label}
                selected={flash === o.mode}
                onPress={() => {
                  setFlash(o.mode);
                  setFlashMenu(false);
                }}
              />
            ))}
          </Animated.View>
        )}
      </View>

      {/* Bottom: brightness dial, shutter row */}
      <View
        pointerEvents={hideControls ? 'none' : 'auto'}
        style={[styles.bottom, { paddingBottom: insets.bottom + 8 }, hideControls && styles.hidden]}
      >
        {/* While reviewing: today's color, where the zoom and the dial were. */}
        <ReviewColorCard
          colorName={colorName}
          hex={target.hex}
          visible={review}
          style={[{ bottom: insets.bottom + 8 + SHUTTER_SIZE }, reviewStyle]}
        />


        {/* The brightness wheel, centred in the space between the
            viewfinder and the shutter row. */}
        <Animated.View entering={glassEnter(170)} style={styles.dialSlot}>
          <Animated.View
            pointerEvents={review || !canExpose ? 'none' : 'auto'}
            style={[liveStyle, !canExpose && styles.hidden]}
          >
            <ExposureDial evRaw={evRaw} width={width} range={range} />
          </Animated.View>
        </Animated.View>

        {/* The shutter row, and Retake / Keep in the very same spot. */}
        <Animated.View entering={glassEnter(220)}>
          <Animated.View pointerEvents={review ? 'none' : 'auto'} style={[styles.shutterRow, liveGroupStyle]}>
            <GlassIconButton
              on={grid}
              onPress={toggleGrid}
              icon="grid-outline"
              label="Grid"
              iconSize={19}
              rotation={rotation}
              glassActive={!review && !hideControls}
              contentStyle={liveContentStyle}
            />
            <Animated.View style={liveContentStyle}>
              <SpringPress onPress={shoot} style={styles.shutterOuter} accessibilityLabel="Take photo">
                <View style={styles.shutterInner} />
              </SpringPress>
            </Animated.View>
            <GlassIconButton
              onPress={flipCamera}
              icon="camera-reverse-outline"
              label="Switch camera"
              iconSize={21}
              rotation={rotation}
              glassActive={!review && !hideControls}
              contentStyle={liveContentStyle}
            />
          </Animated.View>
          <ReviewButtons
            visible={review && !keeping}
            touchable={!!shotUri}
            style={LIQUID_GLASS_AVAILABLE ? reviewMoveStyle : reviewStyle}
            contentStyle={LIQUID_GLASS_AVAILABLE ? reviewFadeStyle : undefined}
            onRetake={retake}
            onKeep={keep}
          />
        </Animated.View>
      </View>

      {fly && shotUri && <FlyingShot from={fly.from} to={fly.to} p={flyP} uri={shotUri} />}
    </View>
  );
}

const styles = StyleSheet.create({
  // Gamut's warm charcoal page instead of pure black.
  screen: { flex: 1, backgroundColor: C.background },

  // --- Top bar ---
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingBottom: 12,
  },
  topRight: { flexDirection: 'row', gap: 10 },
  topCenter: { position: 'absolute', left: 0, right: 0, height: 38, alignItems: 'center', justifyContent: 'center' },

  // --- Viewfinder ---
  // Slightly rounded corners, in the iPhone's smooth "continuous" curve,
  // with a small margin each side.
  // Holds the viewfinder and, over it, the flash menu.
  vfFrame: { alignSelf: 'center' },
  viewfinder: {
    alignSelf: 'center',
    overflow: 'hidden',
    backgroundColor: '#000',
    borderRadius: VF_RADIUS,
    borderCurve: 'continuous',
  },
  vfEdge: {
    ...StyleSheet.absoluteFillObject,
    borderRadius: VF_RADIUS,
    borderCurve: 'continuous',
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: 'rgba(255, 255, 255, 0.14)',
  },
  lockBadge: {
    position: 'absolute',
    top: 12,
    alignSelf: 'center',
    backgroundColor: ACTIVE,
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: 6,
  },
  lockText: { ...fonts.mono, fontSize: 11, color: C.background },
  hidden: { opacity: 0 },
  flashMenu: {
    position: 'absolute',
    top: 10,
    alignSelf: 'center',
    flexDirection: 'row',
    gap: 4,
    padding: 4,
    borderRadius: 18,
    backgroundColor: 'rgba(16,16,14,0.6)',
  },
  // With Apple's glass behind it, the menu needs no dark fill of its own.
  flashMenuLiquid: { backgroundColor: 'transparent' },

  // --- Bottom ---
  bottom: { flex: 1, justifyContent: 'space-between' },
  dialSlot: { flex: 1, justifyContent: 'center' },
  zoomInFrame: { position: 'absolute', left: 0, right: 0, bottom: 14, alignItems: 'center' },
  shutterRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 32 },
  // A precise ring and a warm off-white disc.
  shutterOuter: {
    width: SHUTTER_SIZE,
    height: SHUTTER_SIZE,
    borderRadius: SHUTTER_SIZE / 2,
    borderWidth: 2,
    borderColor: 'rgba(242, 240, 232, 0.9)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  shutterInner: { width: 62, height: 62, borderRadius: 31, backgroundColor: C.textPrimary },
});
