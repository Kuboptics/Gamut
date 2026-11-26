import { Ionicons } from '@expo/vector-icons';
import DateTimePicker, { type DateTimePickerEvent } from '@react-native-community/datetimepicker';
import { useFocusEffect } from '@react-navigation/native';
import * as ImagePicker from 'expo-image-picker';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Keyboard, Linking, Platform, ScrollView, StyleSheet, Switch, TextInput, View } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeIn, FadeOut, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';

import { ActionButton } from '../../components/ActionButton';
import { AppHeader } from '../../components/AppHeader';
import { AppearanceToggle } from '../../components/AppearanceToggle';
import { Avatar } from '../../components/Avatar';
import { BodyText } from '../../components/BodyText';
import { CardTitle, cardLayoutStyles, CollapsibleCard } from '../../components/CollapsibleCard';
import { DevResetToday } from '../../components/DevResetToday';
import { Divider } from '../../components/Divider';
import { IntroModal } from '../../components/IntroModal';
import { Label } from '../../components/Label';
import { Panel } from '../../components/Panel';
import { PressableOpacity } from '../../components/PressableOpacity';
import { TabFade } from '../../components/TabFade';
import { PrimaryButton } from '../../components/PrimaryButton';
import { TextField } from '../../components/TextField';
import { PRIVACY_POLICY_URL } from '../../constants/links';
import { fonts, radius, spacing, TAB_BAR_CLEARANCE, typeScale, type ThemeColors } from '../../constants/theme';
import { motionDuration, motionEasing } from '../../constants/motion';
import { useAuth } from '../../context/AuthContext';
import { useReminder } from '../../context/ReminderContext';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { useReducedMotion } from '../../hooks/useReducedMotion';
import { useTabSwipe } from '../../hooks/useTabSwipe';
import { removeAvatar, uploadAvatar, useAvatarUrls } from '../../lib/avatars';
import { getDailyTarget } from '../../lib/dailyColor';
import { ensureProfile, updateDisplayName } from '../../lib/friends';
import { SETTINGS_POINTS_AND_BADGES_BODY } from '../../lib/pointsExplainer';
import { getExpoPushTokenAsync, requestNotificationPermissionAsync } from '../../lib/notifications';
import { fetchNotificationPreference, savePushToken, setNotificationsEnabled } from '../../lib/pushTokens';
import { randomDisplayName } from '../../lib/randomName';
import { supabase } from '../../lib/supabase';

const MAX_DISPLAY_NAME_LENGTH = 40;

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
  const todayHue = getDailyTarget().hue;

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
  const myAvatarUrl = userId ? avatarUrls[userId] : undefined;
  const [isSavingAvatar, setIsSavingAvatar] = useState(false);
  const [avatarError, setAvatarError] = useState<string | null>(null);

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

  // Just fills the field, the same way typing would — isNameDirty above
  // re-derives from displayNameInput on its own, so this naturally makes
  // Save appear without any separate dirty-flag or save call here.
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

  function handleAvatarPress() {
    const buttons: Parameters<typeof Alert.alert>[2] = [
      { text: 'Take photo', onPress: () => pickAvatar('camera') },
      { text: 'Choose from library', onPress: () => pickAvatar('library') },
    ];
    if (myAvatarUrl) buttons.push({ text: 'Remove photo', style: 'destructive', onPress: confirmRemoveAvatar });
    buttons.push({ text: 'Cancel', style: 'cancel' });
    Alert.alert('Profile photo', 'Only you and your friends can see it.', buttons);
  }

  function handleRandomName() {
    setNameError(null);
    setDisplayNameInput(randomDisplayName(displayNameInput));
  }

  // Guards against a second tap while the first delete is still in
  // flight — ActionButton has no disabled prop, so this is the only
  // thing stopping a double-submit.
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

  const swipeHandlers = useTabSwipe(3);

  return (
    <SafeAreaView style={styles.container} edges={['left', 'right']} {...swipeHandlers}>
      <AppHeader />
      <TabFade>
        <ScrollView
          // Never let iOS add its own top inset here on a tab's first show —
          // AppHeader above already handles the safe area.
          contentInsetAdjustmentBehavior="never"
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: spacing.xxl + insets.bottom + TAB_BAR_CLEARANCE },
          ]}
        >
          <Panel style={styles.body} hue={todayHue}>
            <Label>Notifications</Label>

            <View style={styles.row}>
              <View style={styles.rowLabelGroup}>
                {/* A small red "active" dot — one of this screen's signal
                    touches — only shows once the reminder is actually on,
                    echoing the countdown/live-day dot elsewhere. */}
                {enabled && <View style={styles.liveDot} />}
                <BodyText style={styles.rowLabel}>Daily reminder</BodyText>
              </View>
              <Switch
                value={enabled}
                onValueChange={setEnabled}
                disabled={!isLoaded}
                trackColor={{ false: colors.border, true: colors.textPrimary }}
                thumbColor={colors.background}
                ios_backgroundColor={colors.border}
              />
            </View>

            {permissionDenied && (
              <Label style={styles.note}>Notifications are off in system settings. Turn them on to use this</Label>
            )}

            {enabled && (
              <View style={styles.timeSection}>
                <PressableOpacity onPress={toggleTimePicker} style={styles.timeRow}>
                  <Label>Reminder time</Label>
                  <View style={styles.timeRowRight}>
                    <BodyText style={styles.timeValue}>{formatTime(hour, minute)}</BodyText>
                    <Animated.View style={chevronStyle}>
                      <Ionicons name="chevron-down" size={16} color={colors.textMuted} />
                    </Animated.View>
                  </View>
                </PressableOpacity>

                <Animated.View style={[styles.pickerWrapper, pickerContainerStyle]}>
                  {Platform.OS === 'android' ? (
                    showAndroidPicker && (
                      <DateTimePicker value={timeAsDate} mode="time" display="default" onChange={handleTimeChange} />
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
              </View>
            )}

            {/* Only once signed in, same as before this moved here — a
                signed-out account has no Friend Activity preference to
                toggle. */}
            {isAuthLoaded && user && (
              <>
                <Divider />
                <View style={styles.row}>
                  <BodyText style={styles.rowLabel}>Friend activity</BodyText>
                  <Switch
                    value={notificationsEnabled}
                    onValueChange={handleToggleNotifications}
                    disabled={!notificationsLoaded || isSavingNotifications}
                    trackColor={{ false: colors.border, true: colors.textPrimary }}
                    thumbColor={colors.background}
                    ios_backgroundColor={colors.border}
                  />
                </View>
                {notificationsPermissionDenied && (
                  <Label style={styles.note}>Notifications are off in system settings. Turn them on to use this</Label>
                )}
                {notificationsError && <BodyText style={styles.error}>{notificationsError}</BodyText>}
              </>
            )}
          </Panel>

          {/* Same panel padding, title style and title-row height as the
              "Account settings" and "How it works" cards below, so the
              three read as one set. */}
          <Panel style={cardLayoutStyles.panel} hue={todayHue}>
            <View style={cardLayoutStyles.header}>
              <CardTitle>Appearance</CardTitle>
              <AppearanceToggle />
            </View>
          </Panel>

          {isAuthLoaded && (
            <CollapsibleCard
              title="Account settings"
              // The name draft lives in this screen's state, not in the
              // card, so closing the card never loses an unsaved edit. The
              // keyboard is dismissed so it doesn't stay up over a closed card.
              onOpenChange={(open) => {
                if (!open) Keyboard.dismiss();
              }}
            >
              {/* Keeps the card's original 12pt spacing between its rows. */}
              <View style={styles.accountContent}>
                {user ? (
                  <>
                    <BodyText style={styles.rowLabel}>{user.email}</BodyText>

                    <PressableOpacity
                      style={styles.avatarRow}
                      onPress={handleAvatarPress}
                      disabled={isSavingAvatar}
                      accessibilityRole="button"
                      accessibilityLabel={myAvatarUrl ? 'Change profile photo' : 'Add profile photo'}
                    >
                      <Avatar name={savedName || 'Player'} size={56} url={myAvatarUrl} />
                      <View style={styles.avatarRowText}>
                        <BodyText style={styles.rowLabel}>Profile photo</BodyText>
                        <BodyText style={[styles.note, styles.avatarHint]}>
                          {isSavingAvatar
                            ? 'Saving…'
                            : myAvatarUrl
                              ? 'Tap to change or remove'
                              : 'Add one. Only you and your friends see it'}
                        </BodyText>
                      </View>
                      {isSavingAvatar ? (
                        <ActivityIndicator color={colors.textMuted} />
                      ) : (
                        <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
                      )}
                    </PressableOpacity>
                    {avatarError && <BodyText style={styles.error}>{avatarError}</BodyText>}

                    {profileLoadError && (
                      <>
                        <BodyText style={styles.error}>{"Couldn't load your profile."}</BodyText>
                        <PrimaryButton label="Try again" onPress={refreshProfile} />
                      </>
                    )}

                    {/* Grouped so this whole block (field, error, Save) is
                        the one child the card's own gap (see accountContent)
                        spaces against the next row. */}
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
                          <PressableOpacity
                            style={styles.randomChip}
                            onPress={handleRandomName}
                            accessibilityLabel="Random name"
                          >
                            <BodyText style={styles.randomChipLabel}>Random</BodyText>
                          </PressableOpacity>
                        }
                      />
                      {nameError && <BodyText style={[styles.error, styles.nameErrorSpacing]}>{nameError}</BodyText>}
                      {/* Only there while the name has an unsaved change, so
                          it reserves no space when hidden; the rows below move
                          down when it appears. It fades in and out with the
                          app's usual timing, or appears instantly when Reduce
                          Motion is on. */}
                      {isNameDirty && (
                        <Animated.View
                          style={styles.saveRow}
                          entering={reducedMotion ? undefined : FadeIn.duration(motionDuration.base).easing(motionEasing)}
                          exiting={reducedMotion ? undefined : FadeOut.duration(motionDuration.base).easing(motionEasing)}
                        >
                          <PressableOpacity
                            style={[styles.fullWidthButton, styles.saveButton]}
                            onPress={handleSaveName}
                          >
                            <BodyText style={[styles.fullWidthButtonLabel, styles.saveButtonLabel]}>Save</BodyText>
                          </PressableOpacity>
                        </Animated.View>
                      )}
                    </View>

                    {/* Divider plus both buttons are direct children of
                        accountContent, so its own gap (spacing.md)
                        gives equal spacing above/below the divider and
                        between the two buttons, with no extra style needed
                        for either. */}
                    <Divider />

                    <PressableOpacity
                      style={[styles.fullWidthButton, styles.signOutButton]}
                      onPress={() => signOut()}
                    >
                      <BodyText style={[styles.fullWidthButtonLabel, styles.signOutLabel]}>Sign out</BodyText>
                    </PressableOpacity>

                    <PressableOpacity
                      style={[styles.fullWidthButton, styles.deleteButton]}
                      onPress={handleDeleteAccount}
                    >
                      <BodyText style={[styles.fullWidthButtonLabel, styles.deleteLabel]}>Delete account</BodyText>
                    </PressableOpacity>
                    {deleteError && <BodyText style={styles.error}>{deleteError}</BodyText>}
                  </>
                ) : (
                  <>
                    <BodyText style={styles.note}>
                      Sign in to get ready for friends and leaderboards — the game itself never requires it.
                    </BodyText>
                    <PrimaryButton label="Create account" onPress={() => router.push('/sign-up')} />
                    <View style={styles.authButtonRow}>
                      <ActionButton label="Sign in" tone="neutral" onPress={() => router.push('/sign-in')} />
                    </View>
                  </>
                )}
              </View>
            </CollapsibleCard>
          )}

          <CollapsibleCard title="How it works">
            {HOW_IT_WORKS.map((section) => (
              <View key={section.title} style={styles.sectionRow}>
                <BodyText style={styles.sectionTitle}>{section.title}</BodyText>
                <BodyText style={styles.sectionBody}>{section.body}</BodyText>
                {section.title === GET_SCORED_TITLE && (
                  <View style={styles.scoreLegendRow}>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, styles.legendDotPass]} />
                      <Label>50%+ passes</Label>
                    </View>
                    <View style={styles.legendItem}>
                      <View style={[styles.legendDot, styles.legendDotFail]} />
                      <Label>Below 50% fails</Label>
                    </View>
                  </View>
                )}
              </View>
            ))}

            {/* The last item in the open card: replays the first-launch intro. */}
            <PressableOpacity style={styles.viewIntroLink} onPress={() => setShowIntro(true)}>
              <BodyText style={styles.link}>View intro again</BodyText>
            </PressableOpacity>
          </CollapsibleCard>

          <View style={styles.footer}>
            <PressableOpacity onPress={handleOpenPrivacyPolicy}>
              <BodyText style={[styles.privacyLink, styles.footerNote]}>Privacy policy</BodyText>
            </PressableOpacity>
            {/* Renders nothing outside development builds. */}
            <DevResetToday />
          </View>
        </ScrollView>
      </TabFade>

      <IntroModal visible={showIntro} onClose={() => setShowIntro(false)} />
    </SafeAreaView>
  );
}

const makeStyles = (colors: ThemeColors) => StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.background,
  },
  scrollContent: {
    paddingBottom: spacing.xxl,
  },
  // Layout only — the surface fill/border/radius now come from Panel.
  body: {
    flex: 1,
    marginHorizontal: spacing.lg,
    marginBottom: spacing.lg,
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.xl,
    gap: spacing.xl,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  rowLabelGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  liveDot: {
    width: 6,
    height: 6,
    backgroundColor: colors.signal,
  },
  // A row title, not a small caption, so it's a plain-case Inter
  // BodyText rather than the small tracked-uppercase Label style.
  rowLabel: {
    ...fonts.primarySemiBold,
    fontSize: typeScale.button,
  },
  note: {
    color: colors.textMuted,
  },
  avatarRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  avatarRowText: {
    flex: 1,
    gap: 2,
  },
  avatarHint: {
    fontSize: 14,
  },
  timeSection: {
    gap: spacing.sm,
  },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  timeRowRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  // A clock reading, not a hex code/score/the drop countdown, so it's
  // outside the narrowed dot-matrix rule — Inter (BodyText) instead.
  timeValue: {
    ...fonts.primarySemiBold,
    fontSize: typeScale.specimen,
    letterSpacing: -0.5,
  },
  // Clips the picker so it never visually spills past its animated
  // height while collapsing/expanding.
  pickerWrapper: {
    overflow: 'hidden',
  },
  picker: {
    height: IOS_PICKER_HEIGHT,
    width: '100%',
  },
  // The rows inside "Account settings", with the same 12pt spacing the
  // Account card used before it became collapsible.
  accountContent: {
    gap: spacing.md,
  },
  link: {
    ...fonts.primary,
    color: colors.textMuted,
    textAlign: 'center',
  },
  // Keeps the signed-out Sign In button compact and centered, like the
  // other row-level ActionButtons on this screen, instead of stretching
  // full-width the way the signed-in Sign Out/Delete buttons below do.
  authButtonRow: {
    alignItems: 'center',
  },
  error: {
    color: colors.signal,
  },
  // Same border width/padding as ActionButton's own `button` style (see
  // components/ActionButton.tsx) — not a shared import, a deliberate
  // local copy. borderRadius is a literal 8, not radius.sm/md, per this
  // chip's own spec.
  randomChip: {
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: 8,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
    borderColor: colors.textMuted,
  },
  randomChipLabel: {
    ...fonts.primarySemiBold,
    fontSize: typeScale.label,
    color: colors.textMuted,
  },
  nameErrorSpacing: {
    marginTop: spacing.sm,
  },
  // The small gap between the name field and the Save button, which only
  // exists while Save is shown.
  saveRow: {
    marginTop: spacing.sm,
  },
  // Sign Out/Delete Account/Save below: full width (via accountContent's
  // own default stretch), same height/radius/text treatment as each
  // other; only border/fill/text color differ (see signOutButton/
  // deleteButton/saveButton).
  fullWidthButton: {
    alignItems: 'center',
    borderWidth: StyleSheet.hairlineWidth,
    borderRadius: radius.sm,
    paddingVertical: spacing.md,
  },
  fullWidthButtonLabel: {
    ...fonts.primarySemiBold,
    fontSize: typeScale.label,
  },
  signOutButton: {
    borderColor: colors.textPrimary,
  },
  signOutLabel: {
    color: colors.textPrimary,
  },
  deleteButton: {
    borderColor: colors.signal,
  },
  deleteLabel: {
    color: colors.signal,
  },
  // Filled, light-fill/dark-text — same colors as PrimaryButton (the
  // Today screen's Submit Round button) and equivalent to what
  // ActionButton's own tone="neutral" + filled would produce (see the
  // report for why neither of those components is reused directly).
  saveButton: {
    backgroundColor: colors.textPrimary,
    borderColor: colors.textPrimary,
  },
  saveButtonLabel: {
    color: colors.background,
  },
  // "View Intro Again" at the bottom of the open card, on the left like
  // the text above it.
  viewIntroLink: {
    alignSelf: 'flex-start',
  },
  sectionRow: {
    gap: spacing.xs,
  },
  sectionTitle: {
    ...fonts.primarySemiBold,
    fontSize: typeScale.button,
  },
  sectionBody: {
    color: colors.textMuted,
    lineHeight: 20,
  },
  scoreLegendRow: {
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
    borderRadius: radius.sm,
  },
  legendDotPass: {
    backgroundColor: colors.positive,
  },
  legendDotFail: {
    backgroundColor: colors.signal,
  },
  footer: {
    alignItems: 'center',
    paddingHorizontal: spacing.xl,
    paddingVertical: spacing.lg,
  },
  footerNote: {
    textAlign: 'center',
  },
  // Deliberately separate from styles.link above — that one stays the
  // app's plain muted link style (still used by "View Intro Again");
  // this is the one place a link should look like a conventional
  // clickable web link (blue, underlined), since it's the one place
  // that opens an actual external URL rather than an in-app action.
  privacyLink: {
    ...fonts.primary,
    color: colors.link,
    textDecorationLine: 'underline',
    textAlign: 'center',
  },
});
