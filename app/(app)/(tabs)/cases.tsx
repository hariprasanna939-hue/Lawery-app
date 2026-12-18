import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  RefreshControl,
  ImageBackground,
  useWindowDimensions,
  Platform,
  type ViewStyle,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Trash2,
  Scale,
  CalendarClock,
  Briefcase,
  AlertCircle,
  CheckCircle2,
  Archive,
  Gavel,
  Landmark,
  Calendar,
  ChevronRight,
  type LucideIcon,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { AppHeader } from '@/components/layout/AppHeader';
import { SearchFilterBar } from '@/components/ui/SearchFilterBar';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { casesService } from '@/services/cases.service';
import { CaseRecord } from '@/types';
import { colors, spacing, typography, radii, shadows } from '@/theme';

const IMAGE_ASSETS = {
  activeCasesBg:
    'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/c1/The_scales_of_justice_%284984060658%29.jpg/1280px-The_scales_of_justice_%284984060658%29.jpg?utm_source=commons.wikimedia.org&utm_campaign=index&utm_content=thumbnail',
  pendingHearingsBg:
    'https://upload.wikimedia.org/wikipedia/commons/1/13/North_on_main_floor_of_Historic_Utah_County_Courthouse%2C_Jul_15.jpg?utm_source=commons.wikimedia.org&utm_campaign=index&utm_content=original',
} as const;

const IMAGE_HEADERS =
  Platform.OS === 'web'
    ? undefined
    : { 'User-Agent': 'AdvocateCaseHub/1.0 (mobile-app)' };

const FILTER_TABS = ['All Cases', 'High Priority', 'Archived'];

function hasScheduledHearing(hearing?: string): boolean {
  return Boolean(hearing && hearing !== 'None' && hearing.trim() !== '');
}

export default function CasesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [caseToDelete, setCaseToDelete] = useState<CaseRecord | null>(null);

  const isCompact = width < 360;
  const isTablet = width >= 680;

  const filterParam =
    activeTab === 1 ? 'high_priority' : activeTab === 2 ? 'archived' : 'all';

  const {
    data: cases = [],
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['cases', filterParam],
    queryFn: () => casesService.getCases(filterParam),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => casesService.deleteCase(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cases'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      setCaseToDelete(null);
    },
  });

  const handleDeleteConfirm = useCallback(() => {
    if (caseToDelete) {
      deleteMutation.mutate(caseToDelete.id);
    }
  }, [caseToDelete, deleteMutation]);

  const filteredCases = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return cases;

    return cases.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.number.toLowerCase().includes(q) ||
        c.court.toLowerCase().includes(q) ||
        c.judge.toLowerCase().includes(q)
    );
  }, [cases, searchQuery]);

  const { activeCasesCount, pendingHearingsCount, urgentCount } = useMemo(() => {
    let active = 0;
    let pending = 0;
    let urgent = 0;

    for (const c of cases) {
      if (c.status !== 'archived' && c.status !== 'disposed') {
        active += 1;
      }
      if (hasScheduledHearing(c.hearing)) {
        pending += 1;
      }
      if (c.urgent) {
        urgent += 1;
      }
    }

    return {
      activeCasesCount: active,
      pendingHearingsCount: pending,
      urgentCount: urgent,
    };
  }, [cases]);

  const floatingBottomClearance = Math.max(insets.bottom, 12) + 104;

  const renderCaseItem = useCallback(
    ({ item }: { item: CaseRecord }) => {
      const isInactive =
        item.status === 'archived' || item.status === 'disposed';
      const isUrgent = Boolean(item.urgent && !isInactive);
      const hearingScheduled = hasScheduledHearing(item.hearing);

      let CardIcon: LucideIcon = Briefcase;
      let emblemOuterStyle: ViewStyle = styles.emblemOuterDefault;
      let emblemInnerStyle: ViewStyle = styles.emblemInnerDefault;
      let emblemColor: string = colors.primaryDark;
      let accentBarStyle: ViewStyle = styles.accentActive;

      if (isUrgent) {
        CardIcon = AlertCircle;
        emblemOuterStyle = styles.emblemOuterUrgent;
        emblemInnerStyle = styles.emblemInnerUrgent;
        emblemColor = colors.danger;
        accentBarStyle = styles.accentUrgent;
      } else if (isInactive) {
        CardIcon = item.status === 'disposed' ? CheckCircle2 : Archive;
        emblemOuterStyle = styles.emblemOuterMuted;
        emblemInnerStyle = styles.emblemInnerMuted;
        emblemColor = colors.textSecondary;
        accentBarStyle = styles.accentMuted;
      }

      const judgeInitial =
        item.judgeInit || item.judge?.trim().charAt(0).toUpperCase() || 'J';

      return (
        <TouchableOpacity
          activeOpacity={0.86}
          style={[styles.caseCardShadow, isUrgent && styles.caseCardUrgentBorder]}
          onPress={() =>
            router.push({
              pathname: '/(app)/cases/[caseId]',
              params: { caseId: item.id },
            })
          }
          accessibilityRole="button"
          accessibilityLabel={`Open case ${item.number}, ${item.title}`}
        >
          <View style={styles.caseCardClip}>
            {/* Left status indicator rail */}
            <View style={[styles.accentBar, accentBarStyle]} />

            {/* Subtle architectural watermark */}
            <View pointerEvents="none" style={styles.cardWatermark}>
              <Scale
                size={84}
                color={
                  isUrgent
                    ? 'rgba(220, 38, 38, 0.045)'
                    : 'rgba(67, 41, 102, 0.04)'
                }
                strokeWidth={1.3}
              />
            </View>

            <View
              style={[
                styles.caseCardBody,
                isCompact && styles.caseCardBodyCompact,
              ]}
            >
              {/* Header: Emblem + Case Number + Status + Delete */}
              <View style={styles.cardHeader}>
                <View style={styles.headerLeftCluster}>
                  <View style={[styles.cardEmblemOuter, emblemOuterStyle]}>
                    <View style={[styles.cardEmblemInner, emblemInnerStyle]}>
                      <CardIcon size={14} color={emblemColor} strokeWidth={2} />
                    </View>
                  </View>

                  <View style={styles.numberRow}>
                    <View style={styles.caseNumberChip}>
                      <Text
                        style={[styles.caseNumber, styles.tabularText]}
                        numberOfLines={1}
                        ellipsizeMode="middle"
                      >
                        {item.number}
                      </Text>
                    </View>

                    {isUrgent ? (
                      <View style={styles.badgeSlot}>
                        <StatusBadge label="Urgent" variant="urgent" showDot />
                      </View>
                    ) : isInactive ? (
                      <View style={styles.mutedStatusChip}>
                        <Text style={styles.mutedStatusText}>
                          {item.status === 'disposed' ? 'Disposed' : 'Archived'}
                        </Text>
                      </View>
                    ) : null}
                  </View>
                </View>

                <TouchableOpacity
                  onPress={() => setCaseToDelete(item)}
                  style={styles.deleteButton}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                  accessibilityRole="button"
                  accessibilityLabel={`Delete ${item.number}`}
                >
                  <Trash2 size={15} color={colors.textTertiary} strokeWidth={1.9} />
                </TouchableOpacity>
              </View>

              {/* Title & Matter Type Pill */}
              <Text style={styles.caseTitle} numberOfLines={2}>
                {item.title}
              </Text>
              {Boolean(item.type) && (
                <View style={styles.caseTypePill}>
                  <Gavel size={11} color={colors.textSecondary} strokeWidth={1.9} />
                  <Text style={styles.caseTypeText} numberOfLines={1}>
                    {item.type}
                  </Text>
                </View>
              )}

              {/* Court & Judge Metadata Container */}
              <View style={styles.metaBlock}>
                <View style={styles.metaRow}>
                  <View style={styles.metaIconSlot}>
                    <Landmark
                      size={13}
                      color={colors.primaryDark}
                      strokeWidth={1.9}
                    />
                  </View>
                  <Text style={styles.metaLabel}>Court</Text>
                  <Text style={styles.metaValue} numberOfLines={1}>
                    {item.court}
                  </Text>
                </View>

                <View style={styles.metaDivider} />

                <View style={styles.metaRow}>
                  <View style={styles.metaIconSlot}>
                    <View style={styles.judgeRing}>
                      <Text style={styles.judgeBadgeText}>{judgeInitial}</Text>
                    </View>
                  </View>
                  <Text style={styles.metaLabel}>Judge</Text>
                  <Text style={styles.metaValue} numberOfLines={1}>
                    {item.judge}
                  </Text>
                </View>
              </View>

              {/* Footer: Hearing Pill + Open Chevron */}
              <View style={styles.cardFooter}>
                <View
                  style={[
                    styles.hearingPill,
                    isUrgent && hearingScheduled && styles.hearingPillUrgent,
                    !hearingScheduled && styles.hearingPillMuted,
                  ]}
                >
                  {hearingScheduled ? (
                    <CalendarClock
                      size={13}
                      color={isUrgent ? colors.danger : colors.primaryDark}
                      strokeWidth={1.9}
                    />
                  ) : (
                    <Calendar
                      size={13}
                      color={colors.textTertiary}
                      strokeWidth={1.9}
                    />
                  )}
                  <Text
                    style={[
                      styles.hearingText,
                      styles.tabularText,
                      isUrgent && hearingScheduled && styles.hearingTextUrgent,
                      !hearingScheduled && styles.hearingTextMuted,
                    ]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    {hearingScheduled
                      ? `Next Hearing: ${item.hearing}`
                      : 'No hearing scheduled'}
                  </Text>
                </View>

                <View
                  style={[
                    styles.chevronCircle,
                    isUrgent && styles.chevronCircleUrgent,
                  ]}
                >
                  <ChevronRight
                    size={15}
                    color={isUrgent ? colors.danger : colors.primaryDark}
                    strokeWidth={2.1}
                  />
                </View>
              </View>
            </View>
          </View>
        </TouchableOpacity>
      );
    },
    [isCompact, router]
  );

  return (
    <ScreenContainer>
      <View
        style={[
          styles.responsiveShell,
          isTablet && styles.tabletShell,
        ]}
      >
        <AppHeader
          title="Case Management"
          subtitle="Active docket & legal proceedings"
          rightAction={
            <TouchableOpacity
              activeOpacity={0.85}
              onPress={() => router.push('/(app)/cases/new')}
              style={[
                styles.addCaseBtn,
                isCompact && styles.addCaseBtnCompact,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Add new case"
            >
              <Plus size={17} color={colors.textInverse} strokeWidth={2.2} />
              {!isCompact && (
                <Text style={styles.addCaseBtnText}>Add Case</Text>
              )}
            </TouchableOpacity>
          }
        />

        {/* Photo-Backed Executive KPI Row */}
        <View style={[styles.kpiRow, isCompact && styles.kpiRowCompact]}>
          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.kpiCardShadow}
            onPress={() => setActiveTab(0)}
            accessibilityRole="button"
            accessibilityLabel={`Active Cases ${activeCasesCount}`}
          >
            <View style={styles.kpiCardClip}>
              <ImageBackground
                source={{
                  uri: IMAGE_ASSETS.activeCasesBg,
                  headers: IMAGE_HEADERS,
                }}
                resizeMode="cover"
                style={styles.kpiBg}
                imageStyle={styles.activeBgImage}
              >
                <View style={styles.activeScrim} />
                <View style={styles.glowLavender} />

                <View
                  style={[styles.kpiInner, isCompact && styles.kpiInnerCompact]}
                >
                  <View style={styles.kpiEmblemOuterDark}>
                    <View style={styles.kpiEmblemInnerDark}>
                      <Scale
                        size={isCompact ? 15 : 17}
                        color="#FFFFFF"
                        strokeWidth={1.9}
                      />
                    </View>
                  </View>

                  <View style={styles.kpiTextCol}>
                    <Text style={styles.kpiEyebrowLavender} numberOfLines={1}>
                      DOCKET
                    </Text>
                    <Text
                      style={[
                        styles.kpiValueDark,
                        isCompact && styles.kpiValueCompact,
                      ]}
                      numberOfLines={1}
                    >
                      {activeCasesCount}
                    </Text>
                    <Text style={styles.kpiLabelDark} numberOfLines={1}>
                      Active Cases
                    </Text>
                  </View>
                </View>
              </ImageBackground>
            </View>
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.9}
            style={styles.kpiCardShadow}
            onPress={() => router.push('/(app)/(tabs)/calendar')}
            accessibilityRole="button"
            accessibilityLabel={`Pending Hearings ${pendingHearingsCount}`}
          >
            <View style={styles.kpiCardClip}>
              <ImageBackground
                source={{
                  uri: IMAGE_ASSETS.pendingHearingsBg,
                  headers: IMAGE_HEADERS,
                }}
                resizeMode="cover"
                style={styles.kpiBg}
                imageStyle={styles.hearingsBgImage}
              >
                <View style={styles.hearingsScrim} />
                <View style={styles.glowAmber} />

                <View
                  style={[styles.kpiInner, isCompact && styles.kpiInnerCompact]}
                >
                  <View style={styles.kpiEmblemOuterAmber}>
                    <View style={styles.kpiEmblemInnerAmber}>
                      <CalendarClock
                        size={isCompact ? 15 : 17}
                        color="#FFFBEB"
                        strokeWidth={1.9}
                      />
                    </View>
                  </View>

                  <View style={styles.kpiTextCol}>
                    <Text style={styles.kpiEyebrowAmber} numberOfLines={1}>
                      SCHEDULE
                    </Text>
                    <Text
                      style={[
                        styles.kpiValueDark,
                        isCompact && styles.kpiValueCompact,
                      ]}
                      numberOfLines={1}
                    >
                      {pendingHearingsCount}
                    </Text>
                    <Text style={styles.kpiLabelAmber} numberOfLines={1}>
                      Pending Hearings
                    </Text>
                  </View>
                </View>
              </ImageBackground>
            </View>
          </TouchableOpacity>
        </View>

        {/* Search & Filter Bar */}
        <SearchFilterBar
          searchPlaceholder="Search by case number, title, or court..."
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          filters={FILTER_TABS}
          activeFilterIndex={activeTab}
          onSelectFilter={setActiveTab}
        />

        {/* Subtle Results Meta Strip */}
        {!isLoading && !isError && cases.length > 0 && (
          <View style={styles.summaryStrip}>
            <Text style={[styles.summaryCount, styles.tabularText]}>
              {filteredCases.length}{' '}
              {filteredCases.length === 1 ? 'matter' : 'matters'}
              {searchQuery.trim() ? ' matched' : ''}
            </Text>
            {urgentCount > 0 && activeTab !== 2 && (
              <View style={styles.urgentSummaryChip}>
                <View style={styles.urgentDot} />
                <Text style={[styles.urgentSummaryText, styles.tabularText]}>
                  {urgentCount} urgent
                </Text>
              </View>
            )}
          </View>
        )}

        {/* List / Async States */}
        {isLoading ? (
          <LoadingState message="Loading practice case filings..." />
        ) : isError ? (
          <ErrorState
            title="Cases Failed to Load"
            message={error?.message || 'Failed to retrieve cases.'}
            onRetry={() => refetch()}
          />
        ) : (
          <FlatList
            data={filteredCases}
            keyExtractor={(item) => item.id}
            renderItem={renderCaseItem}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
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
            contentContainerStyle={[
              styles.listContent,
              { paddingBottom: floatingBottomClearance },
            ]}
            ListEmptyComponent={
              <EmptyState
                title="No Cases Found"
                description={
                  searchQuery
                    ? `No case matched "${searchQuery}". Try adjusting your search query.`
                    : activeTab === 1
                    ? 'No high priority proceedings currently pending.'
                    : activeTab === 2
                    ? 'No archived cases in this portfolio.'
                    : 'Get started by creating your firm’s first case matter.'
                }
                actionTitle={
                  activeTab === 0 && !searchQuery ? 'Add New Case' : undefined
                }
                onAction={() => router.push('/(app)/cases/new')}
              />
            }
          />
        )}
      </View>

      {/* Confirmation Dialog for Destructive Action */}
      <ConfirmDialog
        visible={!!caseToDelete}
        title="Delete Case Matter"
        message={`Are you sure you want to delete ${caseToDelete?.number} (${caseToDelete?.title})? This action cannot be undone.`}
        confirmText={deleteMutation.isPending ? 'Deleting...' : 'Delete Case'}
        cancelText="Cancel"
        isDestructive
        onConfirm={handleDeleteConfirm}
        onCancel={() => {
          if (!deleteMutation.isPending) {
            setCaseToDelete(null);
          }
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  responsiveShell: {
    flex: 1,
    width: '100%',
  },
  tabletShell: {
    maxWidth: 860,
    alignSelf: 'center',
  },
  tabularText: {
    fontVariant: ['tabular-nums'],
  },

  /* Header Action Pill */
  addCaseBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    backgroundColor: colors.primaryDark,
    paddingHorizontal: spacing.md,
    height: 38,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    ...shadows.sm,
  },
  addCaseBtnCompact: {
    width: 38,
    paddingHorizontal: 0,
  },
  addCaseBtnText: {
    fontSize: typography.sizes.bodySm,
    lineHeight: 18,
    fontFamily: typography.fontSemiBold,
    color: colors.textInverse,
  },

  /* Photo-Backed KPI Row */
  kpiRow: {
    flexDirection: 'row',
    alignItems: 'stretch',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  kpiRowCompact: {
    gap: spacing.sm,
  },
  kpiCardShadow: {
    flex: 1,
    minWidth: 0,
    borderRadius: radii.xl,
    backgroundColor: colors.primaryDark,
    ...shadows.hover,
  },
  kpiCardClip: {
    flex: 1,
    borderRadius: radii.xl,
    overflow: 'hidden',
  },
  kpiBg: {
    flex: 1,
    minHeight: 96,
  },
  activeBgImage: {
    opacity: 0.54,
    borderRadius: radii.xl,
    transform: [{ scale: 1.25 }, { translateX: -6 }],
  },
  hearingsBgImage: {
    opacity: 0.54,
    borderRadius: radii.xl,
    transform: [{ scale: 1.2 }, { translateX: 8 }],
  },
  activeScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(24, 14, 38, 0.80)',
  },
  hearingsScrim: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(54, 31, 14, 0.80)',
  },
  glowLavender: {
    position: 'absolute',
    right: -24,
    bottom: -30,
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(226, 221, 231, 0.14)',
  },
  glowAmber: {
    position: 'absolute',
    right: -24,
    bottom: -30,
    width: 88,
    height: 88,
    borderRadius: 44,
    backgroundColor: 'rgba(251, 191, 36, 0.18)',
  },
  kpiInner: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    gap: spacing.sm + 2,
  },
  kpiInnerCompact: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm + 2,
    gap: spacing.sm,
  },
  kpiEmblemOuterDark: {
    padding: 3.5,
    borderRadius: 14,
    backgroundColor: 'rgba(255, 255, 255, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.20)',
    flexShrink: 0,
  },
  kpiEmblemInnerDark: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiEmblemOuterAmber: {
    padding: 3.5,
    borderRadius: 14,
    backgroundColor: 'rgba(251, 191, 36, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(253, 224, 71, 0.30)',
    flexShrink: 0,
  },
  kpiEmblemInnerAmber: {
    width: 32,
    height: 32,
    borderRadius: 10,
    backgroundColor: 'rgba(217, 119, 6, 0.56)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiTextCol: {
    flex: 1,
    minWidth: 0,
  },
  kpiEyebrowLavender: {
    fontSize: 9,
    fontWeight: typography.weights.bold,
    color: colors.lavenderSoft,
    letterSpacing: 0.9,
    marginBottom: 1,
  },
  kpiEyebrowAmber: {
    fontSize: 9,
    fontWeight: typography.weights.bold,
    color: '#FCD34D',
    letterSpacing: 0.9,
    marginBottom: 1,
  },
  kpiValueDark: {
    fontSize: 24,
    lineHeight: 28,
    fontWeight: typography.weights.heavy,
    color: colors.textInverse,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
  },
  kpiValueCompact: {
    fontSize: 21,
    lineHeight: 25,
  },
  kpiLabelDark: {
    fontSize: typography.sizes.caption,
    lineHeight: 15,
    color: 'rgba(237, 233, 244, 0.86)',
    fontWeight: typography.weights.medium,
  },
  kpiLabelAmber: {
    fontSize: typography.sizes.caption,
    lineHeight: 15,
    color: 'rgba(254, 243, 199, 0.90)',
    fontWeight: typography.weights.medium,
  },

  /* Results Summary Strip */
  summaryStrip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs,
    marginBottom: spacing.sm,
    paddingHorizontal: 2,
  },
  summaryCount: {
    fontSize: typography.sizes.caption,
    fontFamily: typography.fontSemiBold,
    color: colors.textSecondary,
    letterSpacing: 0.2,
  },
  urgentSummaryChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.full,
    backgroundColor: 'rgba(220, 38, 38, 0.08)',
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.16)',
  },
  urgentDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.danger,
  },
  urgentSummaryText: {
    fontSize: 11,
    fontFamily: typography.fontSemiBold,
    color: colors.danger,
  },

  /* FlatList */
  listContent: {
    paddingTop: 2,
  },

  /* Case Card */
  caseCardShadow: {
    borderRadius: radii.xl,
    marginBottom: spacing.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  caseCardUrgentBorder: {
    borderColor: 'rgba(220, 38, 38, 0.22)',
  },
  caseCardClip: {
    borderRadius: radii.xl - 1,
    overflow: 'hidden',
    flexDirection: 'row',
    backgroundColor: colors.surface,
    position: 'relative',
  },
  accentBar: {
    width: 4,
  },
  accentActive: {
    backgroundColor: colors.primaryDark,
  },
  accentUrgent: {
    backgroundColor: colors.danger,
  },
  accentMuted: {
    backgroundColor: colors.textTertiary,
  },
  cardWatermark: {
    position: 'absolute',
    right: -12,
    bottom: -14,
  },
  caseCardBody: {
    flex: 1,
    minWidth: 0,
    padding: spacing.base,
  },
  caseCardBodyCompact: {
    padding: spacing.md,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  headerLeftCluster: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  cardEmblemOuter: {
    padding: 3,
    borderRadius: 11,
    borderWidth: 1,
    flexShrink: 0,
  },
  cardEmblemInner: {
    width: 26,
    height: 26,
    borderRadius: 8,
    alignItems: 'center',
    justifyContent: 'center',
  },
  emblemOuterDefault: {
    backgroundColor: 'rgba(67, 41, 102, 0.08)',
    borderColor: 'rgba(67, 41, 102, 0.14)',
  },
  emblemInnerDefault: {
    backgroundColor: colors.lavenderSoft,
  },
  emblemOuterUrgent: {
    backgroundColor: 'rgba(220, 38, 38, 0.08)',
    borderColor: 'rgba(220, 38, 38, 0.18)',
  },
  emblemInnerUrgent: {
    backgroundColor: 'rgba(220, 38, 38, 0.14)',
  },
  emblemOuterMuted: {
    backgroundColor: colors.surfaceSecondary,
    borderColor: colors.border,
  },
  emblemInnerMuted: {
    backgroundColor: colors.surfaceSecondary,
  },
  numberRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  caseNumberChip: {
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.sm,
    flexShrink: 1,
    minWidth: 0,
  },
  caseNumber: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: typography.fontBold,
    color: colors.primaryDark,
    letterSpacing: 0.2,
  },
  badgeSlot: {
    flexShrink: 0,
  },
  mutedStatusChip: {
    flexShrink: 0,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2.5,
    borderRadius: radii.full,
  },
  mutedStatusText: {
    fontSize: 10.5,
    lineHeight: 14,
    fontFamily: typography.fontSemiBold,
    color: colors.textSecondary,
  },
  deleteButton: {
    width: 30,
    height: 30,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  /* Title & Type */
  caseTitle: {
    fontSize: 15.5,
    lineHeight: 22,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    letterSpacing: -0.2,
    marginBottom: spacing.xs + 2,
  },
  caseTypePill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3.5,
    borderRadius: radii.full,
    marginBottom: spacing.md,
    maxWidth: '100%',
  },
  caseTypeText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
    flexShrink: 1,
  },

  /* Court & Judge Container */
  metaBlock: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.xs + 2,
    marginBottom: spacing.md,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 4,
    gap: spacing.xs + 2,
  },
  metaIconSlot: {
    width: 22,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  judgeRing: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.lavenderSoft,
    borderWidth: 1,
    borderColor: 'rgba(67, 41, 102, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  judgeBadgeText: {
    fontSize: 9,
    fontFamily: typography.fontBold,
    color: colors.primaryDark,
  },
  metaLabel: {
    width: 46,
    fontSize: 11.5,
    lineHeight: 16,
    color: colors.textSecondary,
    fontFamily: typography.fontMedium,
    flexShrink: 0,
  },
  metaValue: {
    flex: 1,
    minWidth: 0,
    fontSize: 12.5,
    lineHeight: 17,
    color: colors.textPrimary,
    fontFamily: typography.fontSemiBold,
  },
  metaDivider: {
    height: 1,
    backgroundColor: colors.border,
    opacity: 0.75,
  },

  /* Card Footer */
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    gap: spacing.sm,
  },
  hearingPill: {
    flexShrink: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.lavenderSoft,
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 5,
    borderRadius: radii.full,
  },
  hearingPillUrgent: {
    backgroundColor: 'rgba(220, 38, 38, 0.10)',
    borderWidth: 1,
    borderColor: 'rgba(220, 38, 38, 0.16)',
  },
  hearingPillMuted: {
    backgroundColor: colors.surfaceSecondary,
  },
  hearingText: {
    flexShrink: 1,
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
  },
  hearingTextUrgent: {
    color: colors.danger,
  },
  hearingTextMuted: {
    color: colors.textTertiary,
    fontFamily: typography.fontMedium,
  },
  chevronCircle: {
    width: 26,
    height: 26,
    borderRadius: radii.full,
    backgroundColor: colors.lavenderSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  chevronCircleUrgent: {
    backgroundColor: 'rgba(220, 38, 38, 0.10)',
  },
});
