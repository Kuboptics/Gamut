import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useFocusEffect } from '@react-navigation/native';
import Constants from 'expo-constants';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import * as Updates from 'expo-updates';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Linking, Platform, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, {
  FadeIn,
  FadeInDown,
  FadeOut,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';

import { AmbientBackground } from '../../components/AmbientBackground';
import { AppHeader } from '../../components/AppHeader';
import { Avatar } from '../../components/Avatar';
import { CollapsibleCard } from '../../components/CollapsibleCard';
import { DevResetToday } from '../../components/DevResetToday';
import { DevCycleResultsPreview } from '../../components/DevCycleResultsPreview';
import { GlassSurface, LIQUID_GLASS_AVAILABLE } from '../../components/GlassSurface';
import { IntroModal } from '../../components/IntroModal';
import { ProfilePhotoModal } from '../../components/ProfilePhotoModal';
import { PressableOpacity } from '../../components/PressableOpacity';
import { TabFade } from '../../components/TabFade';
import { TabBarFade } from '../../components/TabBarFade';
import { PrimaryButton } from '../../components/PrimaryButton';
import { TextField } from '../../components/TextField';
import { PRIVACY_POLICY_URL } from '../../constants/links';
import { motionDuration, motionEasing, motionReduceMotion } from '../../constants/motion';
import { fonts, spacing, TAB_BAR_CLEARANCE, type ThemeColors } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useHistory } from '../../context/HistoryContext';
import { useReminder } from '../../context/ReminderContext';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useCollapseScroll } from '../../hooks/useCollapseScroll';
import { useTabSwipe } from '../../hooks/useTabSwipe';
import { removeAvatar, uploadAvatar, useAvatarUrls } from '../../lib/avatars';
import { achievements, playedDays } from '../../lib/achievements';
import { saveChosenBorder, useBorderState } from '../../lib/borderData';
import { useBorderPreview } from '../../lib/borderPreview';
import { isAchievementBorderId, type AchievementBorderId } from '../../lib/borders';
import { cycleInfo } from '../../lib/cycle';
import { todayKey } from '../../lib/streak';
import { getSaveToLibrary, setSaveToLibrary } from '../../lib/cameraPrefs';
import { getDailyTarget } from '../../lib/dailyColor';
import { ensureProfile, updateDisplayName } from '../../lib/friends';
import { SETTINGS_POINTS_AND_BADGES_BODY } from '../../lib/pointsExplainer';
import { getExpoPushTokenAsync, requestNotificationPermissionAsync } from '../../lib/notifications';
import { fetchNotificationPreference, savePushToken, setNotificationsEnabled } from '../../lib/pushTokens';
import { randomDisplayName } from '../../lib/randomName';
import { supabase } from '../../lib/supabase';

const MAX_DISPLAY_NAME_LENGTH = 40;
// The page margin from the Afterlight design.
const MARGIN = 22;
const PROFILE_AVATAR = 64;

// The small line at the bottom of Settings: the app version, and which
// update is running (the one built into the App Store download, or the
// first characters of a published update's ID). Handy to confirm an
// update arrived.
function versionLabel(): string {
  const version = Constants.expoConfig?.version ?? '';
  if (!Updates.isEnabled) return `Version ${version} · development`;
  if (Updates.isEmbeddedLaunch || !Updates.updateId) return `Version ${version} · built in`;
  return `Version ${version} · update ${Updates.updateId.slice(0, 8)}`;
}

// The same gentle rise the other tabs use as they appear. Not with Apple's
// Liquid Glass: the profile card holds glass buttons (Create account, Save
// name), and a fade above Apple's glass switches it off, so the glass
// would pop on late. With glass, Settings is simply there, like the
// other tabs' glass.
function enterRise(delay: number) {
  if (LIQUID_GLASS_AVAILABLE) return undefined;
  return FadeInDown.duration(360).delay(delay).easing(motionEasing).reduceMotion(motionReduceMotion);
}

// The iOS spinner's fixed height — also used as the collapsible time
// section's expanded target height (see styles.picker and
// pickerContainerStyle below), so the two numbers can never drift apart.
const IOS_PICKER_HEIGHT = 160;

// Formats an hour/minute pair as "6:30 PM" — same 12-hour, no-leading-
// zero style a clock face would use.
function formatTime(hour: number, minute: number): string {
  const period = hour >= 12 ? 'PM' : 'AM';
  const displayHour = ((hour + 11) % 12) + 1;
  return `${displayHour}:${String(minute).padStart(2, '0')} ${period}`;
}

// The "How it works" sections, in order. No emojis, just plain
// typographic hierarchy, like an instrument manual. The Points and Badges
// text comes from lib/pointsExplainer.ts, so its numbers always match the
// real rules in lib/cycle.ts.
const GET_SCORED_TITLE = 'Get scored';
const HOW_IT_WORKS = [
  {
    title: 'Daily color',
    body: 'A unique color drops each day, waiting to be found in the real world.',
  },
  {
    title: 'Snap photos',
    body: 'Submit three photos, each containing the color.',
  },
  {
    title: GET_SCORED_TITLE,
    body:
      'Each photo is scored on how closely it matches the target. The average of all three decides the round. ' +
      'Your average also decides your points for the day.',
  },
  {
    title: 'Points and medals',
    body: SETTINGS_POINTS_AND_BADGES_BODY,
  },
  {
    title: 'Build a streak',
    body: 'Playing any day, pass or fail, grows your streak. Miss a day and it resets.',
  },
  {
    title: 'How scoring works',
    body:
      'Each photo is analyzed in Lab color space, the space human vision is modeled on, and compared to the ' +
      'target color region by region. The best-matching area sets your score.',
  },
];

// A daily local reminder to play, with a system-picked time. Everything
// here is on-device (expo-notifications, scheduled locally) — no
// accounts, no server, matching the rest of the app's Phase 2 features.
export default function SettingsScreen() {
  const insets = useSafeAreaInsets();
  // Lets the explainer card glide the page up as it closes, instead of
  // the page jumping (see hooks/useCollapseScroll.ts).
  const { scrollProps, collapseScroll } = useCollapseScroll();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const { enabled, hour, minute, isLoaded, permissionDenied, setEnabled, setTime } = useReminder();
  const [showAndroidPicker, setShowAndroidPicker] = useState(false);
  // Whether the "Reminder Time" row is expanded to show the picker.
  // Local, unpersisted UI state only — starts false every mount, so the
  // picker is always collapsed again on next launch.
  const [isTimePickerExpanded, setIsTimePickerExpanded] = useState(false);
  const router = useRouter();
  const { user, isLoaded: isAuthLoaded, signOut } = useAuth();
  const todayTarget = getDailyTarget();

  const [showIntro, setShowIntro] = useState(false);

  const [displayNameInput, setDisplayNameInput] = useState('');
  // The last name actually persisted — the yardstick for "has this been
  // edited?" (isNameDirty below) and what the field reverts to showing
  // once a save lands.
  const [savedName, setSavedName] = useState('');
  const [isSavingName, setIsSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [profileLoadError, setProfileLoadError] = useState(false);
  const nameInputRef = useRef<TextInput>(null);

  // The "a friend just submitted" push toggle — separate from the local
  // Daily Reminder above, since this one is backed by Supabase (needs
  // sign-in) rather than on-device storage. Starts false so it never
  // flashes on before the real saved preference loads.
  const [notificationsEnabled, setNotificationsEnabledState] = useState(false);
  const [notificationsLoaded, setNotificationsLoaded] = useState(false);
  const [notificationsPermissionDenied, setNotificationsPermissionDenied] = useState(false);
  const [notificationsError, setNotificationsError] = useState<string | null>(null);
  const [isSavingNotifications, setIsSavingNotifications] = useState(false);

  // Delete Account: separate from the notification-saving state above,
  // since this guards a single one-shot destructive action rather than a
  // toggle that can be flipped back and forth.
  const [isDeletingAccount, setIsDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const userId = user?.id;
  const userEmail = user?.email;

  // Your profile photo, seen by you and your friends.
  const avatarUrls = useAvatarUrls(userId ? [userId] : []);
  // Your own border: the one you wear now, and what is saved on your
  // profile (the border you chose, and the cycle you wear Winner in).
  const { worn: myBorders, saved: mySavedBorders } = useBorderState(userId ? [userId] : [], userId ?? null);
  const myAvatarUrl = userId ? avatarUrls[userId] : undefined;
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);
  const [isPhotoViewOpen, setIsPhotoViewOpen] = useState(false);
  // The borders grid in the profile sheet: what unlocks each border, from
  // your play history (lib/achievements.ts).
  const { history } = useHistory();
  const borderProgress = useMemo(() => achievements(playedDays(history)), [history]);
  const borderPreview = useBorderPreview();
  const currentCycle = cycleInfo(todayKey()).cycleNumber;
  const mySaved = userId ? mySavedBorders[userId] : undefined;
  const chosenBorder = isAchievementBorderId(mySaved?.border) ? mySaved.border : null;
  const [isSavingBorder, setIsSavingBorder] = useState(false);
  const [borderError, setBorderError] = useState<string | null>(null);

  async function chooseBorder(border: AchievementBorderId | null) {
    if (!userId) return;
    setBorderError(null);
    setIsSavingBorder(true);
    try {
      await saveChosenBorder(userId, border);
    } catch (error) {
      console.warn('[borders] save failed', error);
      setBorderError("Couldn't save your border. Try again.");
    } finally {
      setIsSavingBorder(false);
    }
  }

  // Seeds the field with the current name (creating a profile with a
  // sensible default if this account somehow doesn't have one yet — e.g.
  // it signed up before display names existed, or before Friends was ever
  // opened). Never overwrites anything the user is actively typing.
  const refreshProfile = useCallback(() => {
    if (!userId) return;
    const fallbackName = userEmail?.split('@')[0] ?? 'Player';
    setProfileLoadError(false);
    ensureProfile(userId, fallbackName)
      .then((profile) => {
        setDisplayNameInput(profile.displayName);
        setSavedName(profile.displayName);
      })
      .catch(() => setProfileLoadError(true));
  }, [userId, userEmail]);

  useFocusEffect(refreshProfile);

  const refreshNotificationPreference = useCallback(() => {
    if (!userId) {
      setNotificationsLoaded(true); // signed out: nothing to load, but stop showing a disabled switch forever
      return;
    }
    setNotificationsLoaded(false);
    fetchNotificationPreference(userId)
      .then((preference) => setNotificationsEnabledState(preference.enabled))
      .catch(() => {
        // Offline/failed — leave the switch at its last known value
        // rather than guessing.
      })
      .finally(() => setNotificationsLoaded(true));
  }, [userId]);

  useFocusEffect(refreshNotificationPreference);

  // Turning on requests permission first (this is the one moment the app
  // asks for it — see CLAUDE.md), then registers this device's push
  // token before flipping the preference on, so the Edge Function
  // (supabase/functions/notify-friends) always has somewhere to send to
  // by the time it can fire. Turning off just flips the preference —
  // the token is left in place since the Edge Function checks
  // notifications_enabled before ever reading it.
  async function handleToggleNotifications(next: boolean) {
    if (!user || isSavingNotifications) return;
    setNotificationsError(null);

    if (!next) {
      setNotificationsEnabledState(false);
      setIsSavingNotifications(true);
      try {
        await setNotificationsEnabled(user.id, false);
      } catch {
        setNotificationsError("Couldn't save that. Try again.");
        setNotificationsEnabledState(true); // revert the optimistic flip
      } finally {
        setIsSavingNotifications(false);
      }
      return;
    }

    setIsSavingNotifications(true);
    try {
      const granted = await requestNotificationPermissionAsync();
      if (!granted) {
        setNotificationsPermissionDenied(true);
        return;
      }
      setNotificationsPermissionDenied(false);

      const token = await getExpoPushTokenAsync();
      if (token) await savePushToken(user.id, token);
      await setNotificationsEnabled(user.id, true);
      setNotificationsEnabledState(true);
    } catch {
      setNotificationsError("Couldn't save that. Try again.");
    } finally {
      setIsSavingNotifications(false);
    }
  }

  const trimmedNameInput = displayNameInput.trim();
  // Drives the Save button's fade — true only once the field actually
  // differs from what's saved, never just because it's focused. An empty
  // field can never be "dirty", so Save can't appear for a blank name.
  const isNameDirty = trimmedNameInput.length > 0 && trimmedNameInput !== savedName;

  async function handleSaveName() {
    if (!user || isSavingName || !isNameDirty) return;
    const trimmed = trimmedNameInput;
    setIsSavingName(true);
    setNameError(null);
    try {
      await updateDisplayName(user.id, trimmed);
      setSavedName(trimmed);
      setDisplayNameInput(trimmed);
      nameInputRef.current?.blur();
    } catch (err) {
      setNameError(err instanceof Error ? err.message : "Couldn't save that name. Try again.");
    } finally {
      setIsSavingName(false);
    }
  }

  async function pickAvatar(source: 'camera' | 'library') {
    if (!userId) return;
    setAvatarError(null);
    const permission =
      source === 'camera'
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) {
      setAvatarError(
        source === 'camera'
          ? 'Camera access is off. Turn it on in the iPhone Settings app to take a photo.'
          : 'Photo access is off. Turn it on in the iPhone Settings app to choose a photo.'
      );
      return;
    }
    // The system square crop, so you choose what shows in the circle.
    const options: ImagePicker.ImagePickerOptions = { allowsEditing: true, aspect: [1, 1], quality: 1 };
    const result =
      source === 'camera'
        ? await ImagePicker.launchCameraAsync(options)
        : await ImagePicker.launchImageLibraryAsync(options);
    const asset = result.canceled ? undefined : result.assets?.[0];
    if (!asset) return;
    setIsSavingAvatar(true);
    try {
      await uploadAvatar(userId, { uri: asset.uri, width: asset.width, height: asset.height });
    } catch (error) {
      console.warn('[settings] avatar upload failed', error);
      setAvatarError("Couldn't save your photo. Try again.");
    } finally {
      setIsSavingAvatar(false);
    }
  }

  function confirmRemoveAvatar() {
    if (!userId) return;
    Alert.alert('Remove your photo?', 'Your initials will show instead.', [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          setAvatarError(null);
          setIsSavingAvatar(true);
          try {
            await removeAvatar(userId);
          } catch (error) {
            console.warn('[settings] avatar remove failed', error);
            setAvatarError("Couldn't remove your photo. Try again.");
          } finally {
            setIsSavingAvatar(false);
          }
        },
      },
    ]);
  }

  // Opens your photo full screen, with Take photo and Choose from library.
  function handleAvatarPress() {
    setAvatarError(null);
    setIsPhotoViewOpen(true);
  }

  // Just fills the field, the same way typing would: isNameDirty above
  // re-derives from displayNameInput on its own, so Save appears.
  function handleRandomName() {
    setNameError(null);
    setDisplayNameInput(randomDisplayName(displayNameInput));
  }

  // Guards against a second tap while the first delete is still in
  // flight (the row is also disabled while it runs).
  async function handleDeleteAccount() {
    if (isDeletingAccount) return;
    Alert.alert(
      'Delete your account?',
      'This permanently deletes your account, your scores, and your photos. This cannot be undone.',
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Delete',
          style: 'destructive',
          onPress: async () => {
            setDeleteError(null);
            setIsDeletingAccount(true);
            try {
              const { data, error } = await supabase.functions.invoke('delete-account');
              if (error || data?.error) {
                setIsDeletingAccount(false);
                setDeleteError("Couldn't delete your account. Please try again.");
                return;
              }
              // Left true deliberately: the button should stay disabled
              // for the brief moment before the auth listener in
              // AuthContext notices the session is gone and this screen
              // unmounts, rather than flip back to enabled just before that.
              await signOut();
            } catch {
              setIsDeletingAccount(false);
              setDeleteError("Couldn't delete your account. Please try again.");
            }
          },
        },
      ]
    );
  }

  // The picker component wants a Date, but only its hour/minute matter
  // — the rest of the date is thrown away as soon as it changes.
  const timeAsDate = useMemo(() => {
    const date = new Date();
    date.setHours(hour, minute, 0, 0);
    return date;
  }, [hour, minute]);

  function handleTimeChange(event: DateTimePickerEvent, date?: Date) {
    if (Platform.OS === 'android') {
      setShowAndroidPicker(false);
      setIsTimePickerExpanded(false);
    }
    if (event.type === 'dismissed' || !date) return;
    setTime(date.getHours(), date.getMinutes());
  }

  // Used by the Save button's fade below and the reminder picker's
  // open/close animation: both skip their animation when Reduce Motion
  // is on.
  const reducedMotion = useReducedMotion();

  // The expanded height is a known fixed value (IOS_PICKER_HEIGHT), not
  // measured — Android's picker is a native dialog and renders nothing
  // inline, so its target height is just 0.
  const expandedPickerHeight = Platform.OS === 'ios' ? IOS_PICKER_HEIGHT : 0;

  const pickerHeight = useSharedValue(0);
  useEffect(() => {
    const target = isTimePickerExpanded ? expandedPickerHeight : 0;
    pickerHeight.value = reducedMotion
      ? target
      : withTiming(target, { duration: motionDuration.base, easing: motionEasing });
  }, [isTimePickerExpanded, expandedPickerHeight, reducedMotion, pickerHeight]);
  const pickerContainerStyle = useAnimatedStyle(() => ({ height: pickerHeight.value }));

  const chevronRotation = useSharedValue(0);
  useEffect(() => {
    const target = isTimePickerExpanded ? 180 : 0;
    chevronRotation.value = reducedMotion
      ? target
      : withTiming(target, { duration: motionDuration.base, easing: motionEasing });
  }, [isTimePickerExpanded, reducedMotion, chevronRotation]);
  const chevronStyle = useAnimatedStyle(() => ({ transform: [{ rotate: `${chevronRotation.value}deg` }] }));

  // Android's picker is a native dialog, not inline content — tapping
  // always (re)opens it, same as before this change. iOS just toggles
  // the inline spinner open/closed.
  function toggleTimePicker() {
    if (Platform.OS === 'android') {
      setShowAndroidPicker(true);
      setIsTimePickerExpanded(true);
      return;
    }
    setIsTimePickerExpanded((expanded) => !expanded);
  }

  // A failed link open (no browser available, malformed URL, etc.) isn't
  // worth interrupting the user over — this just logs and quietly does
  // nothing, rather than showing an error alert.
  async function handleOpenPrivacyPolicy() {
    try {
      await Linking.openURL(PRIVACY_POLICY_URL);
    } catch (err) {
      console.warn('[settings] failed to open privacy policy link', err);
    }
  }

  // "Save photos to library": whether photos kept with Gamut's camera
  // are also copied to the iPhone's photo library. On by default; null
  // until the saved choice has been read, so the switch never flickers.
  const [saveToLibrary, setSaveToLibraryState] = useState<boolean | null>(null);
  useEffect(() => {
    getSaveToLibrary().then(setSaveToLibraryState);
  }, []);
  function handleToggleSaveToLibrary(on: boolean) {
    setSaveToLibraryState(on);
    setSaveToLibrary(on);
  }

  const swipeHandlers = useTabSwipe(3);
  const switchColors = {
    trackColor: { false: colors.textPrimary + '26', true: todayTarget.hex },
    thumbColor: '#FFFFFF',
    ios_backgroundColor: colors.textPrimary + '26',
  };

  return (
    <View style={styles.screen} {...swipeHandlers}>
      <AmbientBackground hex={todayTarget.hex} />
      <AppHeader showMeta={false} />
      <TabFade>
        <Animated.ScrollView
          {...scrollProps}
          // Never let iOS add its own top inset here on a tab's first show:
          // AppHeader above already handles the safe area.
          contentInsetAdjustmentBehavior="never"
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, { paddingBottom: spacing.xxl + insets.bottom + TAB_BAR_CLEARANCE }]}
        >
          <Animated.View entering={enterRise(0)}>
            <Text style={styles.title} accessibilityRole="header">
              Settings
            </Text>
          </Animated.View>

          {/* Everything below waits for the sign-in state and the
              reminder setting, both stored on the phone, so the cards rise
              in once at their real size instead of the profile card
              appearing late and the reminder time row popping open. */}
          {isAuthLoaded && isLoaded && (
            <>
              {/* You: photo, name and email, or an invitation to sign in. */}
              {isAuthLoaded && (
                <Animated.View entering={enterRise(60)}>
                  <GlassSurface radius={24} style={styles.card}>
                    {user ? (
                      <>
                        <View style={styles.profileRow}>
                          <PressableOpacity
                            onPress={handleAvatarPress}
                            disabled={isSavingAvatar}
                            accessibilityRole="button"
                            accessibilityLabel={myAvatarUrl ? 'Change profile photo' : 'Add profile photo'}
                          >
                            <Avatar
                              name={savedName || 'Player'}
                              size={PROFILE_AVATAR}
                              url={myAvatarUrl}
                              border={userId ? (myBorders[userId] ?? null) : null}
                            />
                            <View style={[styles.cameraBadge, { borderColor: colors.background }]}>
                              {isSavingAvatar ? (
                                <ActivityIndicator size="small" color={colors.textPrimary} />
                              ) : (
                                <Ionicons name="camera" size={13} color={colors.textPrimary} />
                              )}
                            </View>
                          </PressableOpacity>
                          <View style={styles.profileText}>
                            <Text style={styles.profileName} numberOfLines={1}>
                              {savedName || ' '}
                            </Text>
                            <Text style={styles.profileEmail} numberOfLines={1}>
                              {user.email}
                            </Text>
                            <Text style={styles.profileHint}>
                              {isSavingAvatar
                                ? 'Saving your photo…'
                                : myAvatarUrl
                                  ? 'Tap your photo to change it or your border'
                                  : 'Tap the circle to add a photo'}
                            </Text>
                          </View>
                        </View>
                        {avatarError && <Text style={styles.error}>{avatarError}</Text>}

                        {profileLoadError && (
                          <View style={styles.inlineGroup}>
                            <Text style={styles.error}>Couldn&apos;t load your profile.</Text>
                            <PrimaryButton label="Try again" onPress={refreshProfile} variant="glass" />
                          </View>
                        )}

                        <View style={styles.cardDivider} />

                        {/* The name field, with Save only while there's an
                        unsaved change. */}
                        <View>
                          <TextField
                            ref={nameInputRef}
                            label="Display name"
                            value={displayNameInput}
                            onChangeText={(text) => {
                              setDisplayNameInput(text);
                              setNameError(null);
                            }}
                            onSubmitEditing={handleSaveName}
                            placeholder="Player"
                            maxLength={MAX_DISPLAY_NAME_LENGTH}
                            autoComplete="name"
                            textContentType="name"
                            accessory={
                              <PressableOpacity onPress={handleRandomName} accessibilityLabel="Random name" hitSlop={6}>
                                <GlassSurface radius={14} style={styles.randomChip}>
                                  <Ionicons name="shuffle" size={14} color={colors.textPrimary} />
                                  <Text style={styles.randomChipLabel}>Random</Text>
                                </GlassSurface>
                              </PressableOpacity>
                            }
                          />
                          {nameError && <Text style={[styles.error, styles.nameErrorSpacing]}>{nameError}</Text>}
                          {isNameDirty && (
                            <Animated.View
                              style={styles.saveRow}
                              // With Apple's glass the button doesn't fade in:
                              // its glass forms in with Apple's animation
                              // (glassFormIn) instead.
                              entering={
                                reducedMotion || LIQUID_GLASS_AVAILABLE
                                  ? undefined
                                  : FadeIn.duration(motionDuration.base).easing(motionEasing)
                              }
                              exiting={
                                reducedMotion ? undefined : FadeOut.duration(motionDuration.base).easing(motionEasing)
                              }
                            >
                              <PrimaryButton
                                label="Save name"
                                onPress={handleSaveName}
                                variant="glass"
                                tint={todayTarget.hex}
                                glassFormIn
                              />
                            </Animated.View>
                          )}
                        </View>
                      </>
                    ) : (
                      <View style={styles.inlineGroup}>
                        <Text style={styles.signedOutTitle}>Play with friends</Text>
                        <Text style={styles.cardBody}>
                          An account lets you add friends and compare rounds. The game itself never needs one.
                        </Text>
                        <PrimaryButton
                          label="Create account"
                          onPress={() => router.push('/sign-up')}
                          variant="glass"
                          tint={todayTarget.hex}
                        />
                        <PressableOpacity style={styles.textButton} onPress={() => router.push('/sign-in')}>
                          <Text style={styles.textButtonLabel}>I already have an account</Text>
                        </PressableOpacity>
                      </View>
                    )}
                  </GlassSurface>
                </Animated.View>
              )}

              {/* Notifications */}
              <Animated.View style={styles.section} entering={enterRise(120)}>
                <Text style={styles.sectionLabel}>Notifications</Text>
                <GlassSurface radius={20} style={styles.listCard}>
                  <View style={styles.listRow}>
                    <View style={styles.listRowText}>
                      <Text style={styles.rowTitle}>Daily reminder</Text>
                      <Text style={styles.rowSubtitle}>A nudge to find the day&apos;s color</Text>
                    </View>
                    <Switch value={enabled} onValueChange={setEnabled} disabled={!isLoaded} {...switchColors} />
                  </View>
                  {permissionDenied && (
                    <Text style={[styles.rowNote, styles.listInset]}>
                      Notifications are off in the iPhone Settings app. Turn them on to use this.
                    </Text>
                  )}

                  {enabled && (
                    <>
                      <View style={styles.listDivider} />
                      <PressableOpacity onPress={toggleTimePicker} style={styles.listRow}>
                        <Text style={styles.rowTitle}>Reminder time</Text>
                        <View style={styles.timeRowRight}>
                          <Text style={styles.timeValue}>{formatTime(hour, minute)}</Text>
                          <Animated.View style={chevronStyle}>
                            <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
                          </Animated.View>
                        </View>
                      </PressableOpacity>
                      <Animated.View style={[styles.pickerWrapper, pickerContainerStyle]}>
                        {Platform.OS === 'android' ? (
                          showAndroidPicker && (
                            <DateTimePicker
                              value={timeAsDate}
                              mode="time"
                              display="default"
                              onChange={handleTimeChange}
                            />
                          )
                        ) : (
                          <DateTimePicker
                            value={timeAsDate}
                            mode="time"
                            display="spinner"
                            themeVariant="dark"
                            onChange={handleTimeChange}
                            style={styles.picker}
                          />
                        )}
                      </Animated.View>
                    </>
                  )}

                  {/* Only once signed in: a signed-out account has no friend
                  activity preference to toggle. */}
                  {isAuthLoaded && user && (
                    <>
                      <View style={styles.listDivider} />
                      <View style={styles.listRow}>
                        <View style={styles.listRowText}>
                          <Text style={styles.rowTitle}>Friend activity</Text>
                          <Text style={styles.rowSubtitle}>When a friend finishes their round</Text>
                        </View>
                        <Switch
                          value={notificationsEnabled}
                          onValueChange={handleToggleNotifications}
                          disabled={!notificationsLoaded || isSavingNotifications}
                          {...switchColors}
                        />
                      </View>
                      {notificationsPermissionDenied && (
                        <Text style={[styles.rowNote, styles.listInset]}>
                          Notifications are off in the iPhone Settings app. Turn them on to use this.
                        </Text>
                      )}
                      {notificationsError && <Text style={[styles.error, styles.listInset]}>{notificationsError}</Text>}
                    </>
                  )}
                </GlassSurface>
              </Animated.View>

              {/* Camera */}
              <Animated.View style={styles.section} entering={enterRise(210)}>
                <Text style={styles.sectionLabel}>Camera</Text>
                <GlassSurface radius={20} style={styles.listCard}>
                  <View style={styles.listRow}>
                    <View style={styles.listRowText}>
                      <Text style={styles.rowTitle}>Save photos to library</Text>
                      <Text style={styles.rowSubtitle}>Photos you keep with Gamut&apos;s camera</Text>
                    </View>
                    <Switch
                      value={saveToLibrary ?? true}
                      onValueChange={handleToggleSaveToLibrary}
                      disabled={saveToLibrary === null}
                      {...switchColors}
                    />
                  </View>
                </GlassSurface>
              </Animated.View>

              {/* How it works */}
              <Animated.View entering={enterRise(240)} style={styles.bleed}>
                <CollapsibleCard title="How it works" collapseScroll={collapseScroll}>
                  {HOW_IT_WORKS.map((section) => (
                    <View key={section.title} style={styles.howRow}>
                      <Text style={styles.howTitle}>{section.title}</Text>
                      <Text style={styles.cardBody}>{section.body}</Text>
                      {section.title === GET_SCORED_TITLE && (
                        <View style={styles.legendRow}>
                          <View style={styles.legendItem}>
                            <View style={[styles.legendDot, { backgroundColor: colors.positive }]} />
                            <Text style={styles.legendLabel}>50 and up passes</Text>
                          </View>
                          <View style={styles.legendItem}>
                            <View style={[styles.legendDot, { backgroundColor: colors.signal }]} />
                            <Text style={styles.legendLabel}>Below 50 fails</Text>
                          </View>
                        </View>
                      )}
                    </View>
                  ))}
                  <PressableOpacity style={styles.introLink} onPress={() => setShowIntro(true)}>
                    <Text style={styles.introLinkLabel}>View intro again</Text>
                  </PressableOpacity>
                </CollapsibleCard>
              </Animated.View>

              {/* Account actions, kept apart at the bottom. */}
              {isAuthLoaded && user && (
                <Animated.View style={styles.section} entering={enterRise(300)}>
                  <Text style={styles.sectionLabel}>Account</Text>
                  <GlassSurface radius={20} style={styles.listCard}>
                    <PressableOpacity style={styles.listRow} onPress={() => signOut()}>
                      <Text style={styles.rowTitle}>Sign out</Text>
                      <Ionicons name="log-out-outline" size={18} color={colors.textMuted} />
                    </PressableOpacity>
                    <View style={styles.listDivider} />
                    <PressableOpacity style={styles.listRow} onPress={handleDeleteAccount} disabled={isDeletingAccount}>
                      <Text style={[styles.rowTitle, { color: colors.signal }]}>
                        {isDeletingAccount ? 'Deleting account…' : 'Delete account'}
                      </Text>
                      {isDeletingAccount ? (
                        <ActivityIndicator size="small" color={colors.signal} />
                      ) : (
                        <Ionicons name="trash-outline" size={18} color={colors.signal} />
                      )}
                    </PressableOpacity>
                  </GlassSurface>
                  {deleteError && <Text style={styles.error}>{deleteError}</Text>}
                </Animated.View>
              )}

              {/* Inside the wait too, so it never shows under the title
                  first and then gets pushed down by the cards. */}
              <Animated.View style={styles.footer} entering={enterRise(340)}>
                <PressableOpacity onPress={handleOpenPrivacyPolicy} hitSlop={8}>
                  <Text style={styles.footerLink}>Privacy policy</Text>
                </PressableOpacity>
                <Text style={styles.versionText}>{versionLabel()}</Text>
                {/* Renders nothing outside development builds. */}
                <DevResetToday />
                <DevCycleResultsPreview />
              </Animated.View>
            </>
          )}
        </Animated.ScrollView>
      </TabFade>
      <TabBarFade hex={todayTarget.hex} />

      <IntroModal visible={showIntro} onClose={() => setShowIntro(false)} />
      <ProfilePhotoModal
        visible={isPhotoViewOpen}
        name={savedName}
        url={myAvatarUrl}
        saving={isSavingAvatar}
        error={avatarError}
        onClose={() => setIsPhotoViewOpen(false)}
        onTakePhoto={() => pickAvatar('camera')}
        onChooseFromLibrary={() => pickAvatar('library')}
        onRemove={confirmRemoveAvatar}
        border={userId ? (myBorders[userId] ?? null) : null}
        borders={{
          lastCycle: currentCycle - 1,
          winnerNow: mySaved?.winnerCycle === currentCycle,
          chosen: chosenBorder,
          progress: borderProgress,
          unlockAll: borderPreview.unlockAll,
          saving: isSavingBorder,
          onChoose: chooseBorder,
        }}
        borderError={borderError}
      />
    </View>
  );
}

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    content: {
      paddingHorizontal: MARGIN,
      gap: spacing.xl,
    },
    title: {
      ...fonts.primary,
      fontSize: 28,
      lineHeight: 34,
      letterSpacing: -0.3,
      color: colors.textPrimary,
      marginTop: spacing.sm,
    },
    card: {
      padding: spacing.xl,
      gap: spacing.lg,
    },
    profileRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.lg,
    },
    cameraBadge: {
      position: 'absolute',
      right: -2,
      bottom: -2,
      width: 26,
      height: 26,
      borderRadius: 13,
      borderWidth: 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.secondarySurface,
    },
    profileText: {
      flex: 1,
      gap: 2,
    },
    profileName: {
      ...fonts.primary,
      fontSize: 22,
      lineHeight: 28,
      color: colors.textPrimary,
    },
    profileEmail: {
      ...fonts.primary,
      fontSize: 14,
      color: colors.textMuted,
    },
    profileHint: {
      ...fonts.primary,
      fontSize: 12,
      color: colors.textMuted,
      marginTop: spacing.xs,
    },
    cardDivider: {
      height: StyleSheet.hairlineWidth,
      backgroundColor: colors.textPrimary + '26',
    },
    inlineGroup: {
      gap: spacing.md,
    },
    signedOutTitle: {
      ...fonts.primaryMedium,
      fontSize: 18,
      color: colors.textPrimary,
    },
    cardBody: {
      ...fonts.primary,
      fontSize: 14,
      lineHeight: 20,
      color: colors.textMuted,
    },
    textButton: {
      alignSelf: 'center',
      paddingVertical: spacing.xs,
    },
    textButtonLabel: {
      ...fonts.primaryMedium,
      fontSize: 15,
      color: colors.textPrimary,
    },
    randomChip: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
      paddingHorizontal: spacing.md,
      height: 28,
    },
    randomChipLabel: {
      ...fonts.primaryMedium,
      fontSize: 13,
      color: colors.textPrimary,
    },
    nameErrorSpacing: {
      marginTop: spacing.sm,
    },
    saveRow: {
      marginTop: spacing.md,
    },
    section: {
      gap: spacing.md,
    },
    sectionLabel: {
      ...fonts.primaryMedium,
      fontSize: 15,
      color: colors.textMuted,
    },
    // A list of rows inside one glass card, like iOS Settings.
    listCard: {
      paddingVertical: spacing.xs,
    },
    listRow: {
      minHeight: 56,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
    listRowText: {
      flex: 1,
      gap: 2,
    },
    listDivider: {
      height: StyleSheet.hairlineWidth,
      marginLeft: spacing.lg,
      backgroundColor: colors.textPrimary + '26',
    },
    listInset: {
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.md,
    },
    rowTitle: {
      ...fonts.primary,
      fontSize: 16,
      color: colors.textPrimary,
    },
    rowSubtitle: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
    },
    rowNote: {
      ...fonts.primary,
      fontSize: 13,
      lineHeight: 18,
      color: colors.textMuted,
    },
    timeRowRight: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    timeValue: {
      ...fonts.mono,
      fontSize: 15,
      color: colors.textPrimary,
    },
    // Clips the picker so it never spills past its animated height.
    pickerWrapper: {
      overflow: 'hidden',
    },
    picker: {
      height: IOS_PICKER_HEIGHT,
      width: '100%',
    },
    // CollapsibleCard brings its own side margin; this cancels the page
    // margin so it lines up with the other cards.
    bleed: {
      marginHorizontal: -MARGIN,
    },
    howRow: {
      gap: spacing.xs,
    },
    howTitle: {
      ...fonts.primaryMedium,
      fontSize: 15,
      color: colors.textPrimary,
    },
    legendRow: {
      flexDirection: 'row',
      gap: spacing.lg,
      marginTop: spacing.xs,
    },
    legendItem: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    legendDot: {
      width: 6,
      height: 6,
      borderRadius: 3,
    },
    legendLabel: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
    },
    introLink: {
      alignSelf: 'flex-start',
    },
    introLinkLabel: {
      ...fonts.primaryMedium,
      fontSize: 15,
      color: colors.textPrimary,
    },
    error: {
      ...fonts.primary,
      fontSize: 14,
      color: colors.signal,
    },
    footer: {
      alignItems: 'center',
      gap: spacing.lg,
      paddingTop: spacing.sm,
    },
    versionText: {
      ...fonts.mono,
      fontSize: 11,
      color: colors.textMuted,
      opacity: 0.7,
    },
    footerLink: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
    },
  });
