import { Ionicons } from '@expo/vector-icons';
import { useFocusEffect } from '@react-navigation/native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useState } from 'react';
import { ActivityIndicator, Alert, ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { AmbientBackground } from '../../components/AmbientBackground';
import { Avatar } from '../../components/Avatar';
import { AvatarPreviewModal } from '../../components/AvatarPreviewModal';
import { BackButton } from '../../components/BackButton';
import { FlameIcon } from '../../components/FlameIcon';
import { GlassSurface } from '../../components/GlassSurface';
import { Medal } from '../../components/Medal';
import { MedalProgress } from '../../components/MedalProgress';
import { PressableOpacity } from '../../components/PressableOpacity';
import { motionEasing, motionReduceMotion } from '../../constants/motion';
import { fonts, spacing, type ThemeColors } from '../../constants/theme';
import { useAuth } from '../../context/AuthContext';
import { useHistory, type DayRecord } from '../../context/HistoryContext';
import { useTheme, useThemedStyles } from '../../context/ThemeContext';
import { useAvatarUrls } from '../../lib/avatars';
import { badgeForPoints, cycleInfo, cyclePoints, type Badge } from '../../lib/cycle';
import { getDailyTarget } from '../../lib/dailyColor';
import { blockUser, removeFriend } from '../../lib/friends';
import { fetchFriendHistory, type FriendHistory } from '../../lib/friendProfile';
import { todayKey } from '../../lib/streak';

// The page margin from the Afterlight design.
const MARGIN = 22;
// The most past medals shown, newest first.
const PAST_MEDALS_SHOWN = 6;
// About 30% larger than the earlier 72, so the photo reads as a portrait.
const AVATAR_SIZE = 94;

// A day's average, rounded the same way the result screen does.
function dayAverage(record: DayRecord): number {
  if (record.scores.length === 0) return 0;
  return Math.round(record.scores.reduce((sum, score) => sum + score, 0) / record.scores.length);
}

function enterRise(delay: number) {
  return FadeInDown.duration(360).delay(delay).easing(motionEasing).reduceMotion(motionReduceMotion);
}

// A friend's profile (or your own, from your row on the roll call): kept
// to what matters this cycle. Who they are, today's round, their medal
// progress, how you compare with them this cycle, the medals they earned
// in past cycles, and their streak. Friends can be removed or blocked from the
// "more" menu.
export default function FriendProfileScreen() {
  const { id, requestId } = useLocalSearchParams<{
    id: string;
    requestId?: string;
  }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { user } = useAuth();
  const { colors } = useTheme();
  const styles = useThemedStyles(makeStyles);
  const isOwnProfile = id === user?.id;
  const todayTarget = getDailyTarget();

  const [history, setHistory] = useState<FriendHistory | null>(null);
  const avatarUrls = useAvatarUrls(id ? [id] : [], history);
  const [loadError, setLoadError] = useState(false);
  const [removeError, setRemoveError] = useState<string | null>(null);

  useFocusEffect(
    useCallback(() => {
      if (!id) return;
      let cancelled = false;
      setLoadError(false);
      fetchFriendHistory(id)
        .then((result) => {
          if (!cancelled) setHistory(result);
        })
        .catch(() => {
          if (!cancelled) setLoadError(true);
        });
      return () => {
        cancelled = true;
      };
    }, [id])
  );

  const displayName = history?.displayName ?? '';

  function handleRemove() {
    if (!requestId) return;
    Alert.alert(`Remove ${displayName}?`, "You'll need to add each other again to reconnect.", [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: async () => {
          setRemoveError(null);
          try {
            await removeFriend(requestId);
            router.back();
          } catch {
            setRemoveError("Couldn't remove that friend. Try again.");
          }
        },
      },
    ]);
  }

  function handleBlock() {
    if (!requestId || !user) return;
    Alert.alert(
      `Block ${displayName}?`,
      "They won't be able to see your photos or add you again. This also removes them as a friend.",
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Block',
          style: 'destructive',
          onPress: async () => {
            setRemoveError(null);
            try {
              await blockUser(user.id, id, displayName, requestId);
              router.back();
            } catch {
              setRemoveError("Couldn't block that user. Try again.");
            }
          },
        },
      ]
    );
  }

  function handleMore() {
    Alert.alert(displayName, undefined, [
      { text: 'Remove friend', style: 'destructive', onPress: handleRemove },
      { text: 'Block', style: 'destructive', onPress: handleBlock },
      { text: 'Cancel', style: 'cancel' },
    ]);
  }

  return (
    <View style={styles.screen}>
      <AmbientBackground hex={todayTarget.hex} />
      <View style={[styles.header, { paddingTop: insets.top + spacing.sm }]}>
        <BackButton />
        {!isOwnProfile && requestId ? (
          <PressableOpacity onPress={handleMore} hitSlop={6} accessibilityLabel="More options">
            <GlassSurface radius={18} style={styles.moreButton}>
              <Ionicons name="ellipsis-horizontal" size={18} color={colors.textPrimary} />
            </GlassSurface>
          </PressableOpacity>
        ) : (
          <View style={styles.moreButton} />
        )}
      </View>

      {removeError && <Text style={styles.errorBanner}>{removeError}</Text>}

      {loadError ? (
        <View style={styles.centerBody}>
          <GlassSurface radius={20} style={styles.messageCard}>
            <Text style={styles.error}>Couldn&apos;t load this profile.</Text>
          </GlassSurface>
        </View>
      ) : history === null ? (
        <View style={styles.centerBody}>
          <ActivityIndicator color={colors.textMuted} />
        </View>
      ) : (
        <ProfileBody
          history={history}
          isOwnProfile={isOwnProfile}
          bottomInset={insets.bottom}
          avatarUrl={id ? avatarUrls[id] : undefined}
        />
      )}
    </View>
  );
}

function ProfileBody({
  history,
  isOwnProfile,
  bottomInset,
  avatarUrl,
}: {
  history: FriendHistory;
  isOwnProfile: boolean;
  bottomInset: number;
  avatarUrl?: string;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const today = todayKey();
  const { cycleNumber, daysLeft } = cycleInfo(today);
  const todayHex = getDailyTarget().hex;
  const { history: myHistory } = useHistory();
  const [isPhotoPreviewOpen, setIsPhotoPreviewOpen] = useState(false);

  const rows = history.days.map((day) => ({
    date_key: day.dateKey,
    average: day.average,
  }));
  const dayByKey = new Map(history.days.map((day) => [day.dateKey, day]));
  const points = cyclePoints(rows, cycleNumber);
  const { startKey } = cycleInfo(today);
  const playedThisCycle = history.days.filter((day) => day.dateKey >= startKey && day.dateKey <= today).length;
  const todayDay = dayByKey.get(today);

  // You and them this cycle, as of today: whoever has more cycle points
  // is ahead.
  const myRows = Object.entries(myHistory).map(([dateKey, record]) => ({
    date_key: dateKey,
    average: dayAverage(record),
  }));
  const myPoints = cyclePoints(myRows, cycleNumber);
  const pointsTotal = myPoints + points;
  const myShare = pointsTotal > 0 ? myPoints / pointsTotal : 0.5;
  const lead = Math.abs(myPoints - points);
  const leader: 'you' | 'them' | 'tie' = myPoints > points ? 'you' : points > myPoints ? 'them' : 'tie';
  const verdict =
    pointsTotal === 0
      ? 'No points for either of you yet this cycle.'
      : leader === 'tie'
        ? "You're tied."
        : `${leader === 'you' ? "You're" : `${history.displayName} is`} ahead by ${lead.toLocaleString('en-US')} ${lead === 1 ? 'point' : 'points'}.`;

  // The medal earned in each finished cycle, newest first, judged by that
  // cycle's own thresholds. Cycles without a medal are left out.
  const pastMedals: { cycle: number; badge: Badge }[] = [];
  for (let cycle = cycleNumber - 1; cycle >= 1; cycle -= 1) {
    const badge = badgeForPoints(cyclePoints(rows, cycle), cycle);
    if (badge) pastMedals.push({ cycle, badge });
  }

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="never"
      contentContainerStyle={[styles.content, { paddingBottom: spacing.xxl + bottomInset }]}
    >
      {/* Who */}
      <Animated.View style={styles.identity} entering={enterRise(0)}>
        {/* Tap the photo for a larger preview (only when there is a photo). */}
        <PressableOpacity
          onPress={() => setIsPhotoPreviewOpen(true)}
          disabled={!avatarUrl}
          accessibilityRole={avatarUrl ? 'button' : undefined}
          accessibilityLabel={avatarUrl ? 'View profile photo' : undefined}
          style={styles.avatar}
        >
          <Avatar
            name={history.displayName}
            size={AVATAR_SIZE}
            url={avatarUrl}
            ringColor={isOwnProfile ? todayHex : undefined}
          />
        </PressableOpacity>
        <Text style={styles.name} numberOfLines={1}>
          {isOwnProfile ? 'You' : history.displayName}
        </Text>
        {!!history.friendCode && <Text style={styles.code}>{history.friendCode}</Text>}
        <GlassSurface radius={16} style={styles.todayPill}>
          {todayDay ? (
            <Text style={styles.todayText}>
              Today · {todayDay.average}/100{' '}
              <Text
                style={{
                  color: todayDay.outcome === 'passed' ? colors.positive : colors.signal,
                }}
              >
                {todayDay.outcome === 'passed' ? 'Pass' : 'Fail'}
              </Text>
            </Text>
          ) : (
            <Text style={styles.todayText}>Today · Not played</Text>
          )}
        </GlassSurface>
      </Animated.View>

      {/* This cycle's medal progress */}
      <Animated.View entering={enterRise(60)}>
        <MedalProgress
          points={points}
          playedCount={playedThisCycle}
          availableDays={daysLeft + (todayDay ? 0 : 1)}
          hex={todayHex}
          who={isOwnProfile ? 'you' : 'them'}
        />
      </Animated.View>

      {/* You and them this cycle */}
      {!isOwnProfile && (
        <Animated.View style={styles.section} entering={enterRise(120)}>
          <Text style={styles.sectionLabel}>Cycle {cycleNumber} so far</Text>
          <GlassSurface radius={20} style={styles.versusCard}>
            <View style={styles.versusRow}>
              <VersusSide
                name="You"
                points={myPoints}
                outcome={pointsTotal === 0 ? 'tie' : leader === 'you' ? 'ahead' : leader === 'tie' ? 'tie' : 'behind'}
              />
              <VersusSide
                name={history.displayName}
                points={points}
                outcome={pointsTotal === 0 ? 'tie' : leader === 'them' ? 'ahead' : leader === 'tie' ? 'tie' : 'behind'}
                alignEnd
              />
            </View>
            <View style={styles.versusBar}>
              <View
                style={{
                  flex: Math.max(0.02, myShare),
                  backgroundColor: todayHex,
                }}
              />
              <View
                style={{
                  flex: Math.max(0.02, 1 - myShare),
                  backgroundColor: colors.textPrimary + '40',
                }}
              />
            </View>
            <Text style={styles.versusNote}>{verdict}</Text>
          </GlassSurface>
        </Animated.View>
      )}

      {/* Past medals */}
      <Animated.View style={styles.section} entering={enterRise(180)}>
        <Text style={styles.sectionLabel}>Past medals</Text>
        {pastMedals.length === 0 ? (
          <Text style={styles.note}>No medals yet. They are awarded at the end of each cycle.</Text>
        ) : (
          <View style={styles.medalRow}>
            {pastMedals.slice(0, PAST_MEDALS_SHOWN).map((medal) => (
              <View
                key={medal.cycle}
                style={styles.medalCell}
                accessibilityLabel={`Cycle ${medal.cycle}, ${medal.badge}`}
              >
                <Medal badge={medal.badge} size={40} earned />
                <Text style={styles.medalCycle}>Cycle {medal.cycle}</Text>
              </View>
            ))}
          </View>
        )}
      </Animated.View>

      {/* Streak and days played */}
      <Animated.View entering={enterRise(240)}>
        <GlassSurface radius={20} style={styles.statsBar}>
          <View style={styles.stat}>
            <FlameIcon size={16} dimmed={history.streak === 0} />
            <Text style={styles.statText}>{history.streak} day streak</Text>
          </View>
          <View style={styles.statDivider} />
          <View style={styles.stat}>
            <Text style={styles.statText}>
              {history.days.length}{' '}
              <Text style={styles.statDim}>{history.days.length === 1 ? 'day' : 'days'} played</Text>
            </Text>
          </View>
        </GlassSurface>
      </Animated.View>
      <AvatarPreviewModal
        visible={isPhotoPreviewOpen}
        name={isOwnProfile ? 'You' : history.displayName}
        url={avatarUrl}
        onClose={() => setIsPhotoPreviewOpen(false)}
      />
    </ScrollView>
  );
}

// One player's side of the rivalry card: their name with a tick when
// ahead or a cross when behind, and their cycle points.
function VersusSide({
  name,
  points,
  outcome,
  alignEnd = false,
}: {
  name: string;
  points: number;
  outcome: 'ahead' | 'behind' | 'tie';
  alignEnd?: boolean;
}) {
  const styles = useThemedStyles(makeStyles);
  const { colors } = useTheme();
  const icon =
    outcome === 'ahead' ? (
      <Ionicons name="checkmark-circle" size={18} color={colors.positive} />
    ) : outcome === 'behind' ? (
      <Ionicons name="close-circle" size={18} color={colors.signal} />
    ) : null;
  const label = outcome === 'ahead' ? 'ahead' : outcome === 'behind' ? 'behind' : 'tied';
  return (
    <View
      style={[styles.versusSide, alignEnd && styles.versusSideRight]}
      accessible
      accessibilityLabel={`${name}, ${points} points, ${label}`}
    >
      <View style={[styles.versusNameRow, alignEnd && styles.versusNameRowRight]}>
        {!alignEnd && icon}
        <Text style={styles.versusName} numberOfLines={1}>
          {name}
        </Text>
        {alignEnd && icon}
      </View>
      <View style={styles.versusPointsLine}>
        <Text style={styles.versusPoints}>{points.toLocaleString('en-US')}</Text>
        <Text style={styles.versusUnit}>pts</Text>
      </View>
    </View>
  );
}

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
      paddingBottom: spacing.sm,
    },
    moreButton: {
      width: 36,
      height: 36,
      alignItems: 'center',
      justifyContent: 'center',
    },
    content: {
      paddingHorizontal: MARGIN,
      gap: spacing.xl,
    },
    identity: {
      alignItems: 'center',
      gap: spacing.sm,
    },
    avatar: {
      marginBottom: spacing.xs,
    },
    name: {
      ...fonts.primary,
      fontSize: 26,
      color: colors.textPrimary,
    },
    code: {
      ...fonts.mono,
      fontSize: 13,
      letterSpacing: 2,
      color: colors.textMuted,
    },
    todayPill: {
      marginTop: spacing.sm,
      paddingHorizontal: spacing.lg,
      paddingVertical: spacing.sm,
    },
    todayText: {
      ...fonts.primary,
      fontSize: 14,
      color: colors.textPrimary,
    },
    section: {
      gap: spacing.md,
    },
    sectionLabel: {
      ...fonts.primaryMedium,
      fontSize: 15,
      color: colors.textMuted,
    },
    versusCard: {
      padding: spacing.xl,
      gap: spacing.lg,
    },
    versusRow: {
      flexDirection: 'row',
      gap: spacing.lg,
    },
    versusSide: {
      flex: 1,
      gap: spacing.xs,
    },
    versusSideRight: {
      alignItems: 'flex-end',
    },
    versusNameRow: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: spacing.xs,
    },
    versusNameRowRight: {
      justifyContent: 'flex-end',
    },
    versusName: {
      ...fonts.primaryMedium,
      fontSize: 15,
      color: colors.textPrimary,
      flexShrink: 1,
    },
    versusPointsLine: {
      flexDirection: 'row',
      alignItems: 'baseline',
      gap: spacing.xs,
    },
    versusUnit: {
      ...fonts.light,
      fontSize: 15,
      color: colors.textMuted,
    },
    versusPoints: {
      ...fonts.light,
      fontSize: 32,
      lineHeight: 38,
      letterSpacing: -0.5,
      color: colors.textPrimary,
      fontVariant: ['tabular-nums'],
    },
    versusBar: {
      height: 6,
      borderRadius: 3,
      overflow: 'hidden',
      flexDirection: 'row',
      gap: 2,
    },
    versusNote: {
      ...fonts.primaryMedium,
      fontSize: 15,
      lineHeight: 20,
      color: colors.textPrimary,
    },
    medalRow: {
      flexDirection: 'row',
      flexWrap: 'wrap',
      gap: spacing.lg,
    },
    medalCell: {
      alignItems: 'center',
      gap: spacing.xs,
    },
    medalCycle: {
      ...fonts.mono,
      fontSize: 11,
      color: colors.textMuted,
    },
    note: {
      ...fonts.primary,
      fontSize: 14,
      color: colors.textMuted,
    },
    statsBar: {
      height: 56,
      flexDirection: 'row',
      alignItems: 'center',
    },
    stat: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      justifyContent: 'center',
      gap: spacing.sm,
    },
    statDivider: {
      width: StyleSheet.hairlineWidth,
      height: 24,
      backgroundColor: colors.textPrimary + '33',
    },
    statText: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.textPrimary,
    },
    statDim: {
      color: colors.textMuted,
    },
    centerBody: {
      flex: 1,
      justifyContent: 'center',
      paddingHorizontal: MARGIN,
    },
    messageCard: {
      padding: spacing.xl,
      alignItems: 'center',
    },
    error: {
      ...fonts.primary,
      fontSize: 15,
      color: colors.signal,
    },
    errorBanner: {
      ...fonts.primary,
      fontSize: 14,
      color: colors.signal,
      textAlign: 'center',
      paddingHorizontal: MARGIN,
      paddingBottom: spacing.sm,
    },
  });
