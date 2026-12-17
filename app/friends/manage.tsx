import { Ionicons } from '@expo/vector-icons';
import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useFocusEffect } from '@react-navigation/native';
import { useCallback, useState } from 'react';
import { Alert, Share, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientBackground } from '../../components/AmbientBackground';
import { Avatar as PlayerAvatar } from '../../components/Avatar';
import { BackButton } from '../../components/BackButton';
import { GlassSurface } from '../../components/GlassSurface';
import { PlaceholderBar } from '../../components/PlaceholderBar';
import { PressableOpacity } from '../../components/PressableOpacity';
import { PrimaryButton } from '../../components/PrimaryButton';
import { TextField } from '../../components/TextField';
import { motionEasing, motionReduceMotion } from '../../constants/motion';
import { fonts, spacing, type ThemeColors } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { useAvatarUrls } from '../../lib/avatars';
import { useBorders, type WornBorder } from '../../lib/borderData';
import { getDailyTarget } from '../../lib/dailyColor';
import {
  blockUser,
  ensureProfile,
  fetchBlockedUsers,
  fetchFriends,
  fetchIncomingRequests,
  fetchOutgoingRequests,
  removeFriend,
  respondToRequest,
  sendFriendRequest,
  unblockUser,
  type BlockedUser,
  type Friend,
  type IncomingRequest,
  type OutgoingRequest,
} from '../../lib/friends';
import { randomDisplayName } from '../../lib/randomName';
import { withTimeout } from '../../lib/withTimeout';

type LoadStatus = 'loading' | 'loaded' | 'failed';

// How many grey placeholder rows the Friends panel shows while loading.
const PLACEHOLDER_ROW_COUNT = 3;

// Friend codes, requests, and connections — everything that manages who
// you're friends with, tucked behind the icon button on the Friends tab
// (app/(tabs)/friends.tsx) rather than competing with the leaderboard
// for attention. Reachable only while signed in.
export default function ManageFriendsScreen() {
  const { user } = useAuth();
  const userId = user!.id;
  const todayHex = getDailyTarget().hex;
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();

  const [myCode, setMyCode] = useState<string | null>(null);
  const [friends, setFriends] = useState<Friend[]>([]);
  // Friends' profile photos (only accepted friends can see each other's).
  const avatarUrls = useAvatarUrls(
    friends.map((friend) => friend.userId),
    friends
  );
  // Your friends' borders.
  const playerBorders = useBorders(
    friends.map((friend) => friend.userId),
    null,
    friends
  );
  const [blocked, setBlocked] = useState<BlockedUser[]>([]);
  const [incoming, setIncoming] = useState<IncomingRequest[]>([]);
  const [outgoing, setOutgoing] = useState<OutgoingRequest[]>([]);
  const [loadError, setLoadError] = useState(false);
  // Where the friends list and the requests list each stand. Both start at
  // 'loading' so an empty list is never mistaken for "no friends" / "no
  // requests" before the data has arrived — the empty messages only show
  // once the matching status is 'loaded'. A refetch of an already-loaded
  // list stays 'loaded', so the rows don't flash back to placeholders.
  const [friendsStatus, setFriendsStatus] = useState<LoadStatus>('loading');
  const [requestsStatus, setRequestsStatus] = useState<LoadStatus>('loading');
  const [codeInput, setCodeInput] = useState('');
  const [sendError, setSendError] = useState<string | null>(null);
  const [sendSuccess, setSendSuccess] = useState(false);
  const [isSending, setIsSending] = useState(false);
  const [copied, setCopied] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  const refresh = useCallback(() => {
    setLoadError(false);
    // Retrying after a failure goes back to placeholders while it runs.
    setFriendsStatus((status) => (status === 'failed' ? 'loading' : status));
    setRequestsStatus((status) => (status === 'failed' ? 'loading' : status));

    // Every request below goes through withTimeout (lib/withTimeout.ts),
    // so a stalled connection ends in the error panel instead of leaving
    // "Loading your code…" or the placeholder rows up forever.

    // Only ever used as the one-time fallback name if this account's
    // profile row doesn't exist yet (see ensureProfile in lib/friends.ts)
    // — a fresh random value is safe to pass on every call, since it's
    // discarded once a profile already exists.
    withTimeout(ensureProfile(userId, randomDisplayName()))
      .then((profile) => setMyCode(profile.friendCode))
      .catch(() => setLoadError(true));
    // Incoming and sent requests share one panel, so they're loaded
    // together and the panel switches from placeholders to real rows once.
    withTimeout(Promise.all([fetchIncomingRequests(userId), fetchOutgoingRequests(userId)]))
      .then(([incomingList, outgoingList]) => {
        setIncoming(incomingList);
        setOutgoing(outgoingList);
        setRequestsStatus('loaded');
      })
      .catch(() => {
        setLoadError(true);
        setRequestsStatus('failed');
      });
    withTimeout(fetchFriends(userId))
      .then((friendList) => {
        setFriends(friendList);
        setFriendsStatus('loaded');
      })
      .catch(() => {
        setLoadError(true);
        setFriendsStatus('failed');
      });
    withTimeout(fetchBlockedUsers(userId))
      .then(setBlocked)
      .catch(() => setLoadError(true));
  }, [userId]);

  useFocusEffect(refresh);

  async function handleCopyCode() {
    if (!myCode) return;
    await Clipboard.setStringAsync(myCode);
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  }

  async function handleShareCode() {
    if (!myCode) return;
    try {
      await Share.share({ message: `Add me on Gamut. My friend code is ${myCode}` });
    } catch {
      // User cancelled the share sheet or it failed; nothing to recover.
    }
  }

  async function handleSendRequest() {
    if (isSending) return;
    Haptics.selectionAsync().catch(() => {});
    setSendError(null);
    setSendSuccess(false);
    setIsSending(true);
    try {
      const result = await sendFriendRequest(userId, codeInput);
      if (result.ok) {
        setCodeInput('');
        setSendSuccess(true);
        refresh();
      } else {
        setSendError(result.message);
      }
    } catch {
      setSendError("Couldn't send that request. Try again.");
    } finally {
      setIsSending(false);
    }
  }

  async function handleRespond(requestId: string, status: 'accepted' | 'declined') {
    if (status === 'accepted') Haptics.selectionAsync().catch(() => {});
    try {
      await respondToRequest(requestId, status);
      refresh();
    } catch {
      // Non-fatal: the request just stays pending; the user can try again.
    }
  }

  // Removing a friend is destructive (it ends the friendship for both
  // sides at once — see lib/friends.ts), so it's gated behind a
  // confirmation, same pattern as Today's "Submit Round" confirm. Unlike
  // the request accept/decline below, a failure here is surfaced rather
  // than swallowed — removeFriend throws when the delete didn't actually
  // remove anything (e.g. a missing RLS policy), and a friend silently
  // staying in the list with no explanation was exactly the bug being fixed.
  function handleRemoveFriend(friend: Friend) {
    Alert.alert(`Remove ${friend.displayName}?`, "You'll need to add each other again to reconnect.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          setRemoveError(null);
          try {
            await removeFriend(friend.id);
            refresh();
          } catch {
            setRemoveError("Couldn't remove that friend. Try again.");
          }
        },
      },
    ]);
  }

  // Blocking is heavier than removing — it also ends the friendship (see
  // lib/friends.ts's blockUser), so the confirmation spells out both
  // consequences up front rather than just one. Reuses removeError, same
  // as handleRemoveFriend above, rather than a second error state for
  // what's ultimately the same "couldn't act on this friend" case.
  function handleBlockFriend(friend: Friend) {
    Alert.alert(
      `Block ${friend.displayName}?`,
      "They won't be able to see your photos or add you again. This also removes them as a friend.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            setRemoveError(null);
            try {
              await blockUser(userId, friend.userId, friend.displayName, friend.id);
              refresh();
            } catch {
              setRemoveError("Couldn't block that user. Try again.");
            }
          },
        },
      ]
    );
  }

  // Unblocking is reversible and non-dangerous (unlike Remove/Block above)
  // — no destructive style on its confirm button, same distinction the
  // Requests panel already draws between Decline (signal) and Accept
  // (positive). Reuses removeError, same as the other two handlers above.
  function handleUnblock(blockedUser: BlockedUser) {
    Alert.alert(`Unblock ${blockedUser.displayName}?`, "They'll be able to send you a friend request again.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Unblock',
        onPress: async () => {
          setRemoveError(null);
          try {
            await unblockUser(userId, blockedUser.userId);
            refresh();
          } catch {
            setRemoveError("Couldn't unblock that user. Try again.");
          }
        },
      },
    ]);
  }

  // One "more" button per friend instead of two red buttons on every row:
  // the destructive choices live one tap away, in a system menu.
  function handleFriendMenu(friend: Friend) {
    Alert.alert(friend.displayName, undefined, [
      { text: 'Remove friend', style: 'destructive', onPress: () => handleRemoveFriend(friend) },
      { text: 'Block', style: 'destructive', onPress: () => handleBlockFriend(friend) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  const hasAnyRequests = incoming.length > 0 || outgoing.length > 0;

  return (
    <View style={styles.screen}>
      <AmbientBackground hex={todayHex} />
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <BackButton />
        <Text style={styles.headerTitle}>Manage friends</Text>
        <View style={styles.headerSpacer} />
      </View>

      <ScrollView
        contentContainerStyle={[styles.content, { paddingBottom: spacing.xxl + insets.bottom }]}
        keyboardShouldPersistTaps="handled"
      >
        {loadError && (
          <GlassSurface radius={20} style={styles.card} layout={CARD_LAYOUT}>
            <Text style={styles.error}>Couldn&apos;t load your friends.</Text>
            <PrimaryButton label="Try again" onPress={refresh} variant="glass" />
          </GlassSurface>
        )}

        {/* Your code, large and in the readout voice, with Copy and Share. */}
        <GlassSurface radius={24} style={styles.card} layout={CARD_LAYOUT}>
          <Text style={styles.cardLabel}>Your code</Text>
          {myCode ? (
            <>
              <Text style={styles.code} accessibilityLabel={`Your code: ${myCode.split('').join(' ')}`}>
                {myCode}
              </Text>
              <View style={styles.buttonRow}>
                <PrimaryButton
                  label={copied ? 'Copied' : 'Copy'}
                  onPress={handleCopyCode}
                  variant="glass"
                  style={styles.halfButton}
                />
                <PrimaryButton
                  label="Share"
                  onPress={handleShareCode}
                  variant="glass"
                  tint={todayHex}
                  style={styles.halfButton}
                />
              </View>
            </>
          ) : (
            <View accessible accessibilityLabel="Loading your code">
              <PlaceholderBar textStyle={styles.code} sampleText="ABC123" style={styles.codePlaceholder} />
            </View>
          )}
        </GlassSurface>

        {/* Add a friend by their code. */}
        <GlassSurface radius={24} style={styles.card} layout={CARD_LAYOUT}>
          <Text style={styles.cardLabel}>Add a friend</Text>
          <TextField
            label="Their code"
            value={codeInput}
            onChangeText={(text) => {
              setCodeInput(text);
              setSendError(null);
              setSendSuccess(false);
            }}
            placeholder="ABC123"
            autoCapitalize="characters"
            autoCorrect={false}
          />
          {sendError && <Text style={styles.error}>{sendError}</Text>}
          {sendSuccess && <Text style={styles.success}>Request sent</Text>}
          <PrimaryButton
            label={isSending ? 'Sending…' : 'Send request'}
            onPress={handleSendRequest}
            variant="glass"
            tint={todayHex}
            busy={isSending}
          />
        </GlassSurface>

        {/* Requests: only shown while there's something to answer or wait
            on, or while loading. */}
        {(requestsStatus === 'loading' || hasAnyRequests) && (
          <GlassSurface radius={24} style={styles.card} layout={CARD_LAYOUT}>
            <View style={styles.sectionHeader}>
              <Text style={styles.cardLabel}>Requests</Text>
              {incoming.length > 0 && <View style={styles.countDot} />}
            </View>
            {requestsStatus === 'loading' ? (
              <PlaceholderRow />
            ) : (
              <View style={styles.rowList}>
                {incoming.map((request, index) => (
                  <Animated.View key={request.id} style={styles.row} entering={rowEnter(index)}>
                    <Avatar name={request.senderDisplayName} />
                    <View style={styles.rowIdentity}>
                      <Text style={styles.rowName} numberOfLines={1}>
                        {request.senderDisplayName}
                      </Text>
                      <Text style={styles.rowMeta}>Wants to add you</Text>
                    </View>
                    <PressableOpacity
                      onPress={() => handleRespond(request.id, 'declined')}
                      hitSlop={6}
                      accessibilityLabel={`Decline ${request.senderDisplayName}`}
                    >
                      <GlassSurface radius={ROUND_BUTTON / 2} style={styles.roundButton}>
                        <Ionicons name="close" size={18} color={colors.textMuted} />
                      </GlassSurface>
                    </PressableOpacity>
                    <PressableOpacity
                      onPress={() => handleRespond(request.id, 'accepted')}
                      hitSlop={6}
                      accessibilityLabel={`Accept ${request.senderDisplayName}`}
                    >
                      <View style={[styles.roundButton, styles.acceptButton]}>
                        <Ionicons name="checkmark" size={18} color={colors.background} />
                      </View>
                    </PressableOpacity>
                  </Animated.View>
                ))}
                {outgoing.map((request, index) => (
                  <Animated.View key={request.id} style={styles.row} entering={rowEnter(incoming.length + index)}>
                    <Avatar name={request.receiverDisplayName} />
                    <View style={styles.rowIdentity}>
                      <Text style={styles.rowName} numberOfLines={1}>
                        {request.receiverDisplayName}
                      </Text>
                      <Text style={styles.rowMeta}>Request sent, waiting</Text>
                    </View>
                  </Animated.View>
                ))}
              </View>
            )}
          </GlassSurface>
        )}

        {/* Your friends, each with a "more" button for Remove or Block. */}
        <GlassSurface radius={24} style={styles.card} layout={CARD_LAYOUT}>
          <Text style={styles.cardLabel}>
            Your friends{friendsStatus === 'loaded' && friends.length > 0 ? ` · ${friends.length}` : ''}
          </Text>
          {removeError && <Text style={styles.error}>{removeError}</Text>}
          {friendsStatus === 'loading' ? (
            Array.from({ length: PLACEHOLDER_ROW_COUNT }, (_, index) => <PlaceholderRow key={index} />)
          ) : friends.length === 0 ? (
            friendsStatus === 'loaded' && <Text style={styles.note}>No friends yet. Share your code to add one.</Text>
          ) : (
            <View style={styles.rowList}>
              {friends.map((friend, index) => (
                <Animated.View key={friend.id} style={styles.row} entering={rowEnter(index)}>
                  <Avatar
                    name={friend.displayName}
                    url={avatarUrls[friend.userId]}
                    border={playerBorders[friend.userId] ?? null}
                  />
                  <View style={styles.rowIdentity}>
                    <Text style={styles.rowName} numberOfLines={1}>
                      {friend.displayName}
                    </Text>
                    {!!friend.friendCode && <Text style={styles.rowCode}>{friend.friendCode}</Text>}
                  </View>
                  <PressableOpacity
                    onPress={() => handleFriendMenu(friend)}
                    hitSlop={6}
                    accessibilityLabel={`More options for ${friend.displayName}`}
                  >
                    <GlassSurface radius={ROUND_BUTTON / 2} style={styles.roundButton}>
                      <Ionicons name="ellipsis-horizontal" size={18} color={colors.textPrimary} />
                    </GlassSurface>
                  </PressableOpacity>
                </Animated.View>
              ))}
            </View>
          )}
        </GlassSurface>

        {/* Most people never block anyone, so this card only exists once
            there's someone in it. */}
        {blocked.length > 0 && (
          <GlassSurface radius={24} style={styles.card} layout={CARD_LAYOUT}>
            <Text style={styles.cardLabel}>Blocked</Text>
            {blocked.map((blockedUser) => (
              <View key={blockedUser.userId} style={styles.row}>
                <Avatar name={blockedUser.displayName} />
                <Text style={[styles.rowName, styles.rowIdentity]} numberOfLines={1}>
                  {blockedUser.displayName}
                </Text>
                <PressableOpacity
                  onPress={() => handleUnblock(blockedUser)}
                  accessibilityLabel={`Unblock ${blockedUser.displayName}`}
                >
                  <Text style={styles.unblock}>Unblock</Text>
                </PressableOpacity>
              </View>
            ))}
          </GlassSurface>
        )}
      </ScrollView>
    </View>
  );
}

// Cards grow, shrink and move smoothly when their content changes, so
// placeholder rows replaced by a longer list never make a card jump.
const CARD_LAYOUT = LinearTransition.duration(320).easing(motionEasing).reduceMotion(motionReduceMotion);

// Rows fade in one after another, top to bottom, when they first appear.
// The stagger is capped so a long list never takes long to finish.
function rowEnter(index: number) {
  return FadeIn.duration(280)
    .delay(Math.min(index, 8) * 55)
    .easing(motionEasing)
    .reduceMotion(motionReduceMotion);
}

// A player's photo, or their initials, the same as on the roll call.
function Avatar({ name, url, border }: { name: string; url?: string; border?: WornBorder | null }) {
  // Still borders here: a long list of friends, where only the leaderboard
  // keeps the moving light.
  return <PlayerAvatar name={name} size={AVATAR_SIZE} url={url} border={border} borderStill />;
}

// A row's shape while loading, so nothing jumps when it arrives.
function PlaceholderRow() {
  const styles = useThemedStyles(makeStyles);
  return (
    <View style={styles.row} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      <View style={[styles.avatar, styles.avatarPlaceholder]} />
      <View style={styles.rowIdentity}>
        <PlaceholderBar width="50%" textStyle={styles.rowName} />
        <PlaceholderBar width="30%" textStyle={styles.rowCode} />
      </View>
    </View>
  );
}

const ROUND_BUTTON = 36;
const AVATAR_SIZE = 36;

const makeStyles = (colors: ThemeColors) =>
  StyleSheet.create({
    screen: {
      flex: 1,
      backgroundColor: colors.background,
    },
    header: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      paddingHorizontal: spacing.lg,
      paddingBottom: spacing.md,
    },
    headerTitle: {
      ...fonts.primaryMedium,
      flex: 1,
      fontSize: 17,
      color: colors.textPrimary,
      textAlign: 'center',
    },
    headerSpacer: {
      width: 32,
    },
    content: {
      paddingHorizontal: 22,
      paddingTop: spacing.sm,
      gap: spacing.lg,
    },
    card: {
      padding: spacing.xl,
      gap: spacing.lg,
    },
    cardLabel: {
      ...fonts.primaryMedium,
      fontSize: 15,
      color: colors.textMuted,
    },
    code: {
      ...fonts.mono,
      fontSize: 36,
      lineHeight: 44,
      letterSpacing: 4,
      color: colors.textPrimary,
    },
    codePlaceholder: {
      alignSelf: 'flex-start',
    },
    buttonRow: {
      flexDirection: 'row',
      gap: spacing.md,
    },
    halfButton: {
      flex: 1,
    },
    sectionHeader: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    countDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.signal,
    },
    rowList: {
      gap: spacing.md,
    },
    row: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
      minHeight: 44,
    },
    rowIdentity: {
      flex: 1,
      gap: 2,
    },
    rowName: {
      ...fonts.primaryMedium,
      fontSize: 16,
      color: colors.textPrimary,
    },
    rowMeta: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
    },
    rowCode: {
      ...fonts.mono,
      fontSize: 12,
      letterSpacing: 1,
      color: colors.textMuted,
    },
    avatar: {
      width: AVATAR_SIZE,
      height: AVATAR_SIZE,
      borderRadius: AVATAR_SIZE / 2,
      alignItems: 'center',
      justifyContent: 'center',
      backgroundColor: colors.textPrimary + '14',
      borderWidth: 1,
      borderColor: colors.textPrimary + '1F',
    },
    avatarPlaceholder: {
      backgroundColor: colors.placeholder,
      borderWidth: 0,
    },
    avatarText: {
      ...fonts.primaryMedium,
      fontSize: 13,
      color: colors.textPrimary,
    },
    roundButton: {
      width: ROUND_BUTTON,
      height: ROUND_BUTTON,
      borderRadius: ROUND_BUTTON / 2,
      alignItems: 'center',
      justifyContent: 'center',
    },
    acceptButton: {
      backgroundColor: colors.positive,
    },
    unblock: {
      ...fonts.primaryMedium,
      fontSize: 14,
      color: colors.textMuted,
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm,
    },
    note: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.textMuted,
    },
    error: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.signal,
    },
    success: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.positive,
    },
  });
