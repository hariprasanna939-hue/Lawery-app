import React, { useCallback, useMemo } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
  Image,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight, ArrowUpRight } from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { AppCard } from '@/components/ui/AppCard';
import { SectionHeader } from '@/components/ui/SectionHeader';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { useAuth } from '@/store/AuthContext';
import { casesService } from '@/services/cases.service';
import { colors, spacing, typography, radii, shadows } from '@/theme';

// Remote premium icon assets (Icons8 Fluency CDN)
const ASSET_ICONS = {
  scales: 'https://img.icons8.com/fluency/96/scales.png',
  briefcase: 'https://img.icons8.com/fluency/96/briefcase.png',
  clients: 'https://img.icons8.com/fluency/96/conference-call.png',
  calendar: 'https://img.icons8.com/fluency/96/calendar.png',
  bell: 'https://img.icons8.com/fluency/96/appointment-reminders.png',
  newCase: 'https://img.icons8.com/fluency/96/add-file.png',
  addClient: 'https://img.icons8.com/fluency/96/add-user-male.png',
  documents: 'https://img.icons8.com/fluency/96/documents.png',
  causeList: 'https://img.icons8.com/fluency/96/courthouse.png',
  clock: 'https://img.icons8.com/fluency/96/clock--v1.png',
  check: 'https://img.icons8.com/fluency/96/ok.png',
  trending: 'https://img.icons8.com/fluency/96/positive-dynamic.png',
};

const QUICK_ACTIONS = [
  {
    id: 'new-case',
    label: 'New Case',
    icon: ASSET_ICONS.newCase,
    route: '/(app)/cases/new' as const,
    tint: '#EEF2FF',
  },
  {
    id: 'add-client',
    label: 'Add Client',
    icon: ASSET_ICONS.addClient,
    route: '/(app)/clients/new' as const,
    tint: '#ECFDF5',
  },
  {
    id: 'documents',
    label: 'Documents',
    icon: ASSET_ICONS.documents,
    route: '/(app)/documents' as const,
    tint: '#FFF7ED',
  },
  {
    id: 'cause-list',
    label: 'Cause List',
    icon: ASSET_ICONS.causeList,
    route: '/(app)/cause-list' as const,
    tint: '#F5F3FF',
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
  const { session } = useAuth();
  const user = session?.user;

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
        .split(' ')
        .map((n) => n[0])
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

  return (
    <ScreenContainer
      scrollable
      contentContainerStyle={styles.containerContent}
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
      {/* Clean Minimal Top Bar */}
      <View style={styles.topBar}>
        <TouchableOpacity
          activeOpacity={0.8}
          onPress={() => router.push('/(app)/(tabs)/profile')}
          style={styles.profileCluster}
          accessibilityLabel="View advocate profile"
        >
          <View style={styles.avatarRing}>
            <View style={styles.avatarMini}>
              <Text style={styles.avatarMiniText}>{initials}</Text>
            </View>
          </View>
          <View style={styles.greetingCol}>
            <Text style={styles.greetingLabel}>{greeting}</Text>
            <Text style={styles.userName} numberOfLines={1}>
              {user?.name || 'Counsel'}
            </Text>
          </View>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.bellButton}
          onPress={() => router.push('/(app)/notifications')}
          activeOpacity={0.75}
          accessibilityLabel="Notifications"
        >
          <Image
            source={{ uri: ASSET_ICONS.bell }}
            style={styles.bellIconImg}
            resizeMode="contain"
          />
          <View style={styles.notificationDot} />
        </TouchableOpacity>
      </View>

      {/* Sculpted Hero Practice Card */}
      {isLoading ? (
        <View style={styles.heroSkeleton}>
          <Skeleton height={16} width="35%" style={{ marginBottom: 14 }} />
          <Skeleton height={44} width="28%" style={{ marginBottom: 16 }} />
          <Skeleton height={14} width="60%" />
        </View>
      ) : (
        <TouchableOpacity
          activeOpacity={0.9}
          onPress={() => router.push('/(app)/(tabs)/cases')}
          style={styles.heroCard}
          accessibilityRole="button"
          accessibilityLabel={`Active Cases ${metrics?.activeCasesCount || 0}`}
        >
          {/* Ambient Decorative Glows */}
          <View style={styles.heroGlowTop} />
          <View style={styles.heroGlowBottom} />

          <View style={styles.heroHeaderRow}>
            <View style={styles.heroBadge}>
              <View style={styles.liveDot} />
              <Text style={styles.heroBadgeText}>PRACTICE OVERVIEW</Text>
            </View>
            <View style={styles.heroAssetFrame}>
              <Image
                source={{ uri: ASSET_ICONS.scales }}
                style={styles.heroAssetImg}
                resizeMode="contain"
              />
            </View>
          </View>

          <View style={styles.heroMetricBlock}>
            <Text style={styles.heroMetricValue}>
              {metrics ? String(metrics.activeCasesCount) : '0'}
            </Text>
            <View style={styles.heroMetricMeta}>
              <Text style={styles.heroMetricTitle}>Active Cases</Text>
              <View style={styles.heroPill}>
                <Text style={styles.heroPillText}>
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
              <ArrowUpRight size={15} color={colors.textInverse} />
            </View>
          </View>
        </TouchableOpacity>
      )}

      {/* Bento 2-Column KPI Cards */}
      {isLoading ? (
        <View style={styles.bentoRow}>
          {[1, 2].map((i) => (
            <View key={i} style={styles.statSkeletonCard}>
              <Skeleton height={34} width={34} style={{ borderRadius: 10, marginBottom: 12 }} />
              <Skeleton height={28} width="45%" style={{ marginBottom: 6 }} />
              <Skeleton height={12} width="70%" />
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.bentoRow}>
          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.bentoCard}
            onPress={() => router.push('/(app)/(tabs)/clients')}
          >
            <View style={styles.bentoTop}>
              <View style={[styles.bentoIconWrap, { backgroundColor: '#EEF2FF' }]}>
                <Image
                  source={{ uri: ASSET_ICONS.clients }}
                  style={styles.bentoIconImg}
                  resizeMode="contain"
                />
              </View>
              <ChevronRight size={16} color={colors.textSecondary} />
            </View>
            <Text style={styles.bentoValue}>
              {metrics ? metrics.totalClientsCount.toLocaleString() : '0'}
            </Text>
            <Text style={styles.bentoLabel}>Total Clients</Text>
            <Text style={styles.bentoHint} numberOfLines={1}>
              {metrics && metrics.totalClientsCount > 0
                ? `${metrics.totalClientsCount} registered`
                : 'Client portfolio'}
            </Text>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            style={styles.bentoCard}
            onPress={() => router.push('/(app)/(tabs)/calendar')}
          >
            <View style={styles.bentoTop}>
              <View style={[styles.bentoIconWrap, { backgroundColor: '#FEF3C7' }]}>
                <Image
                  source={{ uri: ASSET_ICONS.calendar }}
                  style={styles.bentoIconImg}
                  resizeMode="contain"
                />
              </View>
              <ChevronRight size={16} color={colors.textSecondary} />
            </View>
            <Text style={styles.bentoValue}>
              {metrics ? String(metrics.upcomingHearingsCount) : '0'}
            </Text>
            <Text style={styles.bentoLabel}>Hearings</Text>
            <Text style={styles.bentoHint} numberOfLines={1}>
              {metrics?.todayCasesCount
                ? `${metrics.todayCasesCount} listed today`
                : 'Upcoming docket'}
            </Text>
          </TouchableOpacity>
        </View>
      )}

      {/* 4-Column Quick Actions Dock */}
      <View style={styles.quickDock}>
        {QUICK_ACTIONS.map((action) => (
          <TouchableOpacity
            key={action.id}
            activeOpacity={0.78}
            style={styles.quickDockItem}
            onPress={() => router.push(action.route)}
          >
            <View style={[styles.quickIconTile, { backgroundColor: action.tint }]}>
              <Image
                source={{ uri: action.icon }}
                style={styles.quickIconImg}
                resizeMode="contain"
              />
            </View>
            <Text style={styles.quickDockLabel} numberOfLines={1}>
              {action.label}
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
          accessibilityLabel={`Next Hearing: ${metrics.nextHearing.caseTitle}, ${metrics.nextHearing.hearingDate}`}
        >
          <AppCard variant="elevated" style={styles.nextHearingCard}>
            <View style={styles.nextHearingAccentBar} />
            <View style={styles.nextHearingInner}>
              <View style={styles.nextHearingHeader}>
                <View style={styles.caseNumberChip}>
                  <Text style={styles.caseNumberChipText}>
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
                  variant={
                    metrics.nextHearing.urgent || metrics.nextHearing.daysUntil <= 1
                      ? 'urgent'
                      : 'disposed'
                  }
                  showDot
                />
              </View>

              <Text style={styles.nextHearingCaseTitle} numberOfLines={2}>
                {metrics.nextHearing.caseTitle}
              </Text>

              <View style={styles.nextHearingMetaStrip}>
                <View style={styles.metaPill}>
                  <Image
                    source={{ uri: ASSET_ICONS.causeList }}
                    style={styles.metaIconImg}
                    resizeMode="contain"
                  />
                  <Text style={styles.metaText} numberOfLines={1}>
                    {metrics.nextHearing.court}
                  </Text>
                </View>
                <View style={styles.metaPill}>
                  <Image
                    source={{ uri: ASSET_ICONS.clock }}
                    style={styles.metaIconImg}
                    resizeMode="contain"
                  />
                  <Text style={styles.metaText}>
                    {metrics.nextHearing.hearingDate}
                    {metrics.nextHearing.hearingTime
                      ? ` · ${metrics.nextHearing.hearingTime}`
                      : ''}
                  </Text>
                </View>
              </View>
            </View>
          </AppCard>
        </TouchableOpacity>
      ) : (
        <AppCard variant="elevated" style={styles.emptySpotlightCard}>
          <View style={styles.emptySpotlightRow}>
            <View style={styles.emptyIconTile}>
              <Image
                source={{ uri: ASSET_ICONS.calendar }}
                style={styles.emptyIconImg}
                resizeMode="contain"
              />
            </View>
            <View style={styles.emptyTextCol}>
              <Text style={styles.emptyTitle}>No Upcoming Hearings</Text>
              <Text style={styles.emptySubtitle}>
                Cases with scheduled hearing dates will automatically appear here.
              </Text>
            </View>
          </View>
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
              key={h.id || i}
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
              <View style={styles.rowAssetTile}>
                <Image
                  source={{ uri: ASSET_ICONS.calendar }}
                  style={styles.rowAssetImg}
                  resizeMode="contain"
                />
              </View>
              <View style={styles.hearingMain}>
                <Text style={styles.hearingCase} numberOfLines={1}>
                  {h.caseTitle || h.caseNumber}
                </Text>
                <Text style={styles.hearingCourt} numberOfLines={1}>
                  {h.court} · {h.date}
                  {h.time ? ` · ${h.time}` : ''}
                </Text>
              </View>
              <StatusBadge
                label={h.type}
                variant={h.urgent ? 'urgent' : 'disposed'}
                showDot={false}
              />
            </TouchableOpacity>
          ))
        ) : (
          <Text style={styles.emptyListText}>No upcoming hearings scheduled.</Text>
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
            let iconUri = ASSET_ICONS.briefcase;
            let itemBg = '#F3F4F6';

            if (item.icon === 'check') {
              iconUri = ASSET_ICONS.check;
              itemBg = '#ECFDF5';
            } else if (item.icon === 'users') {
              iconUri = ASSET_ICONS.clients;
              itemBg = '#EEF2FF';
            } else if (item.icon === 'trending') {
              iconUri = ASSET_ICONS.trending;
              itemBg = '#FFFBEB';
            }

            return (
              <View
                key={item.id}
                style={[
                  styles.activityItem,
                  idx === metrics.recentActivity.length - 1 && styles.lastRow,
                ]}
              >
                <View style={[styles.activityIconCircle, { backgroundColor: itemBg }]}>
                  <Image
                    source={{ uri: iconUri }}
                    style={styles.activityIconImg}
                    resizeMode="contain"
                  />
                </View>
                <View style={styles.activityContent}>
                  <Text style={styles.activityText} numberOfLines={2}>
                    {item.text}
                  </Text>
                  <Text style={styles.activityTime}>{item.time}</Text>
                </View>
              </View>
            );
          })
        ) : (
          <Text style={styles.emptyListText}>No recent activity logged.</Text>
        )}
      </AppCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  containerContent: {
    paddingBottom: spacing.xxl + 12,
  },

  /* Header */
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.md,
    marginBottom: spacing.sm,
  },
  profileCluster: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  avatarRing: {
    padding: 2.5,
    borderRadius: radii.full,
    borderWidth: 1.5,
    borderColor: colors.border,
    marginRight: spacing.md,
  },
  avatarMini: {
    width: 42,
    height: 42,
    borderRadius: radii.full,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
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
    letterSpacing: -0.4,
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
    position: 'relative',
    ...shadows.sm,
  },
  bellIconImg: {
    width: 22,
    height: 22,
  },
  notificationDot: {
    position: 'absolute',
    top: 10,
    right: 11,
    width: 8,
    height: 8,
    borderRadius: 4,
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
  heroCard: {
    backgroundColor: colors.primaryDark,
    borderRadius: radii.xl + 4,
    padding: spacing.lg,
    marginBottom: spacing.md,
    overflow: 'hidden',
    position: 'relative',
    ...shadows.hover,
  },
  heroGlowTop: {
    position: 'absolute',
    top: -45,
    right: -30,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
  },
  heroGlowBottom: {
    position: 'absolute',
    bottom: -55,
    left: -25,
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: 'rgba(226, 221, 231, 0.05)',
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
    backgroundColor: 'rgba(255, 255, 255, 0.1)',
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
  heroAssetFrame: {
    width: 44,
    height: 44,
    borderRadius: radii.lg,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroAssetImg: {
    width: 28,
    height: 28,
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
    letterSpacing: -1.5,
    lineHeight: 48,
  },
  heroMetricMeta: {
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
    backgroundColor: 'rgba(226, 221, 231, 0.16)',
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: radii.full,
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
    borderTopColor: 'rgba(255, 255, 255, 0.12)',
  },
  heroFooterText: {
    fontSize: typography.sizes.bodySm,
    color: colors.lavenderMuted,
    flex: 1,
    marginRight: spacing.sm,
  },
  heroFooterArrow: {
    width: 28,
    height: 28,
    borderRadius: radii.full,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },

  /* Bento KPI Cards */
  bentoRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  statSkeletonCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.base,
  },
  bentoCard: {
    flex: 1,
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.base,
    ...shadows.sm,
  },
  bentoTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  bentoIconWrap: {
    width: 38,
    height: 38,
    borderRadius: radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bentoIconImg: {
    width: 22,
    height: 22,
  },
  bentoValue: {
    fontSize: 28,
    fontWeight: typography.weights.heavy,
    color: colors.textPrimary,
    letterSpacing: -0.8,
    marginBottom: 2,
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
  quickDockItem: {
    flex: 1,
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  quickIconTile: {
    width: 48,
    height: 48,
    borderRadius: radii.lg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  quickIconImg: {
    width: 26,
    height: 26,
  },
  quickDockLabel: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
  },

  /* Next Hearing Spotlight */
  nextHearingCard: {
    marginBottom: spacing.md,
    padding: 0,
    overflow: 'hidden',
    flexDirection: 'row',
  },
  nextHearingAccentBar: {
    width: 4,
    backgroundColor: colors.primaryDark,
  },
  nextHearingInner: {
    flex: 1,
    padding: spacing.base,
  },
  nextHearingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.sm,
  },
  caseNumberChip: {
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 4,
    borderRadius: radii.sm,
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
    maxWidth: '100%',
  },
  metaIconImg: {
    width: 14,
    height: 14,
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
  },
  emptySpotlightRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  emptyIconTile: {
    width: 46,
    height: 46,
    borderRadius: radii.lg,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emptyIconImg: {
    width: 26,
    height: 26,
  },
  emptyTextCol: {
    flex: 1,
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
  rowAssetTile: {
    width: 42,
    height: 42,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  rowAssetImg: {
    width: 24,
    height: 24,
  },
  hearingMain: {
    flex: 1,
    minWidth: 0,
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
    width: 38,
    height: 38,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityIconImg: {
    width: 20,
    height: 20,
  },
  activityContent: {
    flex: 1,
    minWidth: 0,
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
  emptyListText: {
    fontSize: typography.sizes.bodySm,
    color: colors.textSecondary,
    textAlign: 'center',
    paddingVertical: spacing.lg,
  },
});
