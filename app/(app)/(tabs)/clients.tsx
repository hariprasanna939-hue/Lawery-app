import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  SectionList,
  RefreshControl,
  Linking,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  ArrowUpDown,
  ChevronRight,
  Mail,
  Phone,
  Plus,
  Search,
  Trash2,
  XCircle,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { clientsService } from '@/services/clients.service';
import { casesService } from '@/services/cases.service';
import { ClientRecord } from '@/types';
import { colors, spacing, typography, radii } from '@/theme';

const FILTER_OPTIONS = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'lead', label: 'Leads' },
  { id: 'corporate', label: 'Corporate' },
] as const;

type SortMode = 'name' | 'cases';

type ClientSection = {
  key: string;
  title: string;
  tone: 'default' | 'accent' | 'muted';
  data: ClientRecord[];
};

type AvatarTone = {
  bg: string;
  text: string;
  border: string;
};

// Restrained executive palette for client monograms
const AVATAR_TONES: readonly AvatarTone[] = [
  { bg: '#F2EEF7', text: '#3F2859', border: '#E1D7EC' }, // Plum
  { bg: '#EDF2F9', text: '#1E3A68', border: '#D4E0F0' }, // Slate Blue
  { bg: '#ECF6F4', text: '#115E59', border: '#CBE7E2' }, // Deep Teal
  { bg: '#F8F2EC', text: '#7C4A1D', border: '#EBDAC8' }, // Bronze
  { bg: '#EFF1FA', text: '#313B7B', border: '#D8DCF2' }, // Indigo
  { bg: '#F7EEF0', text: '#6D2838', border: '#E8D3D8' }, // Burgundy
];

function getAvatarTone(seed: string): AvatarTone {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function getInitials(name?: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'CL';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function getStatusMeta(status?: string) {
  if (status === 'Active') {
    return {
      label: 'Active',
      dotColor: colors.success || '#10B981',
      pillBg: '#ECFDF5',
      pillBorder: '#A7F3D0',
      pillText: '#047857',
    };
  }
  if (status === 'Lead') {
    return {
      label: 'Lead',
      dotColor: colors.warning || '#F59E0B',
      pillBg: '#FFFBEB',
      pillBorder: '#FDE68A',
      pillText: '#B45309',
    };
  }
  return {
    label: status || 'Inactive',
    dotColor: colors.textTertiary || '#9CA3AF',
    pillBg: colors.surfaceSecondary,
    pillBorder: colors.border,
    pillText: colors.textSecondary,
  };
}

function hasCorporateTag(client: ClientRecord): boolean {
  return (client.tags || []).some(
    (tag) => String(tag).trim().toUpperCase() === 'CORPORATE'
  );
}

export default function ClientsScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const queryClient = useQueryClient();

  const [activeFilter, setActiveFilter] = useState(0);
  const [sortMode, setSortMode] = useState<SortMode>('name');
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [clientToDelete, setClientToDelete] = useState<ClientRecord | null>(
    null
  );

  const isCompact = width < 360;
  const isTablet = width >= 680;

  const {
    data: clients = [],
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['clients'],
    queryFn: () => clientsService.getClients(),
  });

  const { data: cases = [] } = useQuery({
    queryKey: ['cases'],
    queryFn: () => casesService.getCases(),
  });

  const caseCountByClient = useMemo(() => {
    const map: Record<string, number> = {};
    for (const c of cases) {
      if (c.clientId) {
        map[c.clientId] = (map[c.clientId] || 0) + 1;
      }
    }
    return map;
  }, [cases]);

  const deleteMutation = useMutation({
    mutationFn: (id: string) => clientsService.deleteClient(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      setClientToDelete(null);
    },
  });

  const handleDeleteConfirm = useCallback(() => {
    if (clientToDelete) {
      deleteMutation.mutate(clientToDelete.id);
    }
  }, [clientToDelete, deleteMutation]);

  const handleCall = useCallback((phone?: string) => {
    const cleaned = phone?.trim();
    if (!cleaned) return;
    Linking.openURL(`tel:${cleaned}`).catch(() => {});
  }, []);

  const handleEmail = useCallback((email?: string) => {
    const cleaned = email?.trim();
    if (!cleaned) return;
    Linking.openURL(`mailto:${cleaned}`).catch(() => {});
  }, []);

  const { totalCount, activeCount, leadCount } = useMemo(() => {
    let active = 0;
    let leads = 0;
    for (const c of clients) {
      if (c.status === 'Active') active += 1;
      else if (c.status === 'Lead') leads += 1;
    }
    return {
      totalCount: clients.length,
      activeCount: active,
      leadCount: leads,
    };
  }, [clients]);

  const filteredClients = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();

    return clients.filter((c) => {
      if (activeFilter === 1 && c.status !== 'Active') return false;
      if (activeFilter === 2 && c.status !== 'Lead') return false;
      if (activeFilter === 3 && !hasCorporateTag(c)) return false;

      if (!q) return true;

      const tagsMatch = (c.tags || []).some((t) =>
        String(t).toLowerCase().includes(q)
      );
      return (
        (c.name || '').toLowerCase().includes(q) ||
        (c.email || '').toLowerCase().includes(q) ||
        (c.phone || '').toLowerCase().includes(q) ||
        (c.id || '').toLowerCase().includes(q) ||
        tagsMatch
      );
    });
  }, [activeFilter, clients, searchQuery]);

  const sections = useMemo<ClientSection[]>(() => {
    if (filteredClients.length === 0) return [];

    if (sortMode === 'cases') {
      const sorted = [...filteredClients].sort((a, b) => {
        const diff =
          (caseCountByClient[b.id] ?? 0) - (caseCountByClient[a.id] ?? 0);
        if (diff !== 0) return diff;
        return (a.name || '').localeCompare(b.name || '');
      });

      const withCases: ClientRecord[] = [];
      const withoutCases: ClientRecord[] = [];

      for (const c of sorted) {
        if ((caseCountByClient[c.id] ?? 0) > 0) withCases.push(c);
        else withoutCases.push(c);
      }

      const built: ClientSection[] = [];
      if (withCases.length > 0) {
        built.push({
          key: 'linked',
          title: 'With Linked Matters',
          tone: 'accent',
          data: withCases,
        });
      }
      if (withoutCases.length > 0) {
        built.push({
          key: 'unlinked',
          title: 'No Matters Yet',
          tone: 'muted',
          data: withoutCases,
        });
      }
      return built;
    }

    const sorted = [...filteredClients].sort((a, b) =>
      (a.name || '').localeCompare(b.name || '')
    );

    const groups = new Map<string, ClientRecord[]>();
    for (const c of sorted) {
      const firstChar = (c.name || '').trim().charAt(0).toUpperCase();
      const bucket = /[A-Z]/.test(firstChar) ? firstChar : '#';
      const existing = groups.get(bucket);
      if (existing) existing.push(c);
      else groups.set(bucket, [c]);
    }

    return Array.from(groups.keys())
      .sort((a, b) => {
        if (a === '#') return 1;
        if (b === '#') return -1;
        return a.localeCompare(b);
      })
      .map((letter) => ({
        key: `alpha-${letter}`,
        title: letter,
        tone: 'default' as const,
        data: groups.get(letter) || [],
      }));
  }, [caseCountByClient, filteredClients, sortMode]);

  const floatingBottomClearance = Math.max(insets.bottom, 12) + 108;
  const hasActiveFilters = activeFilter !== 0 || searchQuery.trim().length > 0;

  const renderSectionHeader = useCallback(
    ({ section }: { section: ClientSection }) => {
      const isLetter = section.title.length === 1;
      return (
        <View style={styles.sectionHeader}>
          <View style={styles.sectionHeaderLeft}>
            {isLetter ? (
              <View style={styles.letterPill}>
                <Text style={styles.letterPillText}>{section.title}</Text>
              </View>
            ) : (
              <>
                <View
                  style={[
                    styles.sectionDot,
                    section.tone === 'accent'
                      ? styles.sectionDotAccent
                      : styles.sectionDotMuted,
                  ]}
                />
                <Text style={styles.sectionLabel}>{section.title}</Text>
              </>
            )}
            <View style={styles.sectionLine} />
          </View>

          <Text style={styles.sectionCount}>
            {section.data.length}
          </Text>
        </View>
      );
    },
    []
  );

  const renderClientItem = useCallback(
    ({ item }: { item: ClientRecord }) => {
      const initials = getInitials(item.name);
      const avatarTone = getAvatarTone(item.name || item.id);
      const statusMeta = getStatusMeta(item.status);
      const associatedCount = caseCountByClient[item.id] ?? 0;
      const contactLine = item.phone || item.email || `ID · ${item.id}`;
      const secondaryEmail =
        item.phone && item.email ? item.email : undefined;
      const hasPhone = Boolean(item.phone?.trim());
      const hasEmail = Boolean(item.email?.trim());
      const tags = item.tags || [];

      return (
        <TouchableOpacity
          activeOpacity={0.78}
          style={[styles.card, isCompact && styles.cardCompact]}
          onPress={() =>
            router.push(`/clients/${encodeURIComponent(item.id)}`)
          }
          accessibilityRole="button"
          accessibilityLabel={`Open client ${item.name}`}
        >
          {/* Identity Row */}
          <View style={styles.cardTopRow}>
            <View style={styles.avatarWrap}>
              <View
                style={[
                  styles.avatarBox,
                  isCompact && styles.avatarBoxCompact,
                  {
                    backgroundColor: avatarTone.bg,
                    borderColor: avatarTone.border,
                  },
                ]}
              >
                <Text style={[styles.avatarText, { color: avatarTone.text }]}>
                  {initials}
                </Text>
              </View>
              <View
                style={[
                  styles.statusCornerDot,
                  { backgroundColor: statusMeta.dotColor },
                ]}
              />
            </View>

            <View style={styles.identityCol}>
              <View style={styles.nameLine}>
                <Text style={styles.clientName} numberOfLines={1}>
                  {item.name || 'Unnamed Client'}
                </Text>
              </View>

              <Text style={styles.contactPrimary} numberOfLines={1}>
                {contactLine}
              </Text>

              {Boolean(secondaryEmail) && (
                <Text style={styles.contactSecondary} numberOfLines={1}>
                  {secondaryEmail}
                </Text>
              )}
            </View>

            <View style={styles.topRightCol}>
              <View
                style={[
                  styles.statusPill,
                  {
                    backgroundColor: statusMeta.pillBg,
                    borderColor: statusMeta.pillBorder,
                  },
                ]}
              >
                <Text
                  style={[styles.statusPillText, { color: statusMeta.pillText }]}
                  numberOfLines={1}
                >
                  {statusMeta.label}
                </Text>
              </View>

              <TouchableOpacity
                onPress={() => setClientToDelete(item)}
                style={styles.deleteBtn}
                hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
                accessibilityRole="button"
                accessibilityLabel={`Delete ${item.name}`}
              >
                <Trash2
                  size={15}
                  color={colors.textTertiary}
                />
              </TouchableOpacity>
            </View>
          </View>

          {/* Optional Compact Tags */}
          {tags.length > 0 && (
            <View style={styles.tagsRow}>
              {tags.slice(0, 3).map((tag) => (
                <View key={tag} style={styles.tagPill}>
                  <Text style={styles.tagPillText} numberOfLines={1}>
                    {tag}
                  </Text>
                </View>
              ))}
              {tags.length > 3 && (
                <View style={styles.tagMorePill}>
                  <Text style={styles.tagMoreText}>+{tags.length - 3}</Text>
                </View>
              )}
            </View>
          )}

          {/* 3-Column Hairline Metrics Ledger */}
          <View style={styles.ledgerBar}>
            <View style={styles.ledgerCell}>
              <Text style={styles.ledgerLabel}>MATTERS</Text>
              <Text
                style={[
                  styles.ledgerValue,
                  associatedCount > 0 && styles.ledgerValuePrimary,
                ]}
                numberOfLines={1}
              >
                {associatedCount} {associatedCount === 1 ? 'case' : 'cases'}
              </Text>
            </View>

            <View style={styles.ledgerDivider} />

            <View style={styles.ledgerCell}>
              <Text style={styles.ledgerLabel}>REVENUE</Text>
              <Text style={styles.ledgerValue} numberOfLines={1}>
                {item.revenue || '—'}
              </Text>
            </View>

            <View style={styles.ledgerDivider} />

            <View style={styles.ledgerCell}>
              <Text style={styles.ledgerLabel}>LAST ACTIVE</Text>
              <Text style={styles.ledgerValueMuted} numberOfLines={1}>
                {item.lastDate || '—'}
              </Text>
            </View>
          </View>

          {/* Bottom Contact Action Rail */}
          <View style={styles.actionRail}>
            <View style={styles.actionButtonsGroup}>
              <TouchableOpacity
                activeOpacity={0.75}
                disabled={!hasPhone}
                onPress={() => handleCall(item.phone)}
                style={[
                  styles.quickBtn,
                  !hasPhone && styles.quickBtnDisabled,
                ]}
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                accessibilityRole="button"
                accessibilityLabel={`Call ${item.name}`}
              >
                <Phone
                  size={14}
                  color={hasPhone ? colors.primaryDark : colors.textTertiary}
                />
                <Text
                  style={[
                    styles.quickBtnText,
                    !hasPhone && styles.quickBtnTextDisabled,
                  ]}
                >
                  Call
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                activeOpacity={0.75}
                disabled={!hasEmail}
                onPress={() => handleEmail(item.email)}
                style={[
                  styles.quickBtn,
                  !hasEmail && styles.quickBtnDisabled,
                ]}
                hitSlop={{ top: 4, bottom: 4, left: 2, right: 2 }}
                accessibilityRole="button"
                accessibilityLabel={`Email ${item.name}`}
              >
                <Mail
                  size={14}
                  color={hasEmail ? colors.primaryDark : colors.textTertiary}
                />
                <Text
                  style={[
                    styles.quickBtnText,
                    !hasEmail && styles.quickBtnTextDisabled,
                  ]}
                >
                  Email
                </Text>
              </TouchableOpacity>
            </View>

            <View style={styles.openHint}>
              {!isCompact && (
                <Text style={styles.openHintText}>Profile</Text>
              )}
              <ChevronRight
                size={15}
                color={colors.primaryDark}
              />
            </View>
          </View>
        </TouchableOpacity>
      );
    },
    [caseCountByClient, handleCall, handleEmail, isCompact, router]
  );

  if (isLoading) {
    return (
      <ScreenContainer withTopInset={true}>
        <LoadingState message="Loading client directory..." />
      </ScreenContainer>
    );
  }

  if (isError) {
    return (
      <ScreenContainer withTopInset={true}>
        <ErrorState
          title="Directory Unavailable"
          message={error?.message || 'Failed to retrieve practice clients.'}
          onRetry={() => {
            void refetch();
          }}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer withTopInset={true}>
      <View style={[styles.shell, isTablet && styles.tabletShell]}>
        {/* Editorial Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.headerKicker}>CLIENT PORTFOLIO</Text>
            <Text style={styles.headerTitle}>Directory</Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.82}
            onPress={() => router.push('/clients/new')}
            style={[styles.newPill, isCompact && styles.newPillCompact]}
            accessibilityRole="button"
            accessibilityLabel="Add new client"
          >
            <Plus size={18} color={colors.primaryDark} />
            {!isCompact && <Text style={styles.newPillText}>New</Text>}
          </TouchableOpacity>
        </View>

        {/* Sleek Dark-Plum Command Summary Bar */}
        <View style={styles.commandBar}>
          <View style={styles.commandGlow} pointerEvents="none" />

          <TouchableOpacity
            activeOpacity={0.78}
            style={styles.commandCellPrimary}
            onPress={() => setActiveFilter(0)}
            accessibilityRole="button"
            accessibilityLabel={`Total clients ${totalCount}`}
          >
            <Text style={styles.commandPrimaryValue}>{totalCount}</Text>
            <Text style={styles.commandPrimaryLabel} numberOfLines={1}>
              Total Clients
            </Text>
          </TouchableOpacity>

          <View style={styles.commandDivider} />

          <TouchableOpacity
            activeOpacity={0.78}
            style={styles.commandCell}
            onPress={() => setActiveFilter(1)}
            accessibilityRole="button"
            accessibilityLabel={`Active clients ${activeCount}`}
          >
            <Text style={styles.commandStatValue}>{activeCount}</Text>
            <View style={styles.commandLabelRow}>
              <View style={[styles.commandDot, styles.commandDotActive]} />
              <Text style={styles.commandStatLabel} numberOfLines={1}>
                Active
              </Text>
            </View>
          </TouchableOpacity>

          <View style={styles.commandDivider} />

          <TouchableOpacity
            activeOpacity={0.78}
            style={styles.commandCell}
            onPress={() => setActiveFilter(2)}
            accessibilityRole="button"
            accessibilityLabel={`Leads ${leadCount}`}
          >
            <Text style={styles.commandStatValue}>{leadCount}</Text>
            <View style={styles.commandLabelRow}>
              <View style={[styles.commandDot, styles.commandDotLead]} />
              <Text style={styles.commandStatLabel} numberOfLines={1}>
                Leads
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
          />
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            onFocus={() => setIsSearchFocused(true)}
            onBlur={() => setIsSearchFocused(false)}
            placeholder="Search by name, phone, email, tag or ID..."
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
              <XCircle
                size={17}
                color={colors.textTertiary}
              />
            </TouchableOpacity>
          )}
        </View>

        {/* Filter Chips + Sort Switch */}
        <View style={styles.controlsRow}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.chipsScroll}
            style={styles.chipsFlex}
          >
            {FILTER_OPTIONS.map((opt, idx) => {
              const selected = activeFilter === idx;
              return (
                <TouchableOpacity
                  key={opt.id}
                  activeOpacity={0.8}
                  onPress={() => setActiveFilter(idx)}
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
                    {opt.label}
                  </Text>
                  {selected && (
                    <View style={styles.chipCountBubble}>
                      <Text style={styles.chipCountText}>
                        {filteredClients.length}
                      </Text>
                    </View>
                  )}
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <TouchableOpacity
            activeOpacity={0.76}
            onPress={() =>
              setSortMode((prev) => (prev === 'name' ? 'cases' : 'name'))
            }
            style={styles.sortBtn}
            accessibilityRole="button"
            accessibilityLabel={`Sort clients by ${
              sortMode === 'name' ? 'name' : 'matter count'
            }`}
          >
            <ArrowUpDown
              size={14}
              color={colors.primaryDark}
            />
            {!isCompact && (
              <Text style={styles.sortBtnText}>
                {sortMode === 'name' ? 'A–Z' : 'Matters'}
              </Text>
            )}
          </TouchableOpacity>
        </View>

        {/* Grouped Contact Ledger */}
        <SectionList<ClientRecord, ClientSection>
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={renderClientItem}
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
              title="No Clients Found"
              description={
                hasActiveFilters
                  ? 'No client matched your current search or filter.'
                  : 'Add your first client to start building your legal directory.'
              }
              actionTitle={hasActiveFilters ? 'Clear Filters' : 'Add Client'}
              onAction={() => {
                if (hasActiveFilters) {
                  setSearchQuery('');
                  setActiveFilter(0);
                } else {
                  router.push('/clients/new');
                }
              }}
            />
          }
        />
      </View>

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        visible={clientToDelete !== null}
        title="Delete Client"
        message={`Are you sure you want to permanently remove ${clientToDelete?.name}? This action cannot be undone.`}
        confirmText={deleteMutation.isPending ? 'Deleting...' : 'Delete Client'}
        variant="destructive"
        onConfirm={handleDeleteConfirm}
        onCancel={() => {
          if (!deleteMutation.isPending) {
            setClientToDelete(null);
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
  newPill: {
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
  newPillCompact: {
    width: 38,
    paddingHorizontal: 0,
  },
  newPillText: {
    fontSize: 13.5,
    lineHeight: 18,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
  },

  /* Dark-Plum Command Bar */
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
  commandLabelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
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
  commandDotActive: {
    backgroundColor: '#34D399',
  },
  commandDotLead: {
    backgroundColor: '#FBBF24',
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

  /* Filter Chips + Sort Switch */
  controlsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginBottom: spacing.xs,
  },
  chipsFlex: {
    flex: 1,
    minWidth: 0,
  },
  chipsScroll: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: spacing.xs,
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

  /* Section List Headers */
  listContent: {
    paddingTop: spacing.xs,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginTop: spacing.md,
    marginBottom: spacing.sm,
    paddingHorizontal: 2,
  },
  sectionHeaderLeft: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  letterPill: {
    width: 24,
    height: 24,
    borderRadius: 8,
    backgroundColor: colors.lavenderSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  letterPillText: {
    fontSize: 11.5,
    lineHeight: 14,
    fontFamily: typography.fontBold,
    color: colors.primaryDark,
  },
  sectionDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  sectionDotAccent: {
    backgroundColor: colors.primaryDark,
  },
  sectionDotMuted: {
    backgroundColor: colors.textTertiary,
  },
  sectionLabel: {
    fontSize: 11.5,
    lineHeight: 15,
    fontFamily: typography.fontBold,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.85,
  },
  sectionLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.border,
    opacity: 0.65,
  },
  sectionCount: {
    fontSize: 11,
    lineHeight: 14,
    fontFamily: typography.fontSemiBold,
    color: colors.textTertiary,
    fontVariant: ['tabular-nums'],
  },

  /* Client Ledger Card */
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg + 2,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.base,
    marginBottom: spacing.sm + 3,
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
  cardCompact: {
    padding: spacing.md,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm + 2,
  },
  avatarWrap: {
    position: 'relative',
    flexShrink: 0,
  },
  avatarBox: {
    width: 46,
    height: 46,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarBoxCompact: {
    width: 42,
    height: 42,
    borderRadius: 12,
  },
  avatarText: {
    fontSize: 15.5,
    fontFamily: typography.fontBold,
    letterSpacing: 0.3,
  },
  statusCornerDot: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    width: 12,
    height: 12,
    borderRadius: 6,
    borderWidth: 2,
    borderColor: colors.card,
  },
  identityCol: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
  },
  nameLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: 2,
  },
  clientName: {
    flex: 1,
    fontSize: 15.5,
    lineHeight: 21,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    letterSpacing: -0.2,
  },
  contactPrimary: {
    fontSize: 12.5,
    lineHeight: 17,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  contactSecondary: {
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: typography.fontRegular,
    color: colors.textTertiary,
    marginTop: 1,
  },
  topRightCol: {
    alignItems: 'flex-end',
    gap: 6,
    flexShrink: 0,
  },
  statusPill: {
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  statusPillText: {
    fontSize: 10,
    lineHeight: 13,
    fontFamily: typography.fontBold,
    letterSpacing: 0.25,
  },
  deleteBtn: {
    padding: 3,
  },

  /* Micro Tags */
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginTop: spacing.sm + 2,
  },
  tagPill: {
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: radii.sm,
  },
  tagPillText: {
    fontSize: 9.5,
    lineHeight: 12,
    fontFamily: typography.fontBold,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  tagMorePill: {
    backgroundColor: colors.lavenderSoft,
    paddingHorizontal: 7,
    paddingVertical: 2.5,
    borderRadius: radii.sm,
  },
  tagMoreText: {
    fontSize: 9.5,
    lineHeight: 12,
    fontFamily: typography.fontBold,
    color: colors.primaryDark,
  },

  /* 3-Column Hairline Metrics Ledger */
  ledgerBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.sm,
    marginTop: spacing.sm + 4,
    marginBottom: spacing.sm + 2,
  },
  ledgerCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  ledgerDivider: {
    width: 1,
    height: 24,
    backgroundColor: colors.border,
  },
  ledgerLabel: {
    fontSize: 9,
    lineHeight: 12,
    fontFamily: typography.fontBold,
    color: colors.textTertiary,
    letterSpacing: 0.65,
    marginBottom: 2,
  },
  ledgerValue: {
    fontSize: 12.5,
    lineHeight: 16,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  ledgerValuePrimary: {
    color: colors.primaryDark,
  },
  ledgerValueMuted: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: typography.fontSemiBold,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },

  /* Bottom Quick-Action Rail */
  actionRail: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
  },
  actionButtonsGroup: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
  },
  quickBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radii.full,
    backgroundColor: colors.lavenderSoft,
    borderWidth: 1,
    borderColor: 'rgba(67, 41, 102, 0.14)',
  },
  quickBtnDisabled: {
    backgroundColor: colors.surfaceSecondary,
    borderColor: colors.border,
    opacity: 0.55,
  },
  quickBtnText: {
    fontSize: 12,
    lineHeight: 15,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
  },
  quickBtnTextDisabled: {
    color: colors.textTertiary,
  },
  openHint: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  openHintText: {
    fontSize: 12,
    lineHeight: 15,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
  },
});
