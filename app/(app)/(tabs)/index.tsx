import React, { useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useRouter, useFocusEffect } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  Briefcase,
  Users,
  Clock,
  Bell,
  CheckCircle2,
  TrendingUp,
  Calendar,
  Building,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { AppCard } from '@/components/ui/AppCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Skeleton } from '@/components/ui/Skeleton';
import { ErrorState } from '@/components/ui/ErrorState';
import { useAuth } from '@/store/AuthContext';
import { casesService } from '@/services/cases.service';
import { colors, spacing, typography, radii, shadows } from '@/theme';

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

  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
    : 'VM';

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

  const statCards = [
    {
      title: 'Active Cases',
      value: metrics ? String(metrics.activeCasesCount) : '0',
      trend: metrics && metrics.activeCasesCount > 0 ? `${metrics.activeCasesCount} listed` : 'Active matters',
      trendPositive: true,
      icon: Briefcase,
      route: '/cases',
    },
    {
      title: 'Total Clients',
      value: metrics ? metrics.totalClientsCount.toLocaleString() : '0',
      trend: metrics && metrics.totalClientsCount > 0 ? `${metrics.totalClientsCount} registered` : 'Client portfolio',
      trendPositive: true,
      icon: Users,
      route: '/clients',
    },
    {
      title: 'Hearings',
      value: metrics ? String(metrics.upcomingHearingsCount) : '0',
      trend: metrics && metrics.upcomingHearingsCount > 0 ? `${metrics.upcomingHearingsCount} upcoming` : 'None scheduled',
      trendPositive: metrics ? metrics.upcomingHearingsCount > 0 : false,
      icon: Clock,
      route: '/calendar',
    },
    {
      title: "Today's Cases",
      value: String(metrics?.todayCasesCount || 0),
      trend: metrics?.todayCasesCount ? `${metrics.todayCasesCount} hearing${metrics.todayCasesCount === 1 ? '' : 's'} today` : 'No hearings today',
      trendPositive: Boolean(metrics?.todayCasesCount),
      icon: Calendar,
      route: '/calendar',
    },
  ];

  return (
    <ScreenContainer
      scrollable
      contentContainerStyle={styles.containerContent}
      refreshControl={
        <RefreshControl
          refreshing={isRefetching}
          onRefresh={() => {
            refetch();
          }}
          colors={[colors.primary]}
          tintColor={colors.primary}
        />
      }
    >
      {/* Top Header Bar */}
      <View style={styles.topBar}>
        <View style={styles.userGreetingRow}>
          <TouchableOpacity
            activeOpacity={0.7}
            onPress={() => router.push('/(app)/(tabs)/profile')}
            style={styles.avatarMini}
            accessibilityLabel="View advocate profile"
          >
            <Text style={styles.avatarMiniText}>{initials}</Text>
          </TouchableOpacity>
          <View>
            <Text style={styles.welcomeText}>Welcome back,</Text>
            <Text style={styles.userName}>{user?.name || 'Counsel'}</Text>
          </View>
        </View>
        <View style={styles.topBarActions}>
          <TouchableOpacity
            style={styles.iconButton}
            onPress={() => router.push('/(app)/notifications')}
            accessibilityLabel="Notifications"
          >
            <Bell size={20} color={colors.textPrimary} />
            <View style={styles.notificationDot} />
          </TouchableOpacity>
        </View>
      </View>

      {/* Next Hearing Section */}
      {metrics?.nextHearing ? (
        <TouchableOpacity
          activeOpacity={0.85}
          onPress={() =>
            router.push({
              pathname: '/(app)/cases/[caseId]',
              params: { caseId: metrics.nextHearing!.id },
            })
          }
          accessibilityLabel={`Next Hearing: ${metrics.nextHearing.caseTitle}, ${metrics.nextHearing.hearingDate}`}
        >
          <AppCard variant="elevated" style={styles.nextHearingCard}>
            <View style={styles.nextHearingHeader}>
              <View style={styles.nextHearingTag}>
                <Calendar size={13} color={colors.primary} />
                <Text style={styles.nextHearingTagText}>NEXT HEARING</Text>
              </View>
              <StatusBadge
                label={
                  metrics.nextHearing.daysUntil === 0
                    ? 'Today'
                    : metrics.nextHearing.daysUntil === 1
                    ? 'Tomorrow'
                    : `In ${metrics.nextHearing.daysUntil} days`
                }
                variant={metrics.nextHearing.urgent || metrics.nextHearing.daysUntil <= 1 ? 'urgent' : 'disposed'}
                showDot
              />
            </View>

            <Text style={styles.nextHearingCaseTitle} numberOfLines={1}>
              {metrics.nextHearing.caseTitle}
            </Text>
            <Text style={styles.nextHearingCaseNumber}>{metrics.nextHearing.caseNumber}</Text>

            <View style={styles.nextHearingDetailsRow}>
              <View style={styles.nextHearingDetailItem}>
                <Building size={14} color={colors.textSecondary} />
                <Text style={styles.nextHearingDetailText} numberOfLines={1}>
                  {metrics.nextHearing.court}
                </Text>
              </View>
              <View style={styles.nextHearingDetailItem}>
                <Clock size={14} color={colors.textSecondary} />
                <Text style={styles.nextHearingDetailText}>
                  {metrics.nextHearing.hearingDate}
                  {metrics.nextHearing.hearingTime ? ` · ${metrics.nextHearing.hearingTime}` : ''}
                </Text>
              </View>
            </View>
          </AppCard>
        </TouchableOpacity>
      ) : (
        <AppCard style={styles.nextHearingEmptyCard}>
          <View style={styles.nextHearingEmptyContent}>
            <View style={styles.calendarIconCircle}>
              <Calendar size={20} color={colors.primary} />
            </View>
            <View style={styles.nextHearingEmptyTextCol}>
              <Text style={styles.nextHearingEmptyTitle}>Next Hearing</Text>
              <Text style={styles.nextHearingEmptySubtitle}>
                No upcoming hearings scheduled. Cases added with hearing dates will automatically display here.
              </Text>
            </View>
          </View>
        </AppCard>
      )}

      {/* Practice KPI Metrics Grid */}
      <Text style={styles.sectionTitle}>Practice Overview</Text>
      {isLoading ? (
        <View style={styles.statsGrid}>
          {[1, 2, 3, 4].map((i) => (
            <View key={i} style={styles.statCard}>
              <Skeleton height={14} width="60%" style={{ marginBottom: 8 }} />
              <Skeleton height={28} width="40%" style={{ marginBottom: 6 }} />
              <Skeleton height={12} width="50%" />
            </View>
          ))}
        </View>
      ) : (
        <View style={styles.statsGrid}>
          {statCards.map((s, idx) => {
            const IconComp = s.icon;
            return (
              <TouchableOpacity
                key={idx}
                activeOpacity={0.75}
                style={styles.statCard}
                onPress={() => router.push(s.route as Parameters<typeof router.push>[0])}
                accessibilityRole="button"
                accessibilityLabel={`${s.title}, ${s.value}`}
              >
                <View style={styles.statHeader}>
                  <Text style={styles.statTitle}>{s.title}</Text>
                  <IconComp size={16} color={colors.textSecondary} />
                </View>
                <Text style={styles.statValue}>{s.value}</Text>
                <Text
                  style={[
                    styles.statTrend,
                    s.trendPositive ? styles.trendPositive : styles.trendNeutral,
                  ]}
                >
                  {s.trend}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      )}

      {/* Upcoming Hearings */}
      <AppCard title="Upcoming Hearings" subtitle="Scheduled court proceedings">
        <View style={styles.hearingsList}>
          {metrics?.upcomingHearings && metrics.upcomingHearings.length > 0 ? (
            metrics.upcomingHearings.map((h, i) => (
              <TouchableOpacity
                key={h.id || i}
                activeOpacity={0.7}
                style={styles.hearingItem}
                onPress={() =>
                  router.push({
                    pathname: '/(app)/cases/[caseId]',
                    params: { caseId: h.id },
                  })
                }
              >
                <View style={styles.hearingMain}>
                  <Text style={styles.hearingCase}>{h.caseTitle || h.caseNumber}</Text>
                  <Text style={styles.hearingCourt}>{h.court}</Text>
                </View>
                <View style={styles.hearingBadgeCol}>
                  <Text
                    style={[
                      styles.hearingDate,
                      h.urgent && styles.hearingDateUrgent,
                    ]}
                  >
                    {h.date}
                    {h.time ? ` · ${h.time}` : ''}
                  </Text>
                  <StatusBadge
                    label={h.type}
                    variant={h.urgent ? 'urgent' : 'disposed'}
                    showDot={false}
                  />
                </View>
              </TouchableOpacity>
            ))
          ) : (
            <Text style={styles.emptyText}>No upcoming hearings.</Text>
          )}
        </View>
      </AppCard>

      {/* Recent Activity */}
      <AppCard title="Recent Activity" subtitle="Real-time case and team updates">
        <View style={styles.activityList}>
          {metrics?.recentActivity && metrics.recentActivity.length > 0 ? (
            metrics.recentActivity.map((item) => {
              let IconComponent = Briefcase;
              let itemColor: string = colors.primary;
              if (item.icon === 'check') {
                IconComponent = CheckCircle2;
                itemColor = colors.success;
              } else if (item.icon === 'users') {
                IconComponent = Users;
                itemColor = colors.info;
              } else if (item.icon === 'trending') {
                IconComponent = TrendingUp;
                itemColor = colors.warning;
              }

              return (
                <View key={item.id} style={styles.activityItem}>
                  <View style={[styles.activityIconCircle, { backgroundColor: itemColor + '18' }]}>
                    <IconComponent size={16} color={itemColor} />
                  </View>
                  <View style={styles.activityContent}>
                    <Text style={styles.activityText}>{item.text}</Text>
                    <Text style={styles.activityTime}>{item.time}</Text>
                  </View>
                </View>
              );
            })
          ) : (
            <Text style={styles.emptyText}>No recent activity logged.</Text>
          )}
        </View>
      </AppCard>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  containerContent: {
    paddingBottom: spacing.xxl,
  },
  topBar: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.md,
    marginBottom: spacing.xs,
  },
  userGreetingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    minWidth: 0,
  },
  avatarMini: {
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  avatarMiniText: {
    color: colors.white,
    fontFamily: typography.fontBold,
    fontSize: 14,
  },
  welcomeText: {
    fontSize: 12,
    color: colors.textSecondary,
    fontFamily: typography.fontRegular,
  },
  userName: {
    fontSize: 16,
    color: colors.textPrimary,
    fontFamily: typography.fontBold,
  },
  topBarActions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
    position: 'relative',
  },
  notificationDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.danger,
    position: 'absolute',
    top: 8,
    right: 8,
  },
  nextHearingCard: {
    marginBottom: spacing.md,
    borderLeftWidth: 4,
    borderLeftColor: colors.primary,
  },
  nextHearingHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  nextHearingTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  nextHearingTagText: {
    fontSize: 11,
    fontFamily: typography.fontBold,
    color: colors.primary,
    letterSpacing: 0.5,
  },
  nextHearingCaseTitle: {
    fontSize: 15,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  nextHearingCaseNumber: {
    fontSize: 12,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
    marginBottom: spacing.sm,
  },
  nextHearingDetailsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    flexWrap: 'wrap',
  },
  nextHearingDetailItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flex: 1,
    minWidth: 130,
  },
  nextHearingDetailText: {
    fontSize: 12,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
    flexShrink: 1,
    lineHeight: 17,
  },
  nextHearingEmptyCard: {
    marginBottom: spacing.md,
  },
  nextHearingEmptyContent: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.xs,
  },
  calendarIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.primaryLight + '20',
    alignItems: 'center',
    justifyContent: 'center',
  },
  nextHearingEmptyTextCol: {
    flex: 1,
  },
  nextHearingEmptyTitle: {
    fontSize: 14,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  nextHearingEmptySubtitle: {
    fontSize: 12,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    lineHeight: 16,
  },
  sectionTitle: {
    fontSize: 15,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  statsGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  statCard: {
    flexBasis: '48%',
    flexGrow: 1,
    minWidth: 140,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  statHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  statTitle: {
    fontSize: 12,
    color: colors.textSecondary,
    fontFamily: typography.fontMedium,
  },
  statValue: {
    fontSize: 22,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    marginBottom: spacing.xs,
  },
  statTrend: {
    fontSize: 11,
    fontFamily: typography.fontRegular,
  },
  trendPositive: {
    color: colors.success,
  },
  trendNeutral: {
    color: colors.textSecondary,
  },
  hearingsList: {
    gap: spacing.sm,
  },
  hearingItem: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.sm + 2,
    backgroundColor: colors.background,
    borderRadius: radii.md,
  },
  hearingMain: {
    flex: 1,
    marginRight: spacing.sm,
  },
  hearingCase: {
    fontSize: 13,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  hearingCourt: {
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: typography.fontRegular,
    marginTop: 2,
  },
  hearingBadgeCol: {
    alignItems: 'flex-end',
    flexShrink: 0,
    gap: 4,
  },
  hearingDate: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  hearingDateUrgent: {
    color: colors.danger,
  },
  activityList: {
    gap: spacing.md,
  },
  activityItem: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
  },
  activityIconCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    alignItems: 'center',
    justifyContent: 'center',
  },
  activityContent: {
    flex: 1,
  },
  activityText: {
    fontSize: 13,
    fontFamily: typography.fontRegular,
    color: colors.textPrimary,
    lineHeight: 18,
  },
  activityTime: {
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: typography.fontRegular,
    marginTop: 2,
  },
  emptyText: {
    fontSize: 13,
    color: colors.textSecondary,
    fontStyle: 'italic',
    paddingVertical: spacing.sm,
  },
});
