import React, { useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  ImageBackground,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Scale,
  Users,
  CalendarClock,
  FilePlus2,
  UserPlus,
  FolderOpen,
  Gavel,
  Landmark,
  Clock,
  Calendar,
  CalendarDays,
  Briefcase,
  CheckCircle2,
  TrendingUp,
  ChevronRight,
  ArrowUpRight,
  type LucideIcon,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { AppCard } from '@/components/ui/AppCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { useAuth } from '@/store/AuthContext';
import { casesService } from '@/services/cases.service';
import { colors, spacing, typography, radii, shadows } from '@/theme';

// Wikimedia Commons images — check source file pages below for license/attribution details
const IMAGE_ASSETS = {
  heroJusticeBg:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c1/The_scales_of_justice_%284984060658%29.jpg/1280px-The_scales_of_justice_%284984060658%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=index&utm_content=thumbnail',
  courthouseColumnsBg:
    'https://upload.wikimedia.org/wikipedia/commons/1/13/North_on_main_floor_of_Historic_Utah_County_Courthouse%2C_Jul_15.jpg?utm_source=commons.wikimedia.org&utm_campaign=index&utm_content=original',
} as const;

const IMAGE_HEADERS =
  Platform.OS === 'web'
    ? undefined
    : { 'User-Agent': 'AdvocateCaseHub/1.0 (mobile-app)' };

type QuickActionItem = {
  id: string;
  label: string;
  Icon: LucideIcon;
  route:
    | '/(app)/cases/new'
    | '/(app)/clients/new'
    | '/(app)/documents'
    | '/(app)/cause-list';
  featured?: boolean;
};

const QUICK_ACTIONS: QuickActionItem[] = [
  {
    id: 'new-case',
    label: 'New Case',
    Icon: FilePlus2,
    route: '/(app)/cases/new',
    featured: true,
  },
  {
    id: 'add-client',
    label: 'Add Client',
    Icon: UserPlus,
    route: '/(app)/clients/new',
  },
  {
    id: 'documents',
    label: 'Documents',
    Icon: FolderOpen,
    route: '/(app)/documents',
  },
  {
    id: 'cause-list',
    label: 'Cause List',
    Icon: Gavel,
    route: '/(app)/cause-list',
  },
];

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good Morning';
  if (hour < 17) return 'Good Afternoon';
  return 'Good Evening';
}

export default function DashboardScreen() {
  const router = useRouter();
  const { width } = useWindowDimensions();
  const { session } = useAuth();
  const user = session?.user;

  const isCompact = width < 360;
  const isTablet = width >= 680;

  const {
    data: metrics,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['dashboard-metrics'],
    queryFn: () => casesService.getDashboardMetrics(),
  });

  useFocusEffect(
    useCallback(() => {
      refetch();
    }, [refetch])
  );

  const greeting = useMemo(() => getTimeGreeting(), []);

  const initials = user?.name
    ? user.name
        .trim()
        .split(/\s+/)
        .map((part) => part[0])
        .join('')
        .slice(0, 2)
        .toUpperCase()
    : 'AC';

  if (isError) {
    return (
      <ScreenContainer scrollable>
        <ErrorState
          title="Dashboard Unavailable"
          message={error?.message || 'Failed to load authorized practice metrics.'}
          onRetry={() => refetch()}
        />
      </ScreenContainer>
    );
  }

  const nextHearingIsUrgent = Boolean(
    metrics?.nextHearing &&
      (metrics.nextHearing.urgent || metrics.nextHearing.daysUntil <= 1)
  );

  return (
    <ScreenContainer
      scrollable
      contentContainerStyle={
        isTablet
          ? { ...styles.containerContent, ...styles.tabletContent }
          : styles.containerContent
      }
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={() => {
            void refetch();
          }}
          colors={[colors.primaryDark]}
          tintColor={colors.primaryDark}
        />
      }
    >
      {/* Header Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => router.push('/(app)/(tabs)/profile')}
          style={styles.profileCluster}
          accessibilityRole="button"
          accessibilityLabel="View advocate profile"
        >
          <View style={styles.avatarRing}>
            <View
              style={[
                styles.avatarMini,
                isCompact && styles.avatarMiniCompact,
              ]}
            >
              <Text style={styles.avatarMiniText}>{initials}</Text>
            </View>
          </View>
          <View style={styles.greetingCol}>
            <Text style={styles.greetingLabel} numberOfLines={1}>
              {greeting}
            </Text>
            <Text
              style={[styles.userName, isCompact && styles.userNameCompact]}
              numberOfLines={1}
            >
              {user?.name || 'Counsel'}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.bellButton}
          onPress={() => router.push('/(app)/notifications')}
          activeOpacity={0.75}
          accessibilityRole="button"
          accessibilityLabel="Notifications"
        >
          <Bell size={20} color={colors.textPrimary} strokeWidth={1.8} />
          <View style={styles.notificationDot} />
        </TouchableOpacity>
      </View>

      {/* Hero Summary Card with Background Image & High-Contrast Scrim */}
      {isLoading ? (
        <View style={[styles.heroSkeleton, isCompact && styles.heroPaddingCompact]}>
          <Skeleton height={16} width="38%" style={{ marginBottom: 14 }} />
          <Skeleton height={44} width="28%" style={{ marginBottom: 16 }} />
          <Skeleton height={14} width="60%" />
        </View>
      ) : (
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={() => router.push('/(app)/(tabs)/cases')}
          style={styles.heroCardShell}
          accessibilityRole="button"
          accessibilityLabel={`Active Cases ${metrics?.activeCasesCount || 0}`}
        >
          <ImageBackground
            source={{ uri: IMAGE_ASSETS.heroJusticeBg, headers: IMAGE_HEADERS }}
            resizeMode="cover"
            style={styles.heroBg}
            imageStyle={styles.heroBgImage}
          >
            <View style={styles.heroScrim} />
            <View style={styles.heroEdgeGlow} />

            <View style={[styles.heroInner, isCompact && styles.heroPaddingCompact]}>
              <View style={styles.heroHeaderRow}>
                <View style={styles.heroBadge}>
                  <View style={styles.liveDot} />
                  <Text style={styles.heroBadgeText}>PRACTICE OVERVIEW</Text>
                </View>

                <View style={styles.heroIconFrame}>
                  <Scale
                    size={20}
                    color={colors.lavenderSoft}
                    strokeWidth={1.75}
                  />
                </View>
              </View>

              <View style={styles.heroMetricBlock}>
                <Text
                  style={[
                    styles.heroMetricValue,
                    isCompact && styles.heroMetricValueCompact,
                  ]}
                >
                  {metrics ? String(metrics.activeCasesCount) : '0'}
                </Text>

                <View style={styles.heroMetricMeta}>
                  <Text style={styles.heroMetricTitle}>Active Cases</Text>
                  <View style={styles.heroPill}>
                    <Text style={styles.heroPillText} numberOfLines={1}>
                      {metrics?.todayCasesCount
                        ? `${metrics.todayCasesCount} listed today`
                        : 'Docket synced'}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.heroFooter}>
                <Text style={styles.heroFooterText} numberOfLines={1}>
                  {metrics && metrics.upcomingHearingsCount > 0
                    ? `${metrics.upcomingHearingsCount} upcoming hearing${
                        metrics.upcomingHearingsCount === 1 ? '' : 's'
                      } scheduled`
                    : 'Tap to manage your active case docket'}
                </Text>
                <View style={styles.heroFooterArrow}>
                  <ArrowUpRight
                    size={15}
                    color={colors.textInverse}
                    strokeWidth={2}
                  />
                </View>
              </View>
            </View>
          </ImageBackground>
        </TouchableOpacity>
      )}

      {/* 2-Column Equal-Height KPI Cards */}
      {isLoading ? (
        <View style={[styles.bentoRow, isCompact && styles.bentoRowCompact]}>
          {[1, 2].map((i) => (
            <View key={i} style={styles.statSkeletonCard}>
              <Skeleton
                height={36}
                width={36}
                style={{ borderRadius: 10, marginBottom: 14 }}
              />
              <Skeleton height={28} width="45%" style={{ marginBottom: 6 }} />
              <Skeleton height={12} width="70%" />
            </View>
          ))}
        </View>
      ) : (
        <View style={[styles.bentoRow, isCompact && styles.bentoRowCompact]}>
          <TouchableOpacity
            activeOpacity={0.85}
            style={[styles.bentoCard, isCompact && styles.bentoCardCompact]}
            onPress={() => router.push('/(app)/(tabs)/clients')}
            accessibilityRole="button"
            accessibilityLabel={`Total Clients ${metrics?.totalClientsCount || 0}`}
          >
            <View style={styles.bentoTop}>
              <View style={[styles.bentoIconBox, styles.bentoIconNeutral]}>
                <Users size={18} color={colors.primaryDark} strokeWidth={1.8} />
              </View>
              <ChevronRight
                size={16}
                color={colors.textSecondary}
                strokeWidth={1.8}
              />
            </View>
            <View style={styles.bentoBottom}>
              <Text
                style={[styles.bentoValue, isCompact && styles.bentoValueCompact]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {metrics ? metrics.totalClientsCount.toLocaleString() : '0'}
              </Text>
              <Text style={styles.bentoLabel} numberOfLines={1}>
                Total Clients
              </Text>
              <Text style={styles.bentoHint} numberOfLines={1}>
                {metrics && metrics.totalClientsCount > 0
                  ? `${metrics.totalClientsCount} registered`
                  : 'Client portfolio'}
              </Text>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            style={[styles.bentoCard, isCompact && styles.bentoCardCompact]}
            onPress={() => router.push('/(app)/(tabs)/calendar')}
            accessibilityRole="button"
            accessibilityLabel={`Upcoming Hearings ${metrics?.upcomingHearingsCount || 0}`}
          >
            <View style={styles.bentoTop}>
              <View style={[styles.bentoIconBox, styles.bentoIconAmber]}>
                <CalendarClock
                  size={18}
                  color={colors.warningForeground}
                  strokeWidth={1.8}
                />
              </View>
              <ChevronRight
                size={16}
                color={colors.textSecondary}
                strokeWidth={1.8}
              />
            </View>
            <View style={styles.bentoBottom}>
              <Text
                style={[styles.bentoValue, isCompact && styles.bentoValueCompact]}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {metrics ? String(metrics.upcomingHearingsCount) : '0'}
              </Text>
              <Text style={styles.bentoLabel} numberOfLines={1}>
                Hearings
              </Text>
              <Text style={styles.bentoHint} numberOfLines={1}>
                {metrics?.todayCasesCount
                  ? `${metrics.todayCasesCount} listed today`
                  : 'Upcoming docket'}
              </Text>
            </View>
          </TouchableOpacity>
        </View>
      )}

      {/* 4-Column Quick Actions Dock */}
      <View style={[styles.quickDock, isCompact && styles.quickDockCompact]}>
        {QUICK_ACTIONS.map(({ id, label, Icon, route, featured }) => (
          <TouchableOpacity
            key={id}
            activeOpacity={0.78}
            style={styles.quickDockItem}
            onPress={() => router.push(route)}
            accessibilityRole="button"
            accessibilityLabel={label}
          >
            <View
              style={[
                styles.quickIconTile,
                isCompact && styles.quickIconTileCompact,
                featured
                  ? styles.quickIconTileFeatured
                  : styles.quickIconTileDefault,
              ]}
            >
              <Icon
                size={isCompact ? 19 : 21}
                color={featured ? colors.textInverse : colors.primaryDark}
                strokeWidth={1.8}
              />
            </View>
            <Text
              style={styles.quickDockLabel}
              numberOfLines={1}
              adjustsFontSizeToFit
              minimumFontScale={0.82}
            >
              {label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Next Hearing Spotlight */}
      <SectionHeader
        title="Next Hearing"
        actionLabel="Calendar"
        onActionPress={() => router.push('/(app)/(tabs)/calendar')}
      />
      {metrics?.nextHearing ? (
        <TouchableOpacity
          activeOpacity={0.88}
          onPress={() =>
            router.push({
              pathname: '/(app)/cases/[caseId]',
              params: { caseId: metrics.nextHearing!.id },
            })
          }
          accessibilityRole="button"
          accessibilityLabel={`Next Hearing: ${metrics.nextHearing.caseTitle}, ${metrics.nextHearing.hearingDate}`}
        >
          <AppCard variant="elevated" style={styles.nextHearingCard}>
            <ImageBackground
              source={{
                uri: IMAGE_ASSETS.courthouseColumnsBg,
                headers: IMAGE_HEADERS,
              }}
              resizeMode="cover"
              style={styles.nextHearingBg}
              imageStyle={styles.subtleBgImage}
            >
              <View
                style={[
                  styles.nextHearingAccentBar,
                  nextHearingIsUrgent && styles.nextHearingAccentUrgent,
                ]}
              />
              <View style={styles.nextHearingInner}>
                <View style={styles.nextHearingHeader}>
                  <View style={styles.caseNumberChip}>
                    <Text style={styles.caseNumberChipText} numberOfLines={1}>
                      {metrics.nextHearing.caseNumber}
                    </Text>
                  </View>
                  <StatusBadge
                    label={
                      metrics.nextHearing.daysUntil === 0
                        ? 'Today'
                        : metrics.nextHearing.daysUntil === 1
                        ? 'Tomorrow'
                        : `In ${metrics.nextHearing.daysUntil} days`
                    }
                    variant={nextHearingIsUrgent ? 'urgent' : 'disposed'}
                    showDot
                  />
                </View>

                <Text style={styles.nextHearingCaseTitle} numberOfLines={2}>
                  {metrics.nextHearing.caseTitle}
                </Text>

                <View style={styles.nextHearingMetaStrip}>
                  <View style={[styles.metaPill, styles.metaPillFlexible]}>
                    <Landmark
                      size={13}
                      color={colors.textSecondary}
                      strokeWidth={1.8}
                    />
                    <Text style={styles.metaText} numberOfLines={1}>
                      {metrics.nextHearing.court}
                    </Text>
                  </View>
                  <View style={styles.metaPill}>
                    <Clock
                      size={13}
                      color={colors.textSecondary}
                      strokeWidth={1.8}
                    />
                    <Text style={[styles.metaText, styles.tabularText]}>
                      {metrics.nextHearing.hearingDate}
                      {metrics.nextHearing.hearingTime
                        ? ` · ${metrics.nextHearing.hearingTime}`
                        : ''}
                    </Text>
                  </View>
                </View>
              </View>
            </ImageBackground>
          </AppCard>
        </TouchableOpacity>
      ) : (
        <AppCard variant="elevated" style={styles.emptySpotlightCard}>
          <ImageBackground
            source={{
              uri: IMAGE_ASSETS.courthouseColumnsBg,
              headers: IMAGE_HEADERS,
            }}
            resizeMode="cover"
            style={styles.emptySpotlightBg}
            imageStyle={styles.subtleEmptyBgImage}
          >
            <View style={styles.emptySpotlightRow}>
              <View style={styles.emptyIconTile}>
                <Calendar
                  size={20}
                  color={colors.primaryDark}
                  strokeWidth={1.75}
                />
              </View>
              <View style={styles.emptyTextCol}>
                <Text style={styles.emptyTitle}>No Upcoming Hearings</Text>
                <Text style={styles.emptySubtitle}>
                  Cases with scheduled hearing dates will automatically appear here.
                </Text>
              </View>
            </View>
          </ImageBackground>
        </AppCard>
      )}

      {/* Upcoming Hearings List */}
      <SectionHeader
        title="Upcoming Hearings"
        actionLabel="View All"
        onActionPress={() => router.push('/(app)/(tabs)/calendar')}
      />
      <AppCard variant="elevated" style={styles.listCard}>
        {metrics?.upcomingHearings && metrics.upcomingHearings.length > 0 ? (
          metrics.upcomingHearings.map((h, i) => (
            <TouchableOpacity
              key={h.id || String(i)}
              activeOpacity={0.75}
              style={[
                styles.hearingItem,
                i === metrics.upcomingHearings.length - 1 && styles.lastRow,
              ]}
              onPress={() =>
                router.push({
                  pathname: '/(app)/cases/[caseId]',
                  params: { caseId: h.id },
                })
              }
            >
              <View style={styles.rowIconTile}>
                <CalendarDays
                  size={18}
                  color={colors.primaryDark}
                  strokeWidth={1.75}
                />
              </View>
              <View style={styles.rowTextCol}>
                <Text style={styles.hearingCase} numberOfLines={1}>
                  {h.caseTitle || h.caseNumber}
                </Text>
                <Text
                  style={[styles.hearingCourt, styles.tabularText]}
                  numberOfLines={1}
                >
                  {h.court} · {h.date}
                  {h.time ? ` · ${h.time}` : ''}
                </Text>
              </View>
              <View style={styles.rowBadgeWrap}>
                <StatusBadge
                  label={h.type}
                  variant={h.urgent ? 'urgent' : 'disposed'}
                  showDot={false}
                />
              </View>
            </TouchableOpacity>
          ))
        ) : (
          <View style={styles.emptyListWrap}>
            <Text style={styles.emptyListText}>
              No upcoming hearings scheduled.
            </Text>
          </View>
        )}
      </AppCard>

      {/* Recent Activity */}
      <SectionHeader
        title="Recent Activity"
        actionLabel="Cases"
        onActionPress={() => router.push('/(app)/(tabs)/cases')}
      />
      <AppCard variant="elevated" style={styles.listCard}>
        {metrics?.recentActivity && metrics.recentActivity.length > 0 ? (
          metrics.recentActivity.map((item, idx) => {
            let ActivityIcon: LucideIcon = Briefcase;
            let iconColor: string = colors.primaryDark;
            let iconBg: string = colors.lavenderSoft;

            if (item.icon === 'check') {
              ActivityIcon = CheckCircle2;
              iconColor = colors.successForeground;
              iconBg = colors.successLight;
            } else if (item.icon === 'users') {
              ActivityIcon = Users;
              iconColor = colors.primaryDark;
              iconBg = colors.lavenderSoft;
            } else if (item.icon === 'trending') {
              ActivityIcon = TrendingUp;
              iconColor = colors.warningForeground;
              iconBg = colors.warningLight;
            }

            return (
              <View
                key={item.id}
                style={[
                  styles.activityItem,
                  idx === metrics.recentActivity.length - 1 && styles.lastRow,
                ]}
              >
                <View
                  style={[
                    styles.activityIconCircle,
                    { backgroundColor: iconBg },
                  ]}
                >
                  <ActivityIcon size={16} color={iconColor} strokeWidth={1.85} />
                </View>
                <View style={styles.rowTextCol}>
                  <Text style={styles.activityText} numberOfLines={2}>
                    {item.text}
                  </Text>
                  <Text style={[styles.activityTime, styles.tabularText]}>
                    {item.time}
                  </Text>
                </View>
              </View>
            );
          })
        ) : (
          <View style={styles.emptyListWrap}>
            <Text style={styles.emptyListText}>No recent activity logged.</Text>
          </View>
        )}
      </AppCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  containerContent: {
    paddingBottom: spacing.xxl + 16,
  },
  tabletContent: {
    width: '100%',
    maxWidth: 820,
    alignSelf: 'center',
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },

  /* Header */
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.md,
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  profileCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  avatarRing: {
    padding: 2,
    borderRadius: radii.full,
    borderWidth: 1.5,
    borderColor: colors.border,
    marginRight: spacing.md,
    flexShrink: 0,
  },
  avatarMini: {
    width: 42,
    height: 42,
    borderRadius: radii.full,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarMiniCompact: {
    width: 38,
    height: 38,
  },
  avatarMiniText: {
    color: colors.textInverse,
    fontWeight: typography.weights.bold,
    fontSize: typography.sizes.bodySm,
    letterSpacing: 0.4,
  },
  greetingCol: {
    flex: 1,
    minWidth: 0,
  },
  greetingLabel: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    fontWeight: typography.weights.medium,
    marginBottom: 1,
  },
  userName: {
    fontSize: typography.sizes.headingSm + 1,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    letterSpacing: -0.35,
  },
  userNameCompact: {
    fontSize: typography.sizes.headingSm - 1,
  },
  bellButton: {
    width: 44,
    height: 44,
    borderRadius: radii.full,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    position: 'relative',
    ...shadows.sm,
  },
  notificationDot: {
    position: 'absolute',
    top: 11,
    right: 12,
    width: 7,
    height: 7,
    borderRadius: 3.5,
    backgroundColor: colors.destructive,
    borderWidth: 1.5,
    borderColor: colors.card,
  },

  /* Hero Card */
  heroSkeleton: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.xl + 4,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  heroCardShell: {
    borderRadius: radii.xl + 4,
    marginBottom: spacing.md,
    overflow: 'hidden',
    backgroundColor: colors.primaryDark,
    ...shadows.hover,
  },
  heroBg: {
    width: '100%',
    backgroundColor: colors.primaryDark,
  },
  heroBgImage: {
    opacity: 0.55,
  },
  heroScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(28, 17, 38, 0.78)',
  },
  heroEdgeGlow: {
    position: 'absolute',
    top: -48,
    right: -36,
    width: 156,
    height: 156,
    borderRadius: 78,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  heroInner: {
    padding: spacing.lg,
  },
  heroPaddingCompact: {
    padding: spacing.md,
  },
  heroHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  heroBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  liveDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#34D399',
  },
  heroBadgeText: {
    fontSize: 10,
    fontWeight: typography.weights.bold,
    color: colors.lavenderSoft,
    letterSpacing: 0.9,
  },
  heroIconFrame: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroMetricBlock: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  heroMetricValue: {
    fontSize: 44,
    fontWeight: typography.weights.heavy,
    color: colors.textInverse,
    letterSpacing: -1.4,
    lineHeight: 48,
    fontVariant: ['tabular-nums'],
  },
  heroMetricValueCompact: {
    fontSize: 38,
    lineHeight: 42,
  },
  heroMetricMeta: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    gap: 4,
  },
  heroMetricTitle: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.semibold,
    color: colors.textInverse,
  },
  heroPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(226, 221, 231, 0.18)',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: radii.full,
    maxWidth: '100%',
  },
  heroPillText: {
    fontSize: typography.sizes.micro,
    fontWeight: typography.weights.semibold,
    color: colors.lavenderSoft,
  },
  heroFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.md,
    borderTopWidth: 1,
    borderTopColor: 'rgba(255, 255, 255, 0.15)',
    gap: spacing.sm,
  },
  heroFooterText: {
    fontSize: typography.sizes.bodySm,
    color: colors.lavenderMuted,
    flex: 1,
    minWidth: 0,
  },
  heroFooterArrow: {
    width: 28,
    height: 28,
    borderRadius: radii.full,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  /* Bento KPI Cards */
  bentoRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  bentoRowCompact: {
    gap: spacing.sm,
  },
  statSkeletonCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.base,
  },
  bentoCard: {
    flex: 1,
    minWidth: 0,
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.base,
    justifyContent: 'space-between',
    ...shadows.sm,
  },
  bentoCardCompact: {
    padding: spacing.md,
  },
  bentoTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  bentoIconBox: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bentoIconNeutral: {
    backgroundColor: colors.lavenderSoft,
  },
  bentoIconAmber: {
    backgroundColor: colors.warningLight,
  },
  bentoBottom: {
    minWidth: 0,
  },
  bentoValue: {
    fontSize: 28,
    fontWeight: typography.weights.heavy,
    color: colors.textPrimary,
    letterSpacing: -0.7,
    fontVariant: ['tabular-nums'],
    marginBottom: 2,
  },
  bentoValueCompact: {
    fontSize: 24,
  },
  bentoLabel: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
  },
  bentoHint: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },

  /* 4-Column Quick Actions Dock */
  quickDock: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.lg,
    ...shadows.sm,
  },
  quickDockCompact: {
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.xs,
  },
  quickDockItem: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingHorizontal: 3,
    gap: spacing.xs + 2,
  },
  quickIconTile: {
    width: 48,
    height: 48,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickIconTileCompact: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
  },
  quickIconTileFeatured: {
    backgroundColor: colors.primaryDark,
    ...shadows.sm,
  },
  quickIconTileDefault: {
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickDockLabel: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
    textAlign: 'center',
    width: '100%',
  },

  /* Next Hearing Spotlight */
  nextHearingCard: {
    marginBottom: spacing.md,
    padding: 0,
    overflow: 'hidden',
  },
  nextHearingBg: {
    flexDirection: 'row',
    width: '100%',
  },
  subtleBgImage: {
    opacity: 0.08,
  },
  nextHearingAccentBar: {
    width: 4,
    backgroundColor: colors.primaryDark,
  },
  nextHearingAccentUrgent: {
    backgroundColor: colors.destructive,
  },
  nextHearingInner: {
    flex: 1,
    minWidth: 0,
    padding: spacing.base,
  },
  nextHearingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
    gap: spacing.sm,
  },
  caseNumberChip: {
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radii.sm,
    flexShrink: 1,
    minWidth: 0,
  },
  caseNumberChipText: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.bold,
    color: colors.textSecondary,
    letterSpacing: 0.3,
  },
  nextHearingCaseTitle: {
    fontSize: typography.sizes.subheading,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    lineHeight: 22,
    marginBottom: spacing.md,
  },
  nextHearingMetaStrip: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    paddingTop: spacing.sm + 2,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  metaPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radii.full,
    flexShrink: 0,
  },
  metaPillFlexible: {
    flexShrink: 1,
    maxWidth: '100%',
  },
  metaText: {
    fontSize: typography.sizes.caption,
    color: colors.textPrimary,
    fontWeight: typography.weights.medium,
    flexShrink: 1,
  },

  /* Empty Spotlight */
  emptySpotlightCard: {
    marginBottom: spacing.md,
    padding: 0,
    overflow: 'hidden',
  },
  emptySpotlightBg: {
    padding: spacing.base,
  },
  subtleEmptyBgImage: {
    opacity: 0.06,
  },
  emptySpotlightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  emptyIconTile: {
    width: 44,
    height: 44,
    borderRadius: radii.md,
    backgroundColor: colors.lavenderSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  emptyTextCol: {
    flex: 1,
    minWidth: 0,
  },
  emptyTitle: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
  },
  emptySubtitle: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    marginTop: 2,
    lineHeight: 18,
  },

  /* Grouped Lists */
  listCard: {
    paddingVertical: spacing.xs,
    marginBottom: spacing.md,
  },
  hearingItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: spacing.md,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  rowIconTile: {
    width: 40,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.lavenderSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  rowTextCol: {
    flex: 1,
    minWidth: 0,
  },
  rowBadgeWrap: {
    flexShrink: 0,
  },
  hearingCase: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
  },
  hearingCourt: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    marginTop: 3,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: spacing.md,
  },
  activityIconCircle: {
    width: 36,
    height: 36,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  activityText: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.medium,
    color: colors.textPrimary,
    lineHeight: 19,
  },
  activityTime: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    marginTop: 3,
  },
  emptyListWrap: {
    paddingVertical: spacing.lg,
    alignItems: 'center',
  },
  emptyListText: {
    fontSize: typography.sizes.bodySm,
    color: colors.textSecondary,
    textAlign: 'center',
  },
});
