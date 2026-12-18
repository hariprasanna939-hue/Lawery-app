import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  Plus,
  Calendar,
  ChevronRight,
  Trash2,
  CheckCircle2,
  Clock,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { AppHeader } from '@/components/layout/AppHeader';
import { SearchFilterBar } from '@/components/ui/SearchFilterBar';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { casesService } from '@/services/cases.service';
import { CaseRecord } from '@/types';
import { colors, spacing, typography, radii, shadows } from '@/theme';

export default function CasesScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [activeTab, setActiveTab] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [caseToDelete, setCaseToDelete] = useState<CaseRecord | null>(null);

  const tabs = ['All Cases', 'High Priority', 'Archived'];

  const filterParam = activeTab === 1 ? 'high_priority' : activeTab === 2 ? 'archived' : 'all';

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

  const handleDeleteConfirm = () => {
    if (caseToDelete) {
      deleteMutation.mutate(caseToDelete.id);
    }
  };

  const filteredCases = cases.filter((c) => {
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      return (
        c.title.toLowerCase().includes(q) ||
        c.number.toLowerCase().includes(q) ||
        c.court.toLowerCase().includes(q) ||
        c.judge.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const activeCasesCount = (cases || []).filter(
    (c) => c.status !== 'archived' && c.status !== 'disposed'
  ).length;
  const pendingHearingsCount = (cases || []).filter(
    (c) => Boolean(c.hearing && c.hearing !== 'None' && c.hearing !== '')
  ).length;

  return (
    <ScreenContainer>
      <AppHeader
        title="Case Management"
        subtitle="Track and organize active legal proceedings"
        rightAction={
          <Button
            title="Add Case"
            size="sm"
            leftIcon={<Plus size={16} color={colors.primaryForeground} />}
            onPress={() => router.push('/(app)/cases/new')}
          />
        }
      />

      {/* Top Stat Cards Row */}
      <View style={styles.kpiRow}>
        <View style={[styles.kpiCard, styles.kpiCardDark]}>
          <View style={styles.kpiIconDark}>
            <CheckCircle2 size={18} color={colors.lavenderSoft} />
          </View>
          <View style={{ minWidth: 0 }}>
            <Text style={styles.kpiLabelDark}>Active Cases</Text>
            <Text style={styles.kpiValueDark}>{activeCasesCount}</Text>
          </View>
        </View>
        <View style={styles.kpiCard}>
          <View style={styles.kpiIconLight}>
            <Clock size={18} color={colors.primaryDark} />
          </View>
          <View style={{ minWidth: 0 }}>
            <Text style={styles.kpiLabel}>Pending Hearings</Text>
            <Text style={styles.kpiValue}>{pendingHearingsCount}</Text>
          </View>
        </View>
      </View>

      {/* Search & Filter Bar */}
      <SearchFilterBar
        searchPlaceholder="Search by case number, title, or court..."
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        filters={tabs}
        activeFilterIndex={activeTab}
        onSelectFilter={setActiveTab}
      />

      {isLoading ? (
        <LoadingState message="Loading practice case filings..." />
      ) : isError ? (
        <ErrorState
          title="Cases Failed to Load"
          message={error?.message || 'Failed to retrieve cases.'}
          onRetry={() => refetch()}
        />
      ) : (
        /* Cases List */
        <FlatList
          data={filteredCases}
          keyExtractor={(item) => item.id}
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
          contentContainerStyle={styles.listContent}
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
              actionTitle={activeTab === 0 && !searchQuery ? 'Add New Case' : undefined}
              onAction={() => router.push('/(app)/cases/new')}
            />
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.caseCard}
              onPress={() =>
                router.push({
                  pathname: '/(app)/cases/[caseId]',
                  params: { caseId: item.id },
                })
              }
            >
              <View style={styles.cardHeader}>
                <View style={styles.numberRow}>
                  <Text style={styles.caseNumber} numberOfLines={1} ellipsizeMode="middle">{item.number}</Text>
                  {item.urgent && (
                    <StatusBadge label="Urgent" variant="urgent" showDot />
                  )}
                </View>
                <TouchableOpacity
                  onPress={() => setCaseToDelete(item)}
                  style={styles.deleteButton}
                  accessibilityLabel={`Delete ${item.number}`}
                >
                  <Trash2 size={16} color={colors.textTertiary} />
                </TouchableOpacity>
              </View>

              <Text style={styles.caseTitle} numberOfLines={2}>{item.title}</Text>
              <Text style={styles.caseType} numberOfLines={1}>{item.type}</Text>

              <View style={styles.divider} />

              <View style={styles.cardDetails}>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Court:</Text>
                  <Text style={styles.detailValue} numberOfLines={1}>
                    {item.court}
                  </Text>
                </View>
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Judge:</Text>
                  <View style={styles.judgeRow}>
                    <View style={styles.judgeBadge}>
                      <Text style={styles.judgeBadgeText}>{item.judgeInit}</Text>
                    </View>
                    <Text style={styles.detailValue} numberOfLines={1}>
                      {item.judge}
                    </Text>
                  </View>
                </View>
              </View>

              <View style={styles.cardFooter}>
                <View style={styles.hearingInfo}>
                  <Calendar size={14} color={item.urgent ? colors.danger : colors.textSecondary} />
                  <Text
                    style={[
                      styles.hearingText,
                      item.urgent && styles.hearingTextUrgent,
                    ]}
                    numberOfLines={1}
                    ellipsizeMode="tail"
                  >
                    Next Hearing: {item.hearing}
                  </Text>
                </View>
                <ChevronRight size={16} color={colors.textSecondary} />
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      {/* Confirmation Dialog for Destructive Action */}
      <ConfirmDialog
        visible={!!caseToDelete}
        title="Delete Case Matter"
        message={`Are you sure you want to delete ${caseToDelete?.number} (${caseToDelete?.title})? This action cannot be undone.`}
        confirmText={deleteMutation.isPending ? 'Deleting...' : 'Delete Case'}
        cancelText="Cancel"
        isDestructive
        onConfirm={handleDeleteConfirm}
        onCancel={() => setCaseToDelete(null)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  kpiRow: {
    flexDirection: 'row',
    gap: spacing.md,
    marginBottom: spacing.md,
  },
  kpiCard: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.base,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    gap: spacing.sm + 2,
    ...shadows.card,
  },
  kpiCardDark: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
    ...shadows.hover,
  },
  kpiIconDark: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: 'rgba(226, 221, 231, 0.14)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiIconLight: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: colors.lavenderSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  kpiLabel: {
    fontSize: typography.sizes.caption,
    lineHeight: 16,
    color: colors.textSecondary,
    fontWeight: typography.weights.medium,
  },
  kpiLabelDark: {
    fontSize: typography.sizes.caption,
    lineHeight: 16,
    color: colors.lavenderSoft,
    fontWeight: typography.weights.medium,
  },
  kpiValue: {
    fontSize: typography.sizes.headingSm,
    lineHeight: 24,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
  },
  kpiValueDark: {
    fontSize: typography.sizes.headingSm,
    lineHeight: 24,
    fontWeight: typography.weights.bold,
    color: colors.textInverse,
  },
  listContent: {
    paddingBottom: spacing.xxl,
  },
  caseCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.base,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.card,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  numberRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  caseNumber: {
    flexShrink: 1,
    fontSize: 14,
    lineHeight: 20,
    fontFamily: typography.fontBold,
    color: colors.primary,
  },
  deleteButton: {
    flexShrink: 0,
    padding: 4,
  },
  caseTitle: {
    fontSize: 15,
    lineHeight: 21,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  caseType: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
  },
  divider: {
    height: 1,
    backgroundColor: colors.border,
    marginVertical: spacing.sm,
  },
  cardDetails: {
    gap: 6,
    marginBottom: spacing.sm,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
  },
  detailLabel: {
    width: 60,
    fontSize: 12,
    lineHeight: 19,
    color: colors.textSecondary,
    fontFamily: typography.fontRegular,
  },
  detailValue: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    lineHeight: 19,
    color: colors.textPrimary,
    fontFamily: typography.fontMedium,
  },
  judgeRow: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  judgeBadge: {
    width: 20,
    height: 20,
    borderRadius: 10,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  judgeBadgeText: {
    fontSize: 9,
    fontFamily: typography.fontBold,
    color: colors.textSecondary,
  },
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  hearingInfo: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  hearingText: {
    flex: 1,
    fontSize: 12,
    lineHeight: 19,
    fontFamily: typography.fontMedium,
    color: colors.textPrimary,
  },
  hearingTextUrgent: {
    color: colors.danger,
    fontFamily: typography.fontSemiBold,
  },
});
