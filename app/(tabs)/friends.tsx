import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect, useIsFocused } from '@react-navigation/native';
import { useRouter } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { Alert, AppState, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Animated, { LinearTransition } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientBackground } from '../../components/AmbientBackground';
import { AppHeader } from '../../components/AppHeader';
import { Avatar } from '../../components/Avatar';
import { CycleStrip } from '../../components/CycleStrip';
import { FlameIcon } from '../../components/FlameIcon';
import { FriendThumbnails } from '../../components/FriendThumbnails';
import { GlassSurface } from '../../components/GlassSurface';
import { Medal } from '../../components/Medal';
import { PhotoViewerModal } from '../../components/PhotoViewerModal';
import { PlaceholderBar } from '../../components/PlaceholderBar';
import { PressableOpacity } from '../../components/PressableOpacity';
import { PrimaryButton } from '../../components/PrimaryButton';
import { TabFade } from '../../components/TabFade';
import { TabBarFade } from '../../components/TabBarFade';
import { BORDER_PAD_RATIO } from '../../components/AvatarBorder';
import { motionEasing, motionReduceMotion } from '../../constants/motion';
import { fonts, spacing, TAB_BAR_CLEARANCE, type ThemeColors } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { useFadeIn } from '../../hooks/useFadeIn';
import { useTabSwipe } from '../../hooks/useTabSwipe';
import { useAvatarUrls } from '../../lib/avatars';
import { primeBorders, useBorderState, type WornBorder } from '../../lib/borderData';
import { withBoardCrown } from '../../lib/borders';
import { badgeForPoints, cycleInfo, type Badge } from '../../lib/cycle';
import { getDailyTarget } from '../../lib/dailyColor';
import { blockUser, fetchFriends, fetchIncomingRequests, removeFriend, type Friend } from '../../lib/friends';
import { fetchLeaderboard, rankLeaderboard, type LeaderboardEntry } from '../../lib/leaderboard';
import { formatPoints } from '../../lib/pointsExplainer';
import { todayKey } from '../../lib/streak';
import { withTimeout } from '../../lib/withTimeout';

// The page margin from the Afterlight design.
const MARGIN = 22;
// Caps how far Dynamic Type can grow the rank and points numbers, so the
// row layout holds.
const ROW_NUMBER_MAX_FONT_SCALE = 1.2;
// How many placeholder rows show while the leaderboard loads.
const PLACEHOLDER_ROW_COUNT = 3;
// The number of players last time the board loaded, so the placeholder
// rows match it and the board barely changes size when the real rows land.
const BOARD_SIZE_KEY = 'gamut.rollCallSize';
// The board eases to its new height instead of snapping, whenever its
// content changes size (placeholders replaced, photos arriving).
const BOARD_LAYOUT = LinearTransition.duration(320).easing(motionEasing).reduceMotion(motionReduceMotion);
const AVATAR_SIZE = 40;
const RANK_COLUMN = 22;
const ROW_MEDAL_SIZE = 16;

type BoardView = 'current' | 'last';

// The Friends tab, "The roll call": this cycle's leaderboard among
// friends, as a photography community rather than an esports table. Each
// row: rank (or the crown for last cycle's winner), the player, their
// medal so far, cycle points and streak, today's score and today's
// photos. A toggle shows last cycle's final standings.
export default function FriendsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user, isLoaded: isAuthLoaded } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const userId = user?.id ?? null;
  const todayTarget = getDailyTarget();
  const { cycleNumber } = cycleInfo(todayKey());

  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  // Profile photos, checked again each time the board reloads.
  const avatarUrls = useAvatarUrls(
    leaderboard.map((entry) => entry.userId),
    leaderboard
  );
  // Players' borders, checked again each time the board reloads.
  const { worn: playerBorders, saved: savedBorders } = useBorderState(
    leaderboard.map((entry) => entry.userId),
    userId ?? null,
    leaderboard
  );
  // With last cycle's winners wearing Winner even before their own phone
  // has saved it (lib/borders.ts, withBoardCrown).
  const boardBorders: Record<string, WornBorder> = {};
  for (const entry of leaderboard) {
    const border = withBoardCrown(
      playerBorders[entry.userId] ?? null,
      entry.hasCrown,
      savedBorders[entry.userId]?.winnerCycle ?? null,
      cycleNumber
    );
    if (border) boardBorders[entry.userId] = border;
  }
  const [friends, setFriends] = useState<Friend[]>([]);
  const [hasFriends, setHasFriends] = useState(false);
  const [pendingRequestCount, setPendingRequestCount] = useState(0);
  const [loadStatus, setLoadStatus] = useState<'loading' | 'loaded' | 'failed'>('loading');
  const loadStatusRef = useRef(loadStatus);
  loadStatusRef.current = loadStatus;
  const { style: rowsFadeStyle, fadeIn: fadeInRows } = useFadeIn();
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);
  const [view, setView] = useState<BoardView>('current');
  const [placeholderCount, setPlaceholderCount] = useState(PLACEHOLDER_ROW_COUNT);

  useEffect(() => {
    if (!userId) return;
    AsyncStorage.getItem(`${BOARD_SIZE_KEY}.${userId}`)
      .then((saved) => {
        const count = Number(saved);
        if (Number.isInteger(count) && count > 0) setPlaceholderCount(Math.min(count, 12));
      })
      .catch(() => {});
  }, [userId]);

  const loadLeaderboard = useCallback(async () => {
    if (!userId) return;
    // A failed load shows the placeholders again while retrying; a
    // background refresh of an already-loaded board keeps it on screen.
    setLoadStatus((status) => (status === 'failed' ? 'loading' : status));
    fetchIncomingRequests(userId)
      .then((requests) => setPendingRequestCount(requests.length))
      .catch(() => {});
    try {
      const { friendList, entries } = await withTimeout(
        (async () => {
          const list = await fetchFriends(userId);
          const friendIds = list.map((friend) => friend.userId);
          // Borders load with the board, so rows are drawn with them from
          // the start instead of growing when they arrive.
          const [rows] = await Promise.all([fetchLeaderboard(userId, friendIds), primeBorders([userId, ...friendIds])]);
          return { friendList: list, entries: rows };
        })()
      );
      setFriends(friendList);
      setHasFriends(friendList.length > 0);
      const wasLoading = loadStatusRef.current === 'loading';
      setLeaderboard(rankLeaderboard(entries));
      setLoadStatus('loaded');
      if (friendList.length > 0) {
        AsyncStorage.setItem(`${BOARD_SIZE_KEY}.${userId}`, String(entries.length)).catch(() => {});
      }
      if (wasLoading) fadeInRows({ fromZero: true });
    } catch {
      setLoadStatus('failed');
    }
  }, [userId, fadeInRows]);

  const refresh = useCallback(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  useFocusEffect(refresh);

  // Coming back to the app while this tab is open refreshes it too.
  const isFocused = useIsFocused();
  useEffect(() => {
    const subscription = AppState.addEventListener('change', (state) => {
      if (state === 'active' && isFocused) refresh();
    });
    return () => subscription.remove();
  }, [refresh, isFocused]);

  const onRefresh = useCallback(async () => {
    setIsRefreshing(true);
    await loadLeaderboard();
    setIsRefreshing(false);
  }, [loadLeaderboard]);

  const swipeHandlers = useTabSwipe(2);
  const [viewer, setViewer] = useState<{ entry: LeaderboardEntry; index: number } | null>(null);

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

  function handleBlockFriend(friend: Friend) {
    if (!userId) return;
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

  function handleFriendMenu(friend: Friend) {
    Alert.alert(friend.displayName, undefined, [
      { text: 'Remove friend', style: 'destructive', onPress: () => handleRemoveFriend(friend) },
      { text: 'Block', style: 'destructive', onPress: () => handleBlockFriend(friend) },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  // Last cycle's final standings: same people, ranked by last cycle's
  // points, then by name.
  const rows =
    view === 'current'
      ? leaderboard
      : leaderboard
          .slice()
          .sort((a, b) => b.lastCyclePoints - a.lastCyclePoints || a.displayName.localeCompare(b.displayName));

  return (
    <View style={styles.screen} {...swipeHandlers}>
      <AmbientBackground hex={todayTarget.hex} />
      <AppHeader showMeta={false} />
      <TabFade>
        {!isAuthLoaded ? null : !userId ? (
          <View style={[styles.signedOutBody, { paddingBottom: insets.bottom + TAB_BAR_CLEARANCE }]}>
            <GlassSurface radius={24} style={styles.messageCard}>
              <Text style={styles.messageTitle}>The roll call</Text>
              <Text style={styles.messageBody}>
                Sign in to compete with friends and see their photos. The game itself never needs an account.
              </Text>
              <PrimaryButton
                label="Create account"
                onPress={() => router.push('/sign-up')}
                variant="glass"
                tint={todayTarget.hex}
              />
              <PressableOpacity onPress={() => router.push('/sign-in')}>
                <Text style={styles.link}>Already have an account? Sign in</Text>
              </PressableOpacity>
            </GlassSurface>
          </View>
        ) : (
          <ScrollView
            contentInsetAdjustmentBehavior="never"
            contentContainerStyle={[styles.content, { paddingBottom: spacing.xxl + insets.bottom + TAB_BAR_CLEARANCE }]}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={onRefresh}
                tintColor={colors.textPrimary}
                titleColor={colors.textMuted}
                colors={[colors.textPrimary]}
                progressBackgroundColor={colors.surface}
              />
            }
          >
            <View style={styles.titleBlock}>
              <View style={styles.titleRow}>
                <Text style={styles.title} accessibilityRole="header">
                  The roll call
                </Text>
                <PressableOpacity
                  dim={false}
                  onPress={() => router.push('/friends/manage')}
                  accessibilityLabel={pendingRequestCount > 0 ? 'Add friend, you have friend requests' : 'Add friend'}
                >
                  <GlassSurface radius={18} style={styles.addButton} liquid interactive>
                    <Ionicons name="person-add-outline" size={16} color={colors.textPrimary} />
                    <Text style={styles.addLabel}>Add friend</Text>
                    {pendingRequestCount > 0 && <View style={styles.pendingDot} />}
                  </GlassSurface>
                </PressableOpacity>
              </View>
              <CycleStrip />
            </View>

            {/* This cycle or last cycle's final standings. Hidden in cycle
                1, which has no last cycle. Shown while loading too, so it
                never appears late and pushes the board down. */}
            {cycleNumber > 1 && !(loadStatus === 'loaded' && !hasFriends) && loadStatus !== 'failed' && (
              <GlassSurface radius={14} style={styles.toggle} liquid kind="regular" interactive>
                {(['current', 'last'] as const).map((option) => {
                  const selected = view === option;
                  return (
                    <PressableOpacity
                      key={option}
                      style={[styles.toggleOption, selected && styles.toggleOptionSelected]}
                      onPress={() => setView(option)}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                    >
                      <Text style={[styles.toggleLabel, selected && styles.toggleLabelSelected]}>
                        {option === 'current' ? `Cycle ${cycleNumber}` : `Cycle ${cycleNumber - 1}`}
                      </Text>
                    </PressableOpacity>
                  );
                })}
              </GlassSurface>
            )}

            {loadStatus === 'failed' && (
              <GlassSurface radius={20} style={styles.messageCard}>
                <Text style={styles.errorText}>Couldn&apos;t load the roll call.</Text>
                <PrimaryButton label="Try again" onPress={refresh} variant="glass" />
              </GlassSurface>
            )}
            {removeError && (
              <GlassSurface radius={20} style={styles.messageCard}>
                <Text style={styles.errorText}>{removeError}</Text>
              </GlassSurface>
            )}

            {(loadStatus === 'loading' || (loadStatus === 'loaded' && hasFriends)) && (
              <GlassSurface radius={24} style={styles.board} layout={BOARD_LAYOUT}>
                {loadStatus === 'loading' ? (
                  Array.from({ length: placeholderCount }, (_, index) => (
                    <PlaceholderRow key={index} last={index === placeholderCount - 1} />
                  ))
                ) : (
                  <Animated.View style={rowsFadeStyle}>
                    {rows.map((entry, index) => {
                      const isYou = entry.userId === userId;
                      const matchedFriend = friends.find((friend) => friend.userId === entry.userId);
                      return (
                        <RollCallRow
                          key={entry.userId}
                          entry={entry}
                          rank={index + 1}
                          isYou={isYou}
                          view={view}
                          lastCycle={cycleNumber - 1}
                          dayHex={todayTarget.hex}
                          avatarUrl={avatarUrls[entry.userId]}
                          border={boardBorders[entry.userId] ?? null}
                          isLast={index === rows.length - 1}
                          onOpenPhoto={(photoIndex) => setViewer({ entry, index: photoIndex })}
                          onOpenProfile={() =>
                            router.push({
                              pathname: '/friend/[id]',
                              params: matchedFriend
                                ? { id: entry.userId, requestId: matchedFriend.id }
                                : { id: entry.userId },
                            })
                          }
                          onLongPress={!isYou && matchedFriend ? () => handleFriendMenu(matchedFriend) : undefined}
                        />
                      );
                    })}
                  </Animated.View>
                )}
              </GlassSurface>
            )}

            {/* Only once the load has finished, never while it runs or after
                a failure (we don't know the list is empty then). */}
            {loadStatus === 'loaded' && !hasFriends && (
              <GlassSurface radius={24} style={styles.messageCard}>
                <Text style={styles.messageTitle}>Your roll call is empty</Text>
                <Text style={styles.messageBody}>
                  Add a friend with their code to compete each cycle and see their photos.
                </Text>
                <PrimaryButton
                  label="Add friend"
                  onPress={() => router.push('/friends/manage')}
                  variant="glass"
                  tint={todayTarget.hex}
                />
              </GlassSurface>
            )}
          </ScrollView>
        )}
      </TabFade>
      <TabBarFade hex={todayTarget.hex} />

      <PhotoViewerModal
        entry={viewer?.entry ?? null}
        initialIndex={viewer?.index ?? 0}
        onClose={() => setViewer(null)}
        avatarUrls={avatarUrls}
        playerBorders={boardBorders}
      />
    </View>
  );
}

// A row's shape while the board loads, so nothing jumps when it arrives.
function PlaceholderRow({ last }: { last: boolean }) {
  const styles = useThemedStyles(makeStyles);
  return (
    <View
      style={[styles.row, !last && styles.rowDivider]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <View style={styles.rowMain}>
        <View style={styles.rankColumn}>
          <PlaceholderBar width={spacing.lg} textStyle={styles.rank} />
        </View>
        <View style={[styles.avatar, styles.avatarPlaceholder]} />
        <View style={styles.identity}>
          <PlaceholderBar width="55%" textStyle={styles.name} />
          <PlaceholderBar width="35%" textStyle={styles.meta} />
        </View>
      </View>
    </View>
  );
}

type RowProps = {
  entry: LeaderboardEntry;
  rank: number;
  isYou: boolean;
  view: BoardView;
  lastCycle: number;
  dayHex: string;
  isLast: boolean;
  avatarUrl?: string;
  // The border this player wears this cycle, if any.
  border: WornBorder | null;
  onOpenPhoto: (index: number) => void;
  onOpenProfile: () => void;
  onLongPress?: () => void;
};

// One player on the roll call. Tap to open their profile; long press a
// friend to remove or block them.
function RollCallRow({
  entry,
  rank,
  isYou,
  view,
  lastCycle,
  dayHex,
  avatarUrl,
  border,
  isLast,
  onOpenPhoto,
  onOpenProfile,
  onLongPress,
}: RowProps) {
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const name = isYou ? 'You' : entry.displayName;
  const isCurrent = view === 'current';
  const points = isCurrent ? entry.cyclePoints : entry.lastCyclePoints;
  const medal: Badge | null = isCurrent ? entry.badgeSoFar : badgeForPoints(entry.lastCyclePoints, lastCycle);
  // Last cycle's winners wear their winner's border on their avatar (see
  // docs/superpowers/specs/2026-12-17-cycle-winner-crown-design.md).

  return (
    <View
      style={[
        styles.row,
        border !== null && styles.rowBordered,
        !isLast && !isYou && styles.rowDivider,
        isYou && styles.rowYou,
      ]}
    >
      <PressableOpacity
        style={styles.rowMain}
        onPress={onOpenProfile}
        onLongPress={onLongPress}
        accessibilityLabel={`${border?.id === 'winner' ? 'Winner, ' : ''}rank ${rank}, ${name}, ${formatPoints(points)} points${
          isCurrent ? `, ${entry.streak} day streak` : ''
        }`}
      >
        <View style={styles.rankColumn}>
          <Text style={styles.rank} maxFontSizeMultiplier={ROW_NUMBER_MAX_FONT_SCALE}>
            {rank}
          </Text>
        </View>

        <Avatar
          name={entry.displayName}
          size={AVATAR_SIZE}
          url={avatarUrl}
          ringColor={isYou ? dayHex : undefined}
          border={border}
        />

        <View style={styles.identity}>
          <View style={styles.nameRow}>
            <Text style={styles.name} numberOfLines={1}>
              {name}
            </Text>
            {medal && <Medal badge={medal} size={ROW_MEDAL_SIZE} earned />}
          </View>
          <View style={styles.metaRow}>
            <Text style={styles.meta} maxFontSizeMultiplier={ROW_NUMBER_MAX_FONT_SCALE}>
              {formatPoints(points)} pts
            </Text>
            {isCurrent && (
              <>
                <Text style={styles.metaDot}>·</Text>
                <FlameIcon size={12} dimmed={entry.streak === 0} />
                <Text style={styles.meta} maxFontSizeMultiplier={ROW_NUMBER_MAX_FONT_SCALE}>
                  {entry.streak}
                </Text>
              </>
            )}
          </View>
        </View>

        {/* Today's round, labeled so the number reads as today's score:
            "Today · Pass" over "59/100", or "Today" over "Not played". */}
        {isCurrent && (
          <View style={styles.today}>
            {entry.playedToday && entry.todayAverage !== null ? (
              <>
                <Text style={styles.todayLabel}>
                  Today ·{' '}
                  <Text style={{ color: entry.passedToday ? colors.positive : colors.signal }}>
                    {entry.passedToday ? 'Pass' : 'Fail'}
                  </Text>
                </Text>
                <Text style={styles.todayScore} maxFontSizeMultiplier={ROW_NUMBER_MAX_FONT_SCALE}>
                  {entry.todayAverage}
                  <Text style={styles.todayOutOf}>/100</Text>
                </Text>
              </>
            ) : (
              <>
                <Text style={styles.todayLabel}>Today</Text>
                <Text style={styles.todayNotYet}>Not played</Text>
              </>
            )}
          </View>
        )}
      </PressableOpacity>

      {/* Today's photos, under the name, for everyone who has played. */}
      {isCurrent && entry.playedToday && (
        <FriendThumbnails urls={entry.thumbnailUrls} style={styles.thumbnails} onPressPhoto={onOpenPhoto} />
      )}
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
    titleBlock: {
      gap: spacing.lg,
      marginTop: spacing.sm,
    },
    titleRow: {
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'space-between',
      gap: spacing.md,
    },
    title: {
      ...fonts.primary,
      flexShrink: 1,
      fontSize: 28,
      lineHeight: 34,
      letterSpacing: -0.3,
      color: colors.textPrimary,
    },
    addButton: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
      height: 36,
      paddingHorizontal: spacing.md,
    },
    addLabel: {
      ...fonts.primaryMedium,
      fontSize: 14,
      color: colors.textPrimary,
    },
    pendingDot: {
      width: 8,
      height: 8,
      borderRadius: 4,
      backgroundColor: colors.signal,
    },
    toggle: {
      flexDirection: 'row',
      padding: spacing.xs,
      gap: spacing.xs,
    },
    toggleOption: {
      flex: 1,
      height: 32,
      // The switch's corner (14) minus its padding (4), so the corners nest.
      borderRadius: 10,
      alignItems: 'center',
      justifyContent: 'center',
    },
    // A soft lit bead under the chosen cycle, like the active lens in the
    // camera's zoom pill.
    toggleOptionSelected: {
      backgroundColor: colors.textPrimary + '24',
      borderWidth: StyleSheet.hairlineWidth,
      borderColor: colors.textPrimary + '38',
      borderCurve: 'continuous',
    },
    toggleLabel: {
      ...fonts.primaryMedium,
      fontSize: 14,
      color: colors.textMuted,
    },
    toggleLabelSelected: {
      color: colors.textPrimary,
    },
    board: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.sm,
    },
    row: {
      paddingHorizontal: spacing.sm,
      paddingVertical: spacing.md,
      borderRadius: 16,
      borderCurve: 'continuous',
      borderWidth: 1,
      borderColor: 'transparent',
    },
    // A row whose avatar wears a winner's border: a little more room above
    // and below, so the border and its glow stay inside the row.
    rowBordered: {
      paddingVertical: Math.round(AVATAR_SIZE * BORDER_PAD_RATIO) + spacing.xs,
    },
    rowDivider: {
      borderBottomColor: colors.textPrimary + '14',
      borderBottomWidth: StyleSheet.hairlineWidth,
    },
    // Your own row: a soft glass fill, no frame. Your avatar carries the
    // day's color instead (see RollCallRow).
    rowYou: {
      backgroundColor: colors.textPrimary + '12',
      marginVertical: spacing.xs,
    },
    rowMain: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.md,
    },
    rankColumn: {
      width: RANK_COLUMN,
      alignItems: 'center',
    },
    rank: {
      ...fonts.mono,
      fontSize: 15,
      lineHeight: 20,
      color: colors.textMuted,
      fontVariant: ['tabular-nums'],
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
    identity: {
      flex: 1,
      gap: 2,
    },
    nameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.sm,
    },
    name: {
      ...fonts.primaryMedium,
      flexShrink: 1,
      fontSize: 16,
      color: colors.textPrimary,
    },
    metaRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    meta: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
      fontVariant: ['tabular-nums'],
    },
    metaDot: {
      ...fonts.primary,
      fontSize: 13,
      color: colors.textMuted,
    },
    today: {
      alignItems: 'flex-end',
      gap: 2,
    },
    todayLabel: {
      ...fonts.primary,
      fontSize: 11,
      color: colors.textMuted,
    },
    todayOutOf: {
      ...fonts.light,
      fontSize: 13,
      color: colors.textMuted,
    },
    todayScore: {
      ...fonts.light,
      fontSize: 22,
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    todayNotYet: {
      ...fonts.primary,
      fontSize: 14,
      lineHeight: 26,
      color: colors.textMuted,
    },
    // Lined up under the name: rank column + gap + avatar + gap.
    thumbnails: {
      marginTop: spacing.md,
      marginLeft: RANK_COLUMN + spacing.md + AVATAR_SIZE + spacing.md,
    },
    signedOutBody: {
      flex: 1,
      justifyContent: 'center',
      paddingHorizontal: MARGIN,
    },
    messageCard: {
      padding: spacing.xl,
      gap: spacing.lg,
    },
    messageTitle: {
      ...fonts.primary,
      fontSize: 22,
      color: colors.textPrimary,
    },
    messageBody: {
      ...fonts.primary,
      fontSize: 15,
      lineHeight: 22,
      color: colors.textMuted,
    },
    errorText: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.signal,
    },
    link: {
      ...fonts.primary,
      fontSize: 14,
      color: colors.textMuted,
      textAlign: 'center',
    },
  });
