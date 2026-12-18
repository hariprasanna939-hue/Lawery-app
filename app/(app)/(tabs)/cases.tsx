import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  RefreshControl,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Trash2,
  Building2,
  User,
  Calendar,
  CalendarX,
  ChevronRight,
  Plus,
  Search,
  XCircle,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { casesService } from '@/services/cases.service';
import { CaseRecord } from '@/types';
import { colors, spacing, typography, radii } from '@/theme';

const SEGMENTS = [
  { label: 'All Cases', filter: 'all' },
  { label: 'Priority', filter: 'high_priority' },
  { label: 'Archived', filter: 'archived' },
] as const;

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
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [caseToDelete, setCaseToDelete] = useState<CaseRecord | null>(null);

  const isCompact = width < 360;
  const isTablet = width >= 680;
  const filterParam = SEGMENTS[activeTab].filter;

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
      const inactive = c.status === 'archived' || c.status === 'disposed';
      if (!inactive) active += 1;
      if (hasScheduledHearing(c.hearing)) pending += 1;
      if (c.urgent && !inactive) urgent += 1;
    }

    return {
      activeCasesCount: active,
      pendingHearingsCount: pending,
      urgentCount: urgent,
    };
  }, [cases]);

  const headerSubtitle = useMemo(() => {
    if (isLoading) return 'Syncing your legal docket...';
    const trimmed = searchQuery.trim();
    if (trimmed) {
      return `${filteredCases.length} matching "${trimmed}"`;
    }
    const label =
      activeTab === 1
        ? 'high priority'
        : activeTab === 2
        ? 'archived'
        : 'active docket';
    return `${filteredCases.length} ${
      filteredCases.length === 1 ? 'matter' : 'matters'
    } · ${label}`;
  }, [activeTab, filteredCases.length, isLoading, searchQuery]);

  const floatingBottomClearance = Math.max(insets.bottom, 12) + 104;

  const renderCaseItem = useCallback(
    ({ item }: { item: CaseRecord }) => {
      const isInactive =
        item.status === 'archived' || item.status === 'disposed';
      const isUrgent = Boolean(item.urgent && !isInactive);
      const hearingScheduled = hasScheduledHearing(item.hearing);

      return (
        <TouchableOpacity
          activeOpacity={0.72}
          style={[styles.card, isCompact && styles.cardCompact]}
          onPress={() =>
            router.push({
              pathname: '/(app)/cases/[caseId]',
              params: { caseId: item.id },
            })
          }
          accessibilityRole="button"
          accessibilityLabel={`Open case ${item.number}, ${item.title}`}
        >
          {/* Top Meta Line */}
          <View style={styles.cardTopRow}>
            <View style={styles.cardMetaLeft}>
              <Text
                style={styles.caseNumber}
                numberOfLines={1}
                ellipsizeMode="middle"
              >
                {item.number}
              </Text>
              {Boolean(item.type) && (
                <>
                  <Text style={styles.metaSep}>·</Text>
                  <Text style={styles.caseType} numberOfLines={1}>
                    {item.type}
                  </Text>
                </>
              )}
            </View>

            <View style={styles.cardTopRight}>
              {isUrgent && (
                <View style={styles.urgentTag}>
                  <View style={styles.urgentTagDot} />
                  <Text style={styles.urgentTagText}>Urgent</Text>
                </View>
              )}
              {isInactive && (
                <View style={styles.neutralTag}>
                  <Text style={styles.neutralTagText}>
                    {item.status === 'disposed' ? 'Disposed' : 'Archived'}
                  </Text>
                </View>
              )}
              <TouchableOpacity
                onPress={() => setCaseToDelete(item)}
                style={styles.deleteBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel={`Delete ${item.number}`}
              >
                <Trash2 size={15} color={colors.textTertiary} strokeWidth={1.85} />
              </TouchableOpacity>
            </View>
          </View>

          {/* Primary Matter Title */}
          <Text
            style={[
              styles.caseTitle,
              isInactive && styles.caseTitleMuted,
            ]}
            numberOfLines={2}
          >
            {item.title}
          </Text>

          {/* Court & Judge Details */}
          <View style={styles.detailsStack}>
            <View style={styles.detailLine}>
              <Building2 size={14} color={colors.textTertiary} strokeWidth={1.8} />
              <Text style={styles.detailText} numberOfLines={1}>
                {item.court}
              </Text>
            </View>

            <View style={styles.detailLine}>
              <User size={14} color={colors.textTertiary} strokeWidth={1.8} />
              <Text style={styles.detailText} numberOfLines={1}>
                {item.judge}
              </Text>
            </View>
          </View>

          {/* Hairline Footer */}
          <View style={styles.cardDivider} />

          <View style={styles.cardFooter}>
            <View style={styles.hearingWrap}>
              {hearingScheduled ? (
                <Calendar
                  size={14}
                  color={isUrgent ? colors.danger : colors.primaryDark}
                  strokeWidth={1.85}
                />
              ) : (
                <CalendarX
                  size={14}
                  color={colors.textTertiary}
                  strokeWidth={1.85}
                />
              )}
              <Text
                style={[
                  styles.hearingLabel,
                  !hearingScheduled && styles.hearingLabelMuted,
                ]}
                numberOfLines={1}
              >
                {hearingScheduled ? 'Hearing  ' : 'No hearing scheduled'}
                {hearingScheduled && (
                  <Text
                    style={[
                      styles.hearingDate,
                      isUrgent && styles.hearingDateUrgent,
                    ]}
                  >
                    {item.hearing}
                  </Text>
                )}
              </Text>
            </View>

            <ChevronRight
              size={16}
              color={colors.textTertiary}
              strokeWidth={1.9}
            />
          </View>
        </TouchableOpacity>
      );
    },
    [isCompact, router]
  );

  return (
    <ScreenContainer>
      <View style={[styles.shell, isTablet && styles.tabletShell]}>
        {/* Minimal Header */}
        <View style={styles.header}>
          <View style={styles.headerTextCol}>
            <Text style={styles.headerTitle}>Cases</Text>
            <Text style={styles.headerSubtitle} numberOfLines={1}>
              {headerSubtitle}
            </Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={() => router.push('/(app)/cases/new')}
            style={styles.addBtn}
            accessibilityRole="button"
            accessibilityLabel="Add new case"
          >
            <Plus size={21} color={colors.textInverse} strokeWidth={2.2} />
          </TouchableOpacity>
        </View>

        {/* Unified 3-Metric Summary Strip */}
        <View style={styles.statsBar}>
          <TouchableOpacity
            activeOpacity={0.7}
            style={styles.statCell}
            onPress={() => setActiveTab(0)}
            accessibilityRole="button"
            accessibilityLabel={`Active cases ${activeCasesCount}`}
          >
            <Text style={styles.statValue}>{activeCasesCount}</Text>
            <View style={styles.statLabelRow}>
              <View style={[styles.statDot, styles.statDotPrimary]} />
              <Text style={styles.statLabel} numberOfLines={1}>
                Active
              </Text>
            </View>
          </TouchableOpacity>

          <View style={styles.statDivider} />

          <TouchableOpacity
            activeOpacity={0.7}
            style={styles.statCell}
            onPress={() => router.push('/(app)/(tabs)/calendar')}
            accessibilityRole="button"
            accessibilityLabel={`Hearings scheduled ${pendingHearingsCount}`}
          >
            <Text style={styles.statValue}>{pendingHearingsCount}</Text>
            <View style={styles.statLabelRow}>
              <View style={[styles.statDot, styles.statDotMuted]} />
              <Text style={styles.statLabel} numberOfLines={1}>
                Hearings
              </Text>
            </View>
          </TouchableOpacity>

          <View style={styles.statDivider} />

          <TouchableOpacity
            activeOpacity={0.7}
            style={styles.statCell}
            onPress={() => setActiveTab(1)}
            accessibilityRole="button"
            accessibilityLabel={`Urgent cases ${urgentCount}`}
          >
            <Text
              style={[
                styles.statValue,
                urgentCount > 0 && styles.statValueDanger,
              ]}
            >
              {urgentCount}
            </Text>
            <View style={styles.statLabelRow}>
              <View
                style={[
                  styles.statDot,
                  urgentCount > 0
                    ? styles.statDotDanger
                    : styles.statDotNeutral,
                ]}
              />
              <Text style={styles.statLabel} numberOfLines={1}>
                Urgent
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Search Field */}
        <View
          style={[
            styles.searchBox,
            isSearchFocused && styles.searchBoxFocused,
          ]}
        >
          <Search
            size={17}
            color={isSearchFocused ? colors.primaryDark : colors.textTertiary}
            strokeWidth={1.9}
          />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setIsSearchFocused(false)}
            placeholder="Search case no., title, court, or judge"
            placeholderTextColor={colors.textTertiary}
            returnKeyType="search"
            autoCapitalize="none"
            autoCorrect={false}
            style={styles.searchInput}
          />
          {searchQuery.length > 0 && (
            <TouchableOpacity
              onPress={() => setSearchQuery('')}
              hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
              accessibilityRole="button"
              accessibilityLabel="Clear search"
            >
              <XCircle size={17} color={colors.textTertiary} strokeWidth={1.9} />
            </TouchableOpacity>
          )}
        </View>

        {/* Segmented Control */}
        <View style={styles.segmentTrack}>
          {SEGMENTS.map((seg, idx) => {
            const active = activeTab === idx;
            return (
              <TouchableOpacity
                key={seg.filter}
                activeOpacity={0.8}
                onPress={() => setActiveTab(idx)}
                style={[styles.segmentItem, active && styles.segmentItemActive]}
                accessibilityRole="tab"
                accessibilityState={{ selected: active }}
              >
                <Text
                  style={[
                    styles.segmentText,
                    active && styles.segmentTextActive,
                  ]}
                  numberOfLines={1}
                >
                  {seg.label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* Case List / States */}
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
            keyboardDismissMode="on-drag"
            removeClippedSubviews={Platform.OS === 'android'}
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

      {/* Delete Confirmation */}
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
  shell: {
    flex: 1,
    width: '100%',
  },
  tabletShell: {
    maxWidth: 820,
    alignSelf: 'center',
  },

  /* Header */
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingTop: spacing.sm,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  headerTextCol: {
    flex: 1,
    minWidth: 0,
  },
  headerTitle: {
    fontSize: 28,
    lineHeight: 33,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    letterSpacing: -0.6,
  },
  headerSubtitle: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginTop: 2,
    fontVariant: ['tabular-nums'],
  },
  addBtn: {
    width: 42,
    height: 42,
    borderRadius: 21,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...Platform.select({
      ios: {
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 4 },
        shadowOpacity: 0.22,
        shadowRadius: 8,
      },
      android: { elevation: 4 },
      default: {},
    }),
  },

  /* Unified Stats Strip */
  statsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.md - 2,
    marginBottom: spacing.md,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
      },
      android: { elevation: 1 },
      default: {},
    }),
  },
  statCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  statDivider: {
    width: 1,
    height: 28,
    backgroundColor: colors.border,
  },
  statValue: {
    fontSize: 20,
    lineHeight: 24,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.4,
  },
  statValueDanger: {
    color: colors.danger,
  },
  statLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 2,
  },
  statDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  statDotPrimary: {
    backgroundColor: colors.primaryDark,
  },
  statDotMuted: {
    backgroundColor: colors.textSecondary,
  },
  statDotDanger: {
    backgroundColor: colors.danger,
  },
  statDotNeutral: {
    backgroundColor: colors.textTertiary,
  },
  statLabel: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },

  /* Search */
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
    marginBottom: spacing.sm + 2,
  },
  searchBoxFocused: {
    backgroundColor: colors.surface,
    borderColor: colors.primaryDark,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 14,
    fontFamily: typography.fontRegular,
    color: colors.textPrimary,
    paddingVertical: 0,
    ...(Platform.OS === 'web'
      ? ({ outlineStyle: 'none' } as object)
      : null),
  },

  /* Segmented Control */
  segmentTrack: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 3,
    marginBottom: spacing.md,
  },
  segmentItem: {
    flex: 1,
    height: 34,
    borderRadius: radii.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  segmentItemActive: {
    backgroundColor: colors.surface,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 1 },
        shadowOpacity: 0.08,
        shadowRadius: 3,
      },
      android: { elevation: 1 },
      default: {},
    }),
  },
  segmentText: {
    fontSize: 12.5,
    lineHeight: 16,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  segmentTextActive: {
    color: colors.primaryDark,
    fontFamily: typography.fontSemiBold,
  },

  /* List */
  listContent: {
    paddingTop: 2,
  },

  /* Case Card */
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg + 2,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.base,
    marginBottom: spacing.sm + 4,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.045,
        shadowRadius: 10,
      },
      android: { elevation: 1.5 },
      default: {},
    }),
  },
  cardCompact: {
    padding: spacing.md,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.xs + 3,
  },
  cardMetaLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  caseNumber: {
    flexShrink: 1,
    fontSize: 12,
    lineHeight: 16,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
    letterSpacing: 0.35,
    fontVariant: ['tabular-nums'],
  },
  metaSep: {
    fontSize: 12,
    color: colors.textTertiary,
  },
  caseType: {
    flexShrink: 2,
    fontSize: 12,
    lineHeight: 16,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
  },
  cardTopRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    flexShrink: 0,
  },
  urgentTag: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: '#FEF2F2',
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  urgentTagDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.danger,
  },
  urgentTagText: {
    fontSize: 10.5,
    lineHeight: 14,
    fontFamily: typography.fontSemiBold,
    color: colors.danger,
    letterSpacing: 0.2,
  },
  neutralTag: {
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  neutralTagText: {
    fontSize: 10.5,
    lineHeight: 14,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  deleteBtn: {
    padding: 2,
  },
  caseTitle: {
    fontSize: 16,
    lineHeight: 22,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    letterSpacing: -0.25,
    marginBottom: spacing.sm,
  },
  caseTitleMuted: {
    color: colors.textSecondary,
  },
  detailsStack: {
    gap: 5,
  },
  detailLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  detailText: {
    flex: 1,
    minWidth: 0,
    fontSize: 13,
    lineHeight: 18,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
  },
  cardDivider: {
    height: 1,
    backgroundColor: colors.border,
    opacity: 0.6,
    marginVertical: spacing.sm + 4,
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  hearingWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hearingLabel: {
    flex: 1,
    minWidth: 0,
    fontSize: 12.5,
    lineHeight: 17,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
  },
  hearingLabelMuted: {
    color: colors.textTertiary,
  },
  hearingDate: {
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
    fontVariant: ['tabular-nums'],
  },
  hearingDateUrgent: {
    color: colors.danger,
  },
});
