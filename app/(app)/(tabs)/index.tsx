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
  type ImageStyle,
  type StyleProp,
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

// Dedicated background slots per card.
const VERIFIED_SCALES_URL =
  'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c1/The_scales_of_justice_%284984060658%29.jpg/1280px-The_scales_of_justice_%284984060658%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=index&utm_content=thumbnail';

const VERIFIED_COURTHOUSE_URL =
  'https://upload.wikimedia.org/wikipedia/commons/1/13/North_on_main_floor_of_Historic_Utah_County_Courthouse%2C_Jul_15.jpg?utm_source=commons.wikimedia.org&utm_campaign=index&utm_content=original';

const IMAGE_ASSETS = {
  heroJusticeBg: VERIFIED_SCALES_URL,
  totalClientsBg: VERIFIED_COURTHOUSE_URL,
  hearingsBg: VERIFIED_SCALES_URL,
  nextHearingBg: VERIFIED_COURTHOUSE_URL,
  actionNewCaseBg: VERIFIED_SCALES_URL,
  actionAddClientBg: VERIFIED_COURTHOUSE_URL,
  actionDocumentsBg: VERIFIED_COURTHOUSE_URL,
  actionCauseListBg: VERIFIED_SCALES_URL,
} as const;

const IMAGE_HEADERS =
  Platform.OS === 'web'
    ? undefined
    : { 'User-Agent': 'AdvocateCaseHub/1.0 (mobile-app)' };

type QuickActionItem = {
  id: string;
  label: string;
  subtitle: string;
  Icon: LucideIcon;
  route:
    | '/(app)/cases/new'
    | '/(app)/clients/new'
    | '/(app)/documents'
    | '/(app)/cause-list';
  bgUri: string;
  bgTransform?: StyleProp<ImageStyle>;
  badgeOuterBg: string;
  badgeBorder: string;
  badgeInnerBg: string;
  cardTint: string;
  cardBorder: string;
  arrowBg: string;
  arrowColor: string;
};

const QUICK_ACTIONS: QuickActionItem[] = [
  {
    id: 'new-case',
    label: 'New Case',
    subtitle: 'File & assign',
    Icon: FilePlus2,
    route: '/(app)/cases/new',
    bgUri: IMAGE_ASSETS.actionNewCaseBg,
    bgTransform: { transform: [{ scale: 1.45 }, { translateX: -10 }] },
    badgeOuterBg: 'rgba(67, 41, 102, 0.12)',
    badgeBorder: 'rgba(67, 41, 102, 0.22)',
    badgeInnerBg: '#2E1A47',
    cardTint: 'rgba(249, 246, 253, 0.91)',
    cardBorder: 'rgba(67, 41, 102, 0.14)',
    arrowBg: 'rgba(67, 41, 102, 0.08)',
    arrowColor: '#2E1A47',
  },
  {
    id: 'add-client',
    label: 'Add Client',
    subtitle: 'Onboard party',
    Icon: UserPlus,
    route: '/(app)/clients/new',
    bgUri: IMAGE_ASSETS.actionAddClientBg,
    bgTransform: { transform: [{ scale: 1.35 }, { translateY: 10 }] },
    badgeOuterBg: 'rgba(15, 118, 110, 0.12)',
    badgeBorder: 'rgba(15, 118, 110, 0.22)',
    badgeInnerBg: '#0F766E',
    cardTint: 'rgba(242, 251, 250, 0.92)',
    cardBorder: 'rgba(15, 118, 110, 0.14)',
    arrowBg: 'rgba(15, 118, 110, 0.09)',
    arrowColor: '#0F766E',
  },
  {
    id: 'documents',
    label: 'Documents',
    subtitle: 'Vault & briefs',
    Icon: FolderOpen,
    route: '/(app)/documents',
    bgUri: IMAGE_ASSETS.actionDocumentsBg,
    bgTransform: { transform: [{ scale: 1.5 }, { translateX: 14 }] },
    badgeOuterBg: 'rgba(180, 83, 9, 0.12)',
    badgeBorder: 'rgba(180, 83, 9, 0.22)',
    badgeInnerBg: '#B45309',
    cardTint: 'rgba(255, 250, 242, 0.92)',
    cardBorder: 'rgba(180, 83, 9, 0.14)',
    arrowBg: 'rgba(180, 83, 9, 0.09)',
    arrowColor: '#B45309',
  },
  {
    id: 'cause-list',
    label: 'Cause List',
    subtitle: 'Daily board',
    Icon: Gavel,
    route: '/(app)/cause-list',
    bgUri: IMAGE_ASSETS.actionCauseListBg,
    bgTransform: { transform: [{ scale: 1.35 }, { translateX: 12 }] },
    badgeOuterBg: 'rgba(30, 58, 138, 0.12)',
    badgeBorder: 'rgba(30, 58, 138, 0.22)',
    badgeInnerBg: '#1E3A8A',
    cardTint: 'rgba(243, 247, 255, 0.92)',
    cardBorder: 'rgba(30, 58, 138, 0.14)',
    arrowBg: 'rgba(30, 58, 138, 0.08)',
    arrowColor: '#1E3A8A',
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

  const renderQuickActionTile = (item: QuickActionItem) => {
    const ActionIcon = item.Icon;
    return (
      <TouchableOpacity
        key={item.id}
        activeOpacity={0.86}
        onPress={() => router.push(item.route)}
        style={[styles.actionCardShadow, { borderColor: item.cardBorder }]}
        accessibilityRole="button"
        accessibilityLabel={`${item.label}, ${item.subtitle}`}
      >
        <View style={styles.actionCardClip}>
          <ImageBackground
            source={{ uri: item.bgUri, headers: IMAGE_HEADERS }}
            resizeMode="cover"
            style={styles.actionCardBg}
            imageStyle={[styles.actionBgImg, item.bgTransform]}
          >
            <View
              style={[
                styles.fillLayer,
                { backgroundColor: item.cardTint },
              ]}
            />
            <View
              style={[
                styles.actionInner,
                isCompact && styles.actionInnerCompact,
              ]}
            >
              <View style={styles.actionTopRow}>
                {/* Layered Squircle Emblem */}
                <View
                  style={[
                    styles.emblemOuter,
                    isCompact && styles.emblemOuterCompact,
                    {
                      backgroundColor: item.badgeOuterBg,
                      borderColor: item.badgeBorder,
                    },
                  ]}
                >
                  <View
                    style={[
                      styles.emblemInner,
                      isCompact && styles.emblemInnerCompact,
                      { backgroundColor: item.badgeInnerBg },
                    ]}
                  >
                    <ActionIcon
                      size={isCompact ? 17 : 19}
                      color="#FFFFFF"
                      strokeWidth={1.9}
                    />
                  </View>
                </View>

                <View
                  style={[
                    styles.actionArrowChip,
                    { backgroundColor: item.arrowBg },
                  ]}
                >
                  <ArrowUpRight
                    size={14}
                    color={item.arrowColor}
                    strokeWidth={2.1}
                  />
                </View>
              </View>

              <View style={styles.actionTextBlock}>
                <Text
                  style={[
                    styles.actionTitle,
                    isCompact && styles.actionTitleCompact,
                  ]}
                  numberOfLines={1}
                >
                  {item.label}
                </Text>
                <Text style={styles.actionSubtitle} numberOfLines={1}>
                  {item.subtitle}
                </Text>
              </View>
            </View>
          </ImageBackground>
        </View>
      </TouchableOpacity>
    );
  };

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
          activeOpacity={0.82}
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
          activeOpacity={0.78}
          accessibilityRole="button"
          accessibilityLabel="Notifications"
        >
          <View style={styles.bellInnerTint}>
            <Bell size={18} color={colors.primaryDark} strokeWidth={1.9} />
          </View>
          <View style={styles.notificationDot} />
        </TouchableOpacity>
      </View>

      {/* Hero Summary Card */}
      {isLoading ? (
        <View
          style={[styles.heroSkeleton, isCompact && styles.heroPaddingCompact]}
        >
          <Skeleton height={16} width="38%" style={{ marginBottom: 14 }} />
          <Skeleton height={44} width="28%" style={{ marginBottom: 16 }} />
          <Skeleton height={14} width="60%" />
        </View>
      ) : (
        <TouchableOpacity
          activeOpacity={0.92}
          onPress={() => router.push('/(app)/(tabs)/cases')}
          style={styles.heroCardShadow}
          accessibilityRole="button"
          accessibilityLabel={`Active Cases ${metrics?.activeCasesCount || 0}`}
        >
          <View style={styles.heroCardClip}>
            <ImageBackground
              source={{ uri: IMAGE_ASSETS.heroJusticeBg, headers: IMAGE_HEADERS }}
              resizeMode="cover"
              style={styles.heroBg}
              imageStyle={styles.heroBgImage}
            >
              <View style={styles.heroScrim} />
              <View style={styles.heroEdgeGlow} />

              <View
                style={[
                  styles.heroInner,
                  isCompact && styles.heroPaddingCompact,
                ]}
              >
                <View style={styles.heroHeaderRow}>
                  <View style={styles.heroBadge}>
                    <View style={styles.liveDot} />
                    <Text style={styles.heroBadgeText}>PRACTICE OVERVIEW</Text>
                  </View>

                  <View style={styles.heroEmblemOuter}>
                    <View style={styles.heroEmblemInner}>
                      <Scale size={19} color="#FFFFFF" strokeWidth={1.85} />
                    </View>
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
          </View>
        </TouchableOpacity>
      )}

      {/* 2-Column Photo-Backed KPI Cards (Total Clients & Hearings) */}
      {isLoading ? (
        <View style={[styles.bentoRow, isCompact && styles.bentoRowCompact]}>
          {[1, 2].map((i) => (
            <View key={i} style={styles.statSkeletonCard}>
              <Skeleton
                height={42}
                width={42}
                style={{ borderRadius: 14, marginBottom: 16 }}
              />
              <Skeleton height={28} width="45%" style={{ marginBottom: 6 }} />
              <Skeleton height={12} width="70%" />
            </View>
          ))}
        </View>
      ) : (
        <View style={[styles.bentoRow, isCompact && styles.bentoRowCompact]}>
          {/* Total Clients Card */}
          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.kpiCardShadow}
            onPress={() => router.push('/(app)/(tabs)/clients')}
            accessibilityRole="button"
            accessibilityLabel={`Total Clients ${metrics?.totalClientsCount || 0}`}
          >
            <View style={styles.kpiCardClip}>
              <ImageBackground
                source={{
                  uri: IMAGE_ASSETS.totalClientsBg,
                  headers: IMAGE_HEADERS,
                }}
                resizeMode="cover"
                style={styles.kpiBg}
                imageStyle={styles.clientsBgImage}
              >
                <View style={styles.clientsScrim} />
                <View style={styles.kpiCornerGlowBlue} />

                <View
                  style={[
                    styles.kpiInner,
                    isCompact && styles.kpiInnerCompact,
                  ]}
                >
                  <View style={styles.kpiTopRow}>
                    <View style={styles.kpiEmblemOuterBlue}>
                      <View style={styles.kpiEmblemInnerBlue}>
                        <Users size={17} color="#EFF6FF" strokeWidth={1.9} />
                      </View>
                    </View>
                    <View style={styles.kpiArrowBadge}>
                      <ArrowUpRight
                        size={14}
                        color="rgba(255,255,255,0.9)"
                        strokeWidth={2}
                      />
                    </View>
                  </View>

                  <View style={styles.kpiBottomBlock}>
                    <Text style={styles.kpiEyebrowBlue} numberOfLines={1}>
                      PORTFOLIO
                    </Text>
                    <Text
                      style={[
                        styles.kpiValue,
                        isCompact && styles.kpiValueCompact,
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                    >
                      {metrics ? metrics.totalClientsCount.toLocaleString() : '0'}
                    </Text>
                    <Text style={styles.kpiLabel} numberOfLines={1}>
                      Total Clients
                    </Text>
                    <Text style={styles.kpiHint} numberOfLines={1}>
                      {metrics && metrics.totalClientsCount > 0
                        ? `${metrics.totalClientsCount} registered`
                        : 'Tap to add clients'}
                    </Text>
                  </View>
                </View>
              </ImageBackground>
            </View>
          </TouchableOpacity>

          {/* Hearings Card */}
          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.kpiCardShadow}
            onPress={() => router.push('/(app)/(tabs)/calendar')}
            accessibilityRole="button"
            accessibilityLabel={`Upcoming Hearings ${metrics?.upcomingHearingsCount || 0}`}
          >
            <View style={styles.kpiCardClip}>
              <ImageBackground
                source={{
                  uri: IMAGE_ASSETS.hearingsBg,
                  headers: IMAGE_HEADERS,
                }}
                resizeMode="cover"
                style={styles.kpiBg}
                imageStyle={styles.hearingsBgImage}
              >
                <View style={styles.hearingsScrim} />
                <View style={styles.kpiCornerGlowAmber} />

                <View
                  style={[
                    styles.kpiInner,
                    isCompact && styles.kpiInnerCompact,
                  ]}
                >
                  <View style={styles.kpiTopRow}>
                    <View style={styles.kpiEmblemOuterAmber}>
                      <View style={styles.kpiEmblemInnerAmber}>
                        <CalendarClock
                          size={18}
                          color="#FFFBEB"
                          strokeWidth={1.9}
                        />
                      </View>
                    </View>
                    <View style={styles.kpiArrowBadge}>
                      <ArrowUpRight
                        size={14}
                        color="rgba(255,255,255,0.9)"
                        strokeWidth={2}
                      />
                    </View>
                  </View>

                  <View style={styles.kpiBottomBlock}>
                    <Text style={styles.kpiEyebrowAmber} numberOfLines={1}>
                      SCHEDULE
                    </Text>
                    <Text
                      style={[
                        styles.kpiValue,
                        isCompact && styles.kpiValueCompact,
                      ]}
                      numberOfLines={1}
                      adjustsFontSizeToFit
                      minimumFontScale={0.78}
                    >
                      {metrics ? String(metrics.upcomingHearingsCount) : '0'}
                    </Text>
                    <Text style={styles.kpiLabel} numberOfLines={1}>
                      Hearings
                    </Text>
                    <Text style={styles.kpiHint} numberOfLines={1}>
                      {metrics?.todayCasesCount
                        ? `${metrics.todayCasesCount} listed today`
                        : 'Upcoming docket'}
                    </Text>
                  </View>
                </View>
              </ImageBackground>
            </View>
          </TouchableOpacity>
        </View>
      )}

      {/* Quick Actions — 2×2 Bento Grid (Phones) / 4-Column Row (Tablets & Web) */}
      <SectionHeader title="Quick Actions" />
      <View style={styles.actionGridWrapper}>
        {isTablet ? (
          <View style={styles.actionGridRow}>
            {QUICK_ACTIONS.map(renderQuickActionTile)}
          </View>
        ) : (
          <>
            <View
              style={[
                styles.actionGridRow,
                isCompact && styles.actionGridRowCompact,
              ]}
            >
              {QUICK_ACTIONS.slice(0, 2).map(renderQuickActionTile)}
            </View>
            <View
              style={[
                styles.actionGridRow,
                isCompact && styles.actionGridRowCompact,
              ]}
            >
              {QUICK_ACTIONS.slice(2, 4).map(renderQuickActionTile)}
            </View>
          </>
        )}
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
                uri: IMAGE_ASSETS.nextHearingBg,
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
                      color={colors.primaryDark}
                      strokeWidth={1.85}
                    />
                    <Text style={styles.metaText} numberOfLines={1}>
                      {metrics.nextHearing.court}
                    </Text>
                  </View>
                  <View style={styles.metaPill}>
                    <Clock
                      size={13}
                      color={colors.primaryDark}
                      strokeWidth={1.85}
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
              uri: IMAGE_ASSETS.nextHearingBg,
              headers: IMAGE_HEADERS,
            }}
            resizeMode="cover"
            style={styles.emptySpotlightBg}
            imageStyle={styles.subtleEmptyBgImage}
          >
            <View style={styles.emptySpotlightRow}>
              <View style={styles.listEmblemOuter}>
                <View style={styles.listEmblemInner}>
                  <Calendar
                    size={17}
                    color={colors.primaryDark}
                    strokeWidth={1.85}
                  />
                </View>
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
              <View style={styles.listEmblemOuter}>
                <View style={styles.listEmblemInner}>
                  <Calendar
                    size={16}
                    color={colors.primaryDark}
                    strokeWidth={1.85}
                  />
                </View>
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
              <ChevronRight
                size={17}
                color={colors.textSecondary}
                strokeWidth={1.8}
              />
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
            let outerBg = 'rgba(67, 41, 102, 0.10)';
            let innerBg: string = colors.lavenderSoft;

            if (item.icon === 'check') {
              ActivityIcon = CheckCircle2;
              iconColor = colors.successForeground;
              outerBg = 'rgba(22, 163, 74, 0.10)';
              innerBg = colors.successLight;
            } else if (item.icon === 'users') {
              ActivityIcon = Users;
              iconColor = '#1E40AF';
              outerBg = 'rgba(30, 64, 175, 0.10)';
              innerBg = '#DBEAFE';
            } else if (item.icon === 'trending') {
              ActivityIcon = TrendingUp;
              iconColor = colors.warningForeground;
              outerBg = 'rgba(217, 119, 6, 0.12)';
              innerBg = colors.warningLight;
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
                    styles.activityRingOuter,
                    { backgroundColor: outerBg },
                  ]}
                >
                  <View
                    style={[
                      styles.activityIconCircle,
                      { backgroundColor: innerBg },
                    ]}
                  >
                    <ActivityIcon size={15} color={iconColor} strokeWidth={1.85} />
                  </View>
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
    maxWidth: 860,
    alignSelf: 'center',
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },
  fillLayer: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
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
    padding: 2.5,
    borderRadius: radii.full,
    borderWidth: 1.5,
    borderColor: 'rgba(67, 41, 102, 0.22)',
    backgroundColor: 'rgba(67, 41, 102, 0.05)',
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
    letterSpacing: 0.5,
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
    width: 46,
    height: 46,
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
  bellInnerTint: {
    width: 36,
    height: 36,
    borderRadius: radii.full,
    backgroundColor: colors.lavenderSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  notificationDot: {
    position: 'absolute',
    top: 9,
    right: 10,
    width: 9,
    height: 9,
    borderRadius: 4.5,
    backgroundColor: colors.destructive,
    borderWidth: 2,
    borderColor: colors.card,
  },

  /* Hero Card (Outer shadow + Inner clip for Android compatibility) */
  heroSkeleton: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.xl + 4,
    padding: spacing.lg,
    marginBottom: spacing.md,
  },
  heroCardShadow: {
    borderRadius: radii.xl + 4,
    marginBottom: spacing.md,
    backgroundColor: colors.primaryDark,
    ...shadows.hover,
  },
  heroCardClip: {
    borderRadius: radii.xl + 4,
    overflow: 'hidden',
    backgroundColor: colors.primaryDark,
  },
  heroBg: {
    width: '100%',
    backgroundColor: colors.primaryDark,
  },
  heroBgImage: {
    opacity: 0.58,
    borderRadius: radii.xl + 4,
  },
  heroScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(24, 14, 38, 0.78)',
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
    borderColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: spacing.sm + 3,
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
  heroEmblemOuter: {
    padding: 4,
    borderRadius: 15,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  heroEmblemInner: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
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
    gap: 5,
  },
  heroMetricTitle: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.semibold,
    color: colors.textInverse,
  },
  heroPill: {
    alignSelf: 'flex-start',
    backgroundColor: 'rgba(226, 221, 231, 0.20)',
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
    borderTopColor: 'rgba(255, 255, 255, 0.16)',
    gap: spacing.sm,
  },
  heroFooterText: {
    fontSize: typography.sizes.bodySm,
    color: colors.lavenderMuted,
    flex: 1,
    minWidth: 0,
  },
  heroFooterArrow: {
    width: 30,
    height: 30,
    borderRadius: radii.full,
    backgroundColor: 'rgba(255, 255, 255, 0.16)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  /* 2-Column Photo-Backed KPI Cards */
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
  kpiCardShadow: {
    flex: 1,
    minWidth: 0,
    borderRadius: radii.xl,
    backgroundColor: '#1E293B',
    ...shadows.hover,
  },
  kpiCardClip: {
    flex: 1,
    borderRadius: radii.xl,
    overflow: 'hidden',
  },
  kpiBg: {
    flex: 1,
    minHeight: 152,
  },
  clientsBgImage: {
    opacity: 0.62,
    borderRadius: radii.xl,
    transform: [{ scale: 1.18 }, { translateX: -8 }],
  },
  hearingsBgImage: {
    opacity: 0.56,
    borderRadius: radii.xl,
    transform: [{ scale: 1.32 }, { translateX: 12 }],
  },
  clientsScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(17, 28, 48, 0.80)',
  },
  hearingsScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(54, 31, 14, 0.80)',
  },
  kpiCornerGlowBlue: {
    position: 'absolute',
    bottom: -36,
    right: -30,
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: 'rgba(96, 165, 250, 0.16)',
  },
  kpiCornerGlowAmber: {
    position: 'absolute',
    bottom: -36,
    right: -30,
    width: 112,
    height: 112,
    borderRadius: 56,
    backgroundColor: 'rgba(251, 191, 36, 0.16)',
  },
  kpiInner: {
    flex: 1,
    justifyContent: 'space-between',
    padding: spacing.base,
  },
  kpiInnerCompact: {
    padding: spacing.md,
  },
  kpiTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  kpiEmblemOuterBlue: {
    padding: 4,
    borderRadius: 14,
    backgroundColor: 'rgba(96, 165, 250, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(147, 197, 253, 0.30)',
  },
  kpiEmblemInnerBlue: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(37, 99, 235, 0.55)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiEmblemOuterAmber: {
    padding: 4,
    borderRadius: 14,
    backgroundColor: 'rgba(251, 191, 36, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.28)',
  },
  kpiEmblemInnerAmber: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(217, 119, 6, 0.58)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiArrowBadge: {
    width: 26,
    height: 26,
    borderRadius: radii.full,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiBottomBlock: {
    minWidth: 0,
  },
  kpiEyebrowBlue: {
    fontSize: 9.5,
    fontWeight: typography.weights.bold,
    color: '#93C5FD',
    letterSpacing: 0.9,
    marginBottom: 2,
  },
  kpiEyebrowAmber: {
    fontSize: 9.5,
    fontWeight: typography.weights.bold,
    color: '#FCD34D',
    letterSpacing: 0.9,
    marginBottom: 2,
  },
  kpiValue: {
    fontSize: 30,
    fontWeight: typography.weights.heavy,
    color: '#FFFFFF',
    letterSpacing: -0.7,
    fontVariant: ['tabular-nums'],
    marginBottom: 2,
  },
  kpiValueCompact: {
    fontSize: 25,
  },
  kpiLabel: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.bold,
    color: '#F8FAFC',
  },
  kpiHint: {
    fontSize: typography.sizes.caption,
    color: 'rgba(226, 232, 240, 0.80)',
    marginTop: 2,
  },

  /* 2×2 Quick Action Bento Grid */
  actionGridWrapper: {
    gap: spacing.sm + 2,
    marginBottom: spacing.md,
  },
  actionGridRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.sm + 2,
  },
  actionGridRowCompact: {
    gap: spacing.sm,
  },
  actionCardShadow: {
    flex: 1,
    minWidth: 0,
    borderRadius: radii.xl,
    borderWidth: 1,
    backgroundColor: colors.card,
    ...shadows.sm,
  },
  actionCardClip: {
    flex: 1,
    borderRadius: radii.xl - 1,
    overflow: 'hidden',
  },
  actionCardBg: {
    flex: 1,
  },
  actionBgImg: {
    opacity: 0.14,
    borderRadius: radii.xl - 1,
  },
  actionInner: {
    flex: 1,
    justifyContent: 'space-between',
    padding: spacing.md + 2,
    minHeight: 112,
  },
  actionInnerCompact: {
    padding: spacing.md,
    minHeight: 102,
  },
  actionTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
  },
  emblemOuter: {
    padding: 4,
    borderRadius: 15,
    borderWidth: 1,
  },
  emblemOuterCompact: {
    padding: 3.5,
    borderRadius: 13,
  },
  emblemInner: {
    width: 34,
    height: 34,
    borderRadius: 11,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.sm,
  },
  emblemInnerCompact: {
    width: 30,
    height: 30,
    borderRadius: 9,
  },
  actionArrowChip: {
    width: 24,
    height: 24,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionTextBlock: {
    minWidth: 0,
  },
  actionTitle: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  actionTitleCompact: {
    fontSize: typography.sizes.bodySm + 0.5,
  },
  actionSubtitle: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    fontWeight: typography.weights.medium,
    marginTop: 2,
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
    gap: spacing.sm + 2,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  listEmblemOuter: {
    padding: 3.5,
    borderRadius: 13,
    backgroundColor: 'rgba(67, 41, 102, 0.07)',
    borderWidth: 1,
    borderColor: 'rgba(67, 41, 102, 0.14)',
    flexShrink: 0,
  },
  listEmblemInner: {
    width: 32,
    height: 32,
    borderRadius: 9,
    backgroundColor: colors.lavenderSoft,
    alignItems: 'center',
    justifyContent: 'center',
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
  activityRingOuter: {
    padding: 3.5,
    borderRadius: radii.full,
    flexShrink: 0,
  },
  activityIconCircle: {
    width: 30,
    height: 30,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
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
