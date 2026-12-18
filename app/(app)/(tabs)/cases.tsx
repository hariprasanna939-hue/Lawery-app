import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  StyleSheet,
  TouchableOpacity,
  SectionList,
  RefreshControl,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CalendarX,
  Calendar,
  Trash2,
  Building2,
  ChevronRight,
  Plus,
  Search,
  XCircle,
  ArrowUpDown,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { casesService } from '@/services/cases.service';
import { CaseRecord } from '@/types';
import { colors, spacing, typography, radii } from '@/theme';

const FILTER_TABS = [
  { label: 'All Cases', filter: 'all' },
  { label: 'High Priority', filter: 'high_priority' },
  { label: 'Archived', filter: 'archived' },
] as const;

const MONTHS_SHORT = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const;

const MONTH_INDEX: Record<string, number> = {
  jan: 0,
  feb: 1,
  mar: 2,
  apr: 3,
  may: 4,
  jun: 5,
  jul: 6,
  aug: 7,
  sep: 8,
  oct: 9,
  nov: 10,
  dec: 11,
};

type HearingStub =
  | { kind: 'none'; sortKey: number }
  | {
      kind: 'date' | 'today' | 'tomorrow';
      month: string;
      day: string;
      tag: string;
      sortKey: number;
    }
  | { kind: 'custom'; text: string; sortKey: number };

type CaseSection = {
  key: string;
  title: string;
  tone: 'urgent' | 'default' | 'muted';
  data: CaseRecord[];
};

type SortMode = 'hearing' | 'title';

function buildValidDate(year: number, monthIdx: number, day: number): Date | null {
  if (monthIdx < 0 || monthIdx > 11 || day < 1 || day > 31) return null;
  const dt = new Date(year, monthIdx, day);
  if (dt.getMonth() !== monthIdx || dt.getDate() !== day) return null;
  return dt;
}

function parseHearingStub(hearing?: string): HearingStub {
  const raw = hearing?.trim() ?? '';
  if (!raw || raw.toLowerCase() === 'none' || raw === '-') {
    return { kind: 'none', sortKey: Number.MAX_SAFE_INTEGER };
  }

  const now = new Date();
  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const lower = raw.toLowerCase();

  if (lower.startsWith('today')) {
    const dt = new Date(todayStart);
    return {
      kind: 'today',
      month: MONTHS_SHORT[dt.getMonth()],
      day: String(dt.getDate()).padStart(2, '0'),
      tag: 'TODAY',
      sortKey: todayStart,
    };
  }

  if (lower.startsWith('tomorrow')) {
    const dt = new Date(todayStart);
    dt.setDate(dt.getDate() + 1);
    return {
      kind: 'tomorrow',
      month: MONTHS_SHORT[dt.getMonth()],
      day: String(dt.getDate()).padStart(2, '0'),
      tag: 'TMRW',
      sortKey: dt.getTime(),
    };
  }

  const toDateStub = (dt: Date): HearingStub => {
    const dayStart = new Date(
      dt.getFullYear(),
      dt.getMonth(),
      dt.getDate()
    ).getTime();
    const diffDays = Math.round((dayStart - todayStart) / 86400000);
    const kind =
      diffDays === 0 ? 'today' : diffDays === 1 ? 'tomorrow' : 'date';
    const tag =
      kind === 'today'
        ? 'TODAY'
        : kind === 'tomorrow'
        ? 'TMRW'
        : String(dt.getFullYear());

    return {
      kind,
      month: MONTHS_SHORT[dt.getMonth()],
      day: String(dt.getDate()).padStart(2, '0'),
      tag,
      sortKey: dayStart,
    };
  };

  // ISO: YYYY-MM-DD
  const iso = raw.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s].*)?$/);
  if (iso) {
    const dt = buildValidDate(Number(iso[1]), Number(iso[2]) - 1, Number(iso[3]));
    if (dt) return toDateStub(dt);
  }

  // DD MMM YYYY or DD MMM
  const dmyText = raw.match(
    /^(\d{1,2})(?:st|nd|rd|th)?[\s,.-]+([a-z]{3,9})[\s,.-]*(\d{4})?(?:\s.*)?$/i
  );
  if (dmyText) {
    const monthIdx = MONTH_INDEX[dmyText[2].slice(0, 3).toLowerCase()];
    if (monthIdx !== undefined) {
      const year = dmyText[3] ? Number(dmyText[3]) : now.getFullYear();
      const dt = buildValidDate(year, monthIdx, Number(dmyText[1]));
      if (dt) return toDateStub(dt);
    }
  }

  // MMM DD, YYYY or MMM DD
  const mdyText = raw.match(
    /^([a-z]{3,9})[\s,.-]+(\d{1,2})(?:st|nd|rd|th)?(?:[\s,.-]+(\d{4}))?(?:\s.*)?$/i
  );
  if (mdyText) {
    const monthIdx = MONTH_INDEX[mdyText[1].slice(0, 3).toLowerCase()];
    if (monthIdx !== undefined) {
      const year = mdyText[3] ? Number(mdyText[3]) : now.getFullYear();
      const dt = buildValidDate(year, monthIdx, Number(mdyText[2]));
      if (dt) return toDateStub(dt);
    }
  }

  // DD/MM/YYYY or DD-MM-YYYY (defaults to day-first; flips if second part > 12)
  const numeric = raw.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})(?:\s.*)?$/);
  if (numeric) {
    const a = Number(numeric[1]);
    const b = Number(numeric[2]);
    const yRaw = Number(numeric[3]);
    const year = yRaw < 100 ? 2000 + yRaw : yRaw;
    const isMonthFirst = b > 12 && a <= 12;
    const day = isMonthFirst ? b : a;
    const monthIdx = (isMonthFirst ? a : b) - 1;
    const dt = buildValidDate(year, monthIdx, day);
    if (dt) return toDateStub(dt);
  }

  return { kind: 'custom', text: raw, sortKey: Number.MAX_SAFE_INTEGER - 1 };
}

function hasScheduledHearing(hearing?: string): boolean {
  const raw = hearing?.trim() ?? '';
  return Boolean(raw && raw.toLowerCase() !== 'none' && raw !== '-');
}

function isInactiveCase(record: CaseRecord): boolean {
  return record.status === 'archived' || record.status === 'disposed';
}

export default function CasesScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const queryClient = useQueryClient();

  const [activeTab, setActiveTab] = useState(0);
  const [sortMode, setSortMode] = useState<SortMode>('hearing');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [caseToDelete, setCaseToDelete] = useState<CaseRecord | null>(null);

  const isCompact = width < 360;
  const isTablet = width >= 680;
  const filterParam = FILTER_TABS[activeTab].filter;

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

  const { activeCasesCount, pendingHearingsCount, urgentCount } = useMemo(() => {
    let active = 0;
    let pending = 0;
    let urgent = 0;

    for (const c of cases) {
      const inactive = isInactiveCase(c);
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

  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    const list = q
      ? cases.filter(
          (c) =>
            c.title.toLowerCase().includes(q) ||
            c.number.toLowerCase().includes(q) ||
            c.court.toLowerCase().includes(q) ||
            c.judge.toLowerCase().includes(q)
        )
      : [...cases];

    list.sort((a, b) => {
      if (sortMode === 'title') {
        return a.title.localeCompare(b.title);
      }
      const keyA = parseHearingStub(a.hearing).sortKey;
      const keyB = parseHearingStub(b.hearing).sortKey;
      if (keyA !== keyB) return keyA - keyB;
      return a.title.localeCompare(b.title);
    });

    return list;
  }, [cases, searchQuery, sortMode]);

  const sections = useMemo<CaseSection[]>(() => {
    if (filteredAndSorted.length === 0) return [];

    if (activeTab === 2) {
      return [
        {
          key: 'archived',
          title: 'Archived Docket',
          tone: 'muted',
          data: filteredAndSorted,
        },
      ];
    }

    if (activeTab === 1) {
      return [
        {
          key: 'priority',
          title: 'High Priority',
          tone: 'urgent',
          data: filteredAndSorted,
        },
      ];
    }

    const urgentItems: CaseRecord[] = [];
    const regularItems: CaseRecord[] = [];
    const archivedItems: CaseRecord[] = [];

    for (const c of filteredAndSorted) {
      if (isInactiveCase(c)) {
        archivedItems.push(c);
      } else if (c.urgent) {
        urgentItems.push(c);
      } else {
        regularItems.push(c);
      }
    }

    const built: CaseSection[] = [];
    if (urgentItems.length > 0) {
      built.push({
        key: 'urgent',
        title: 'Urgent Attention',
        tone: 'urgent',
        data: urgentItems,
      });
    }
    if (regularItems.length > 0) {
      built.push({
        key: 'active',
        title: 'Active Docket',
        tone: 'default',
        data: regularItems,
      });
    }
    if (archivedItems.length > 0) {
      built.push({
        key: 'closed',
        title: 'Disposed & Archived',
        tone: 'muted',
        data: archivedItems,
      });
    }

    return built;
  }, [activeTab, filteredAndSorted]);

  const floatingBottomClearance = Math.max(insets.bottom, 12) + 108;

  const renderSectionHeader = useCallback(
    ({ section }: { section: CaseSection }) => (
      <View style={styles.sectionHeaderRow}>
        <View style={styles.sectionHeaderLeft}>
          <View
            style={[
              styles.sectionDot,
              section.tone === 'urgent'
                ? styles.sectionDotUrgent
                : section.tone === 'muted'
                ? styles.sectionDotMuted
                : styles.sectionDotDefault,
            ]}
          />
          <Text
            style={[
              styles.sectionTitle,
              section.tone === 'urgent' && styles.sectionTitleUrgent,
            ]}
          >
            {section.title}
          </Text>
        </View>

        <View style={styles.sectionCountBadge}>
          <Text style={styles.sectionCountText}>{section.data.length}</Text>
        </View>
      </View>
    ),
    []
  );

  const renderCaseItem = useCallback(
    ({ item }: { item: CaseRecord }) => {
      const inactive = isInactiveCase(item);
      const urgent = Boolean(item.urgent && !inactive);
      const stub = parseHearingStub(item.hearing);
      const isSoon = stub.kind === 'today' || stub.kind === 'tomorrow';
      const highlightStub = urgent || isSoon;
      const judgeInitial =
        item.judgeInit || item.judge?.trim().charAt(0).toUpperCase() || 'J';

      return (
        <TouchableOpacity
          activeOpacity={0.78}
          style={[
            styles.ticketCard,
            urgent && styles.ticketCardUrgent,
            inactive && styles.ticketCardInactive,
          ]}
          onPress={() =>
            router.push({
              pathname: '/(app)/cases/[caseId]',
              params: { caseId: item.id },
            })
          }
          accessibilityRole="button"
          accessibilityLabel={`Open case ${item.number}, ${item.title}`}
        >
          {/* Left Calendar-Stub Column */}
          <View
            style={[
              styles.stubCol,
              isCompact && styles.stubColCompact,
              highlightStub
                ? styles.stubColUrgent
                : inactive
                ? styles.stubColMuted
                : styles.stubColDefault,
            ]}
          >
            {stub.kind === 'none' ? (
              <>
                <CalendarX size={17} color={colors.textTertiary} strokeWidth={1.8} />
                <Text style={styles.stubEmptyText}>NO DATE</Text>
              </>
            ) : stub.kind === 'custom' ? (
              <>
                <Calendar
                  size={15}
                  color={highlightStub ? colors.danger : colors.primaryDark}
                  strokeWidth={1.85}
                />
                <Text
                  style={[
                    styles.stubCustomText,
                    highlightStub && styles.stubTextUrgent,
                  ]}
                  numberOfLines={2}
                >
                  {stub.text}
                </Text>
              </>
            ) : (
              <>
                <Text
                  style={[
                    styles.stubMonth,
                    highlightStub
                      ? styles.stubTextUrgent
                      : inactive
                      ? styles.stubTextMuted
                      : styles.stubTextPrimary,
                  ]}
                >
                  {stub.month}
                </Text>
                <Text
                  style={[
                    styles.stubDay,
                    isCompact && styles.stubDayCompact,
                    highlightStub
                      ? styles.stubTextUrgent
                      : inactive
                      ? styles.stubTextMuted
                      : styles.stubTextDark,
                  ]}
                >
                  {stub.day}
                </Text>
                <View
                  style={[
                    styles.stubTagPill,
                    highlightStub
                      ? styles.stubTagPillUrgent
                      : inactive
                      ? styles.stubTagPillMuted
                      : styles.stubTagPillDefault,
                  ]}
                >
                  <Text
                    style={[
                      styles.stubTagText,
                      highlightStub
                        ? styles.stubTextUrgent
                        : inactive
                        ? styles.stubTextMuted
                        : styles.stubTextPrimary,
                    ]}
                    numberOfLines={1}
                  >
                    {stub.tag}
                  </Text>
                </View>
              </>
            )}
          </View>

          {/* Subtle Ticket Perforation Divider */}
          <View style={styles.stubDivider} />

          {/* Right Matter Details */}
          <View
            style={[
              styles.ticketBody,
              isCompact && styles.ticketBodyCompact,
            ]}
          >
            {/* Title + Delete */}
            <View style={styles.titleRow}>
              <Text
                style={[
                  styles.caseTitle,
                  inactive && styles.caseTitleMuted,
                ]}
                numberOfLines={2}
              >
                {item.title}
              </Text>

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

            {/* Docket Number & Matter Type */}
            <View style={styles.metaChipRow}>
              <View style={styles.caseNoChip}>
                <Text
                  style={styles.caseNoText}
                  numberOfLines={1}
                  ellipsizeMode="middle"
                >
                  {item.number}
                </Text>
              </View>

              {urgent && (
                <View style={styles.urgentChip}>
                  <View style={styles.urgentDot} />
                  <Text style={styles.urgentChipText}>Urgent</Text>
                </View>
              )}

              {inactive && (
                <View style={styles.statusMutedChip}>
                  <Text style={styles.statusMutedText}>
                    {item.status === 'disposed' ? 'Disposed' : 'Archived'}
                  </Text>
                </View>
              )}

              {Boolean(item.type) && !urgent && !inactive && (
                <Text style={styles.typeLabel} numberOfLines={1}>
                  {item.type}
                </Text>
              )}
            </View>

            {/* Court */}
            <View style={styles.infoRow}>
              <Building2 size={13} color={colors.textTertiary} strokeWidth={1.8} />
              <Text style={styles.infoText} numberOfLines={1}>
                {item.court}
              </Text>
            </View>

            {/* Judge + Open Chevron */}
            <View style={styles.footerRow}>
              <View style={styles.judgeWrap}>
                <View style={styles.judgeAvatar}>
                  <Text style={styles.judgeAvatarText}>{judgeInitial}</Text>
                </View>
                <Text style={styles.judgeText} numberOfLines={1}>
                  {item.judge}
                </Text>
              </View>

              <ChevronRight
                size={15}
                color={urgent ? colors.danger : colors.textTertiary}
                strokeWidth={1.9}
              />
            </View>
          </View>
        </TouchableOpacity>
      );
    },
    [isCompact, router]
  );

  return (
    <ScreenContainer>
      <View style={[styles.shell, isTablet && styles.tabletShell]}>
        {/* Editorial Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.headerKicker}>CHAMBER DOCKET</Text>
            <Text style={styles.headerTitle}>Cases</Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.8}
            onPress={() => router.push('/(app)/cases/new')}
            style={[styles.newCasePill, isCompact && styles.newCasePillCompact]}
            accessibilityRole="button"
            accessibilityLabel="Add new case"
          >
            <Plus size={18} color={colors.primaryDark} strokeWidth={2.2} />
            {!isCompact && <Text style={styles.newCasePillText}>New</Text>}
          </TouchableOpacity>
        </View>

        {/* Sleek Dark-Plum Command Summary Bar */}
        <View style={styles.commandBar}>
          <View style={styles.commandGlow} pointerEvents="none" />

          <TouchableOpacity
            activeOpacity={0.78}
            style={styles.commandCellPrimary}
            onPress={() => setActiveTab(0)}
            accessibilityRole="button"
            accessibilityLabel={`Active cases ${activeCasesCount}`}
          >
            <Text style={styles.commandPrimaryValue}>{activeCasesCount}</Text>
            <Text style={styles.commandPrimaryLabel} numberOfLines={1}>
              Active Matters
            </Text>
          </TouchableOpacity>

          <View style={styles.commandDivider} />

          <TouchableOpacity
            activeOpacity={0.78}
            style={styles.commandCell}
            onPress={() => router.push('/(app)/(tabs)/calendar')}
            accessibilityRole="button"
            accessibilityLabel={`Pending hearings ${pendingHearingsCount}`}
          >
            <Text style={styles.commandStatValue}>{pendingHearingsCount}</Text>
            <View style={styles.commandLabelRow}>
              <Calendar size={11} color={colors.lavenderSoft} strokeWidth={2} />
              <Text style={styles.commandStatLabel} numberOfLines={1}>
                Hearings
              </Text>
            </View>
          </TouchableOpacity>

          <View style={styles.commandDivider} />

          <TouchableOpacity
            activeOpacity={0.78}
            style={styles.commandCell}
            onPress={() => setActiveTab(1)}
            accessibilityRole="button"
            accessibilityLabel={`Urgent cases ${urgentCount}`}
          >
            <Text
              style={[
                styles.commandStatValue,
                urgentCount > 0 && styles.commandStatValueUrgent,
              ]}
            >
              {urgentCount}
            </Text>
            <View style={styles.commandLabelRow}>
              <View
                style={[
                  styles.commandDot,
                  urgentCount > 0
                    ? styles.commandDotUrgent
                    : styles.commandDotCalm,
                ]}
              />
              <Text style={styles.commandStatLabel} numberOfLines={1}>
                Urgent
              </Text>
            </View>
          </TouchableOpacity>
        </View>

        {/* Pill Search Bar */}
        <View
          style={[
            styles.searchPill,
            isSearchFocused && styles.searchPillFocused,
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
            placeholder="Search case number, title, court or judge..."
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

        {/* Filter Chips + Sort Switch */}
        <View style={styles.controlsRow}>
          <View style={styles.chipsWrap}>
            {FILTER_TABS.map((tab, idx) => {
              const selected = activeTab === idx;
              return (
                <TouchableOpacity
                  key={tab.filter}
                  activeOpacity={0.8}
                  onPress={() => setActiveTab(idx)}
                  style={[styles.chip, selected && styles.chipActive]}
                  accessibilityRole="tab"
                  accessibilityState={{ selected }}
                >
                  <Text
                    style={[
                      styles.chipText,
                      selected && styles.chipTextActive,
                    ]}
                    numberOfLines={1}
                  >
                    {tab.label}
                  </Text>
                  {selected && !isLoading && !isError && (
                    <View style={styles.chipCountBubble}>
                      <Text style={styles.chipCountText}>
                        {filteredAndSorted.length}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </View>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() =>
              setSortMode((prev) => (prev === 'hearing' ? 'title' : 'hearing'))
            }
            style={styles.sortBtn}
            hitSlop={{ top: 6, bottom: 6, left: 4, right: 4 }}
            accessibilityRole="button"
            accessibilityLabel={`Sort cases by ${
              sortMode === 'hearing' ? 'hearing date' : 'title'
            }`}
          >
            <ArrowUpDown size={14} color={colors.primaryDark} strokeWidth={2} />
            {!isCompact && (
              <Text style={styles.sortBtnText}>
                {sortMode === 'hearing' ? 'Date' : 'A–Z'}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Grouped Docket SectionList */}
        {isLoading ? (
          <LoadingState message="Loading practice case filings..." />
        ) : isError ? (
          <ErrorState
            title="Cases Failed to Load"
            message={error?.message || 'Failed to retrieve cases.'}
            onRetry={() => refetch()}
          />
        ) : (
          <SectionList<CaseRecord, CaseSection>
            sections={sections}
            keyExtractor={(item) => item.id}
            renderItem={renderCaseItem}
            renderSectionHeader={renderSectionHeader}
            stickySectionHeadersEnabled={false}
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

      {/* Delete Confirmation Dialog */}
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
    maxWidth: 840,
    alignSelf: 'center',
  },

  /* Editorial Header */
  header: {
    flexDirection: 'row',
    alignItems: 'flex-end',
    justifyContent: 'space-between',
    paddingTop: spacing.xs,
    paddingBottom: spacing.md,
    gap: spacing.md,
  },
  headerLeft: {
    flex: 1,
    minWidth: 0,
  },
  headerKicker: {
    fontSize: 10.5,
    lineHeight: 14,
    fontFamily: typography.fontBold,
    color: colors.textTertiary,
    letterSpacing: 1.2,
    marginBottom: 2,
  },
  headerTitle: {
    fontSize: 28,
    lineHeight: 33,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    letterSpacing: -0.6,
  },
  newCasePill: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    height: 38,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexShrink: 0,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.05,
        shadowRadius: 6,
      },
      android: { elevation: 1.5 },
      default: {},
    }),
  },
  newCasePillCompact: {
    width: 38,
    paddingHorizontal: 0,
  },
  newCasePillText: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
  },

  /* Dark-Plum Command Strip */
  commandBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primaryDark,
    borderRadius: radii.xl,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.md,
    overflow: 'hidden',
    position: 'relative',
    ...Platform.select({
      ios: {
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 8 },
        shadowOpacity: 0.22,
        shadowRadius: 16,
      },
      android: { elevation: 6 },
      default: {},
    }),
  },
  commandGlow: {
    position: 'absolute',
    top: -36,
    right: -28,
    width: 118,
    height: 118,
    borderRadius: 59,
    backgroundColor: 'rgba(226, 221, 231, 0.09)',
  },
  commandCellPrimary: {
    flex: 1.25,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  commandCell: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  commandDivider: {
    width: 1,
    height: 30,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  commandPrimaryValue: {
    fontSize: 24,
    lineHeight: 28,
    fontFamily: typography.fontBold,
    color: colors.textInverse,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.5,
  },
  commandPrimaryLabel: {
    fontSize: 10.5,
    lineHeight: 14,
    fontFamily: typography.fontMedium,
    color: colors.lavenderSoft,
    marginTop: 2,
  },
  commandStatValue: {
    fontSize: 20,
    lineHeight: 24,
    fontFamily: typography.fontBold,
    color: colors.textInverse,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.4,
  },
  commandStatValueUrgent: {
    color: '#FCA5A5',
  },
  commandLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 3,
  },
  commandStatLabel: {
    fontSize: 10.5,
    lineHeight: 14,
    fontFamily: typography.fontMedium,
    color: 'rgba(226, 221, 231, 0.85)',
  },
  commandDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
  },
  commandDotUrgent: {
    backgroundColor: '#FCA5A5',
  },
  commandDotCalm: {
    backgroundColor: '#34D399',
  },

  /* Pill Search */
  searchPill: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 44,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm,
    marginBottom: spacing.sm + 4,
  },
  searchPillFocused: {
    borderColor: colors.primaryDark,
  },
  searchInput: {
    flex: 1,
    minWidth: 0,
    fontSize: 13.5,
    fontFamily: typography.fontRegular,
    color: colors.textPrimary,
    paddingVertical: 0,
    ...(Platform.OS === 'web'
      ? ({ outlineStyle: 'none' } as object)
      : null),
  },

  /* Filter Chips + Sort */
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.xs + 2,
  },
  chipsWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    flexWrap: 'wrap',
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  chipActive: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
  },
  chipText: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  chipTextActive: {
    color: colors.textInverse,
    fontFamily: typography.fontSemiBold,
  },
  chipCountBubble: {
    minWidth: 18,
    height: 18,
    borderRadius: 9,
    paddingHorizontal: 5,
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipCountText: {
    fontSize: 10,
    lineHeight: 12,
    fontFamily: typography.fontBold,
    color: colors.textInverse,
    fontVariant: ['tabular-nums'],
  },
  sortBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    height: 32,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    flexShrink: 0,
  },
  sortBtnText: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
  },

  /* Section List */
  listContent: {
    paddingTop: spacing.xs,
  },
  sectionHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    paddingHorizontal: 2,
  },
  sectionHeaderLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  sectionDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  sectionDotUrgent: {
    backgroundColor: colors.danger,
  },
  sectionDotDefault: {
    backgroundColor: colors.primaryDark,
  },
  sectionDotMuted: {
    backgroundColor: colors.textTertiary,
  },
  sectionTitle: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: typography.fontBold,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.9,
  },
  sectionTitleUrgent: {
    color: colors.danger,
  },
  sectionCountBadge: {
    minWidth: 22,
    height: 20,
    borderRadius: 10,
    paddingHorizontal: 6,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionCountText: {
    fontSize: 10.5,
    lineHeight: 13,
    fontFamily: typography.fontBold,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },

  /* Ticket-Style Docket Card */
  ticketCard: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: colors.surface,
    borderRadius: radii.lg + 2,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm + 3,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.045,
        shadowRadius: 10,
      },
      android: { elevation: 1.5 },
      default: {},
    }),
  },
  ticketCardUrgent: {
    borderColor: 'rgba(220, 38, 38, 0.24)',
  },
  ticketCardInactive: {
    opacity: 0.86,
  },

  /* Left Calendar Stub */
  stubCol: {
    width: 72,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: 6,
    flexShrink: 0,
  },
  stubColCompact: {
    width: 62,
    paddingHorizontal: 4,
  },
  stubColDefault: {
    backgroundColor: 'rgba(67, 41, 102, 0.045)',
  },
  stubColUrgent: {
    backgroundColor: '#FEF2F2',
  },
  stubColMuted: {
    backgroundColor: colors.surfaceSecondary,
  },
  stubMonth: {
    fontSize: 10,
    lineHeight: 13,
    fontFamily: typography.fontBold,
    letterSpacing: 0.8,
  },
  stubDay: {
    fontSize: 22,
    lineHeight: 26,
    fontFamily: typography.fontBold,
    letterSpacing: -0.6,
    fontVariant: ['tabular-nums'],
    marginVertical: 1,
  },
  stubDayCompact: {
    fontSize: 19,
    lineHeight: 23,
  },
  stubTagPill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: radii.full,
    marginTop: 2,
  },
  stubTagPillDefault: {
    backgroundColor: colors.lavenderSoft,
  },
  stubTagPillUrgent: {
    backgroundColor: 'rgba(220, 38, 38, 0.12)',
  },
  stubTagPillMuted: {
    backgroundColor: colors.border,
  },
  stubTagText: {
    fontSize: 8.5,
    lineHeight: 11,
    fontFamily: typography.fontBold,
    letterSpacing: 0.4,
    fontVariant: ['tabular-nums'],
  },
  stubTextPrimary: {
    color: colors.primaryDark,
  },
  stubTextDark: {
    color: colors.textPrimary,
  },
  stubTextUrgent: {
    color: colors.danger,
  },
  stubTextMuted: {
    color: colors.textSecondary,
  },
  stubEmptyText: {
    fontSize: 8.5,
    lineHeight: 11,
    fontFamily: typography.fontBold,
    color: colors.textTertiary,
    letterSpacing: 0.5,
    marginTop: 4,
    textAlign: 'center',
  },
  stubCustomText: {
    fontSize: 9.5,
    lineHeight: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
    marginTop: 4,
    textAlign: 'center',
  },
  stubDivider: {
    width: 1,
    backgroundColor: colors.border,
  },

  /* Right Ticket Body */
  ticketBody: {
    flex: 1,
    minWidth: 0,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    justifyContent: 'space-between',
  },
  ticketBodyCompact: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: spacing.sm + 2,
  },
  titleRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: 6,
  },
  caseTitle: {
    flex: 1,
    minWidth: 0,
    fontSize: 14.5,
    lineHeight: 20,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  caseTitleMuted: {
    color: colors.textSecondary,
  },
  deleteBtn: {
    paddingTop: 2,
    paddingLeft: 2,
    flexShrink: 0,
  },
  metaChipRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 8,
    flexWrap: 'nowrap',
  },
  caseNoChip: {
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radii.sm,
    flexShrink: 1,
    minWidth: 0,
  },
  caseNoText: {
    fontSize: 11,
    lineHeight: 15,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
    fontVariant: ['tabular-nums'],
    letterSpacing: 0.2,
  },
  urgentChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#FEF2F2',
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: radii.full,
    flexShrink: 0,
  },
  urgentDot: {
    width: 5,
    height: 5,
    borderRadius: 2.5,
    backgroundColor: colors.danger,
  },
  urgentChipText: {
    fontSize: 10,
    lineHeight: 13,
    fontFamily: typography.fontBold,
    color: colors.danger,
    letterSpacing: 0.2,
  },
  statusMutedChip: {
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: radii.full,
    flexShrink: 0,
  },
  statusMutedText: {
    fontSize: 10,
    lineHeight: 13,
    fontFamily: typography.fontSemiBold,
    color: colors.textSecondary,
  },
  typeLabel: {
    flexShrink: 2,
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 6,
  },
  infoText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    lineHeight: 16,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
  },
  footerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  judgeWrap: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  judgeAvatar: {
    width: 19,
    height: 19,
    borderRadius: 9.5,
    backgroundColor: colors.lavenderSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  judgeAvatarText: {
    fontSize: 8.5,
    lineHeight: 10,
    fontFamily: typography.fontBold,
    color: colors.primaryDark,
  },
  judgeText: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    lineHeight: 16,
    fontFamily: typography.fontMedium,
    color: colors.textPrimary,
  },
});
