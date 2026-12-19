import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
  RefreshControl,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, Search, CheckCircle2, Clock, Share2 } from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { AppHeader } from '@/components/layout/AppHeader';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { causeListService } from '@/services/causelist.service';
import { reportsService } from '@/services/reports.service';
import { CauseListingRecord } from '@/types';
import { colors, spacing, typography, radii, shadows } from '@/theme';

export default function CauseListScreen() {
  const queryClient = useQueryClient();
  const [activeCourt, setActiveCourt] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedListing, setSelectedListing] = useState<CauseListingRecord | null>(null);

  const courts = [
    { label: 'All Courts', id: 'all' },
    { label: 'Supreme Court', id: 'supreme' },
    { label: 'Madras HC', id: 'madras' },
    { label: 'Delhi HC', id: 'delhi' },
  ];

  const {
    data: listings = [],
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['cause-listings', activeCourt, searchQuery],
    queryFn: () => causeListService.getListings({ court: activeCourt, searchQuery }),
  });

  const syncMutation = useMutation({
    mutationFn: () => causeListService.syncNow(),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ['cause-listings'] });
      Alert.alert(
        'Cause List Synchronized',
        `Synced all court listings at ${res.lastSyncTime}. ${res.matchesCount} active portfolio listings verified.`
      );
    },
  });

  return (
    <ScreenContainer>
      <AppHeader
        title="Cause List Automation"
        subtitle="Automated daily listing matches for your portfolio"
        showBack
        rightAction={
          <View style={{ flexDirection: 'row', gap: 6 }}>
            <Button
              title="Diary"
              size="sm"
              variant="outline"
              leftIcon={<Share2 size={13} color={colors.primaryDark} />}
              onPress={async () => {
                try {
                  const html = reportsService.buildHtmlDocument(
                    'Daily Cause List & Court Diary',
                    `${listings.length} court listings`,
                    listings.map((l) => [
                      l.item || '—',
                      l.caseNumber,
                      `${l.court} ${l.courtHall || ''}`.trim(),
                      l.bench || '—',
                      l.status,
                    ]),
                    ['Item', 'Case No', 'Court / Hall', 'Bench', 'Status']
                  );
                  await reportsService.shareHtmlReport('court_diary.html', html);
                } catch (err) {
                  Alert.alert(
                    'Share Failed',
                    err instanceof Error ? err.message : 'Unable to export.'
                  );
                }
              }}
            />
            <Button
              title="Sync"
              size="sm"
              isLoading={syncMutation.isPending}
              leftIcon={<RefreshCw size={13} color={colors.primaryForeground} />}
              onPress={() => syncMutation.mutate()}
            />
          </View>
        }
      />

      {/* Sync Status Banner */}
      <View style={styles.syncBanner}>
        <View style={styles.syncStatusItem}>
          <CheckCircle2 size={14} color={colors.success} style={{ marginRight: 4 }} />
          <Text style={styles.syncText}>Supreme Court: Connected</Text>
        </View>
        <View style={styles.syncStatusItem}>
          <Clock size={14} color={colors.warning} style={{ marginRight: 4 }} />
          <Text style={styles.syncText}>Madras HC: Synced 6:15 AM</Text>
        </View>
      </View>

      {/* Search Input */}
      <Input
        placeholder="Type case number or party name..."
        value={searchQuery}
        onChangeText={setSearchQuery}
        leftIcon={<Search size={16} color={colors.textSecondary} />}
        containerStyle={{ marginBottom: spacing.xs }}
      />

      {/* Court Filter Pills */}
      <View style={styles.courtTabs}>
        {courts.map((c) => (
          <TouchableOpacity
            key={c.id}
            activeOpacity={0.7}
            style={[
              styles.courtPill,
              activeCourt === c.id && styles.courtPillActive,
            ]}
            onPress={() => setActiveCourt(c.id)}
          >
            <Text
              style={[
                styles.courtPillText,
                activeCourt === c.id && styles.courtPillTextActive,
              ]}
            >
              {c.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {isLoading ? (
        <LoadingState message="Fetching today's court cause lists..." />
      ) : isError ? (
        <ErrorState
          title="Cause List Unavailable"
          message={error?.message || 'Failed to retrieve cause list proceedings.'}
          onRetry={() => refetch()}
        />
      ) : (
        /* Listings */
        <FlatList
          data={listings}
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
            <View style={styles.emptyContainer}>
              <Text style={styles.emptyTitle}>No Listings Found</Text>
              <Text style={styles.emptySub}>
                No cause list matches for your practice in the selected court.
              </Text>
            </View>
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              activeOpacity={0.7}
              style={styles.card}
              onPress={() => setSelectedListing(item)}
            >
              <View style={styles.cardHeader}>
                <View>
                  <Text style={styles.caseNumber}>{item.caseNumber}</Text>
                  <Text style={styles.courtName}>{item.court}</Text>
                </View>
                <StatusBadge
                  label={item.status}
                  variant={
                    item.status === 'LISTED'
                      ? 'success'
                      : item.status === 'BENCH CHANGED'
                      ? 'warning'
                      : 'disposed'
                  }
                  showDot
                />
              </View>

              <View style={styles.partiesBox}>
                <Text style={styles.partyText} numberOfLines={1}>
                  {item.parties.petitioner}
                </Text>
                <Text style={styles.vsText}>vs</Text>
                <Text style={styles.partyText} numberOfLines={1}>
                  {item.parties.respondent}
                </Text>
              </View>

              <View style={styles.courtHallRow}>
                <View style={styles.hallCol}>
                  <Text style={styles.hallLabel}>Court Hall</Text>
                  <Text style={styles.hallValue}>{item.courtHall}</Text>
                </View>
                <View style={styles.itemCol}>
                  <Text style={styles.itemLabel}>Item #</Text>
                  <Text style={styles.itemValue}>{item.item}</Text>
                </View>
              </View>

              <View style={styles.benchRow}>
                <Text style={styles.benchLabel}>Bench:</Text>
                <Text style={styles.benchValue} numberOfLines={1}>
                  {item.bench}
                </Text>
              </View>
            </TouchableOpacity>
          )}
        />
      )}

      {/* Listing Detail Bottom Sheet */}
      <BottomSheet
        visible={!!selectedListing}
        onClose={() => setSelectedListing(null)}
        title="Listing Proceedings"
        scrollable
        footer={
          <Button
            title="Close"
            variant="primary"
            onPress={() => setSelectedListing(null)}
          />
        }
      >
        {selectedListing && (
          <View style={styles.detailContainer}>
            <View style={styles.detailItem}>
              <Text style={styles.detailItemLabel}>Case Number</Text>
              <Text style={styles.detailItemValueBold}>
                {selectedListing.caseNumber}
              </Text>
            </View>

            <View style={styles.detailItem}>
              <Text style={styles.detailItemLabel}>Court / Jurisdiction</Text>
              <Text style={styles.detailItemValue}>
                {selectedListing.court}
              </Text>
            </View>

            <View style={styles.detailItem}>
              <Text style={styles.detailItemLabel}>Parties</Text>
              <Text style={styles.detailItemValue}>
                {selectedListing.parties.petitioner} vs.{' '}
                {selectedListing.parties.respondent}
              </Text>
            </View>

            <View style={styles.detailItem}>
              <Text style={styles.detailItemLabel}>Presiding Bench</Text>
              <Text style={styles.detailItemValue}>
                {selectedListing.bench}
              </Text>
            </View>

            <View style={styles.detailItemRow}>
              <View style={{ flex: 1 }}>
                <Text style={styles.detailItemLabel}>Court Hall</Text>
                <Text style={styles.detailItemValueBold}>
                  {selectedListing.courtHall}
                </Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.detailItemLabel}>Item Number</Text>
                <Text style={styles.detailItemValueBold}>
                  {selectedListing.item}
                </Text>
              </View>
            </View>
          </View>
        )}
      </BottomSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  syncBanner: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.sm,
    borderRadius: radii.md,
    marginBottom: spacing.sm,
  },
  syncStatusItem: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  syncText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: typography.fontMedium,
  },
  courtTabs: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  courtPill: {
    flex: 1,
    paddingVertical: spacing.sm - 2,
    alignItems: 'center',
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceSecondary,
  },
  courtPillActive: {
    backgroundColor: colors.primary,
  },
  courtPillText: {
    fontSize: 11,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  courtPillTextActive: {
    color: colors.white,
    fontFamily: typography.fontBold,
  },
  listContent: {
    paddingBottom: spacing.xxl,
  },
  emptyContainer: {
    alignItems: 'center',
    paddingVertical: spacing.xxl,
  },
  emptyTitle: {
    fontSize: 15,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  emptySub: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 4,
  },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.xs,
  },
  caseNumber: {
    fontSize: 14,
    fontFamily: typography.fontBold,
    color: colors.primary,
  },
  courtName: {
    fontSize: 10,
    fontFamily: typography.fontSemiBold,
    color: colors.textSecondary,
    letterSpacing: 0.5,
    marginTop: 2,
  },
  partiesBox: {
    paddingVertical: spacing.xs,
    marginVertical: spacing.xs,
    borderTopWidth: 1,
    borderBottomWidth: 1,
    borderColor: colors.border,
  },
  partyText: {
    fontSize: 13,
    color: colors.textPrimary,
    fontFamily: typography.fontMedium,
  },
  vsText: {
    fontSize: 11,
    color: colors.textSecondary,
    fontStyle: 'italic',
    marginVertical: 1,
  },
  courtHallRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginVertical: spacing.xs,
  },
  hallCol: {},
  hallLabel: {
    fontSize: 10,
    color: colors.textSecondary,
  },
  hallValue: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  itemCol: {
    alignItems: 'flex-end',
  },
  itemLabel: {
    fontSize: 10,
    color: colors.textSecondary,
  },
  itemValue: {
    fontSize: 13,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  benchRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginTop: 4,
  },
  benchLabel: {
    fontSize: 10,
    color: colors.textSecondary,
    fontFamily: typography.fontMedium,
  },
  benchValue: {
    flex: 1,
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: typography.fontRegular,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalTitle: {
    fontSize: 18,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  modalCloseBtn: {
    padding: spacing.xs,
  },
  detailContainer: {
    gap: spacing.md,
  },
  detailItem: {},
  detailItemRow: {
    flexDirection: 'row',
  },
  detailItemLabel: {
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: typography.fontMedium,
    marginBottom: 2,
  },
  detailItemValue: {
    fontSize: 13,
    color: colors.textPrimary,
    fontFamily: typography.fontRegular,
  },
  detailItemValueBold: {
    fontSize: 14,
    color: colors.textPrimary,
    fontFamily: typography.fontBold,
  },
});
