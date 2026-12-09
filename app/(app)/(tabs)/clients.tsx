import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Linking,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Plus, Phone, Mail, Trash2, Users, ArrowUpRight, Activity } from 'lucide-react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { AppHeader } from '@/components/layout/AppHeader';
import { SearchFilterBar } from '@/components/ui/SearchFilterBar';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { clientsService } from '@/services/clients.service';
import { casesService } from '@/services/cases.service';
import { ClientRecord } from '@/types';
import { colors, spacing, typography, radii, shadows } from '@/theme';

export default function ClientsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [activeFilter, setActiveFilter] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');
  const [clientToDelete, setClientToDelete] = useState<ClientRecord | null>(null);

  const filters = ['All Clients', 'Active', 'Leads', 'Corporate'];

  const { data: clients = [], isLoading } = useQuery({
    queryKey: ['clients'],
    queryFn: () => clientsService.getClients(),
  });

  const { data: cases = [] } = useQuery({
    queryKey: ['cases'],
    queryFn: () => casesService.getCases(),
  });

  const caseCountByClient = React.useMemo(() => {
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

  const handleDeleteConfirm = () => {
    if (clientToDelete) {
      deleteMutation.mutate(clientToDelete.id);
    }
  };

  if (isLoading) {
    return (
      <ScreenContainer withTopInset={true}>
        <LoadingState />
      </ScreenContainer>
    );
  }

  const totalCount = clients.length;
  const activeCount = clients.filter((c) => c.status === 'Active').length;
  const leadCount = clients.filter((c) => c.status === 'Lead').length;

  const filteredClients = clients.filter((c) => {
    if (activeFilter === 1 && c.status !== 'Active') return false;
    if (activeFilter === 2 && c.status !== 'Lead') return false;
    if (activeFilter === 3 && !(c.tags || []).includes('CORPORATE')) return false;

    if (searchQuery) {
      const query = searchQuery.toLowerCase();
      return (
        (c.name || '').toLowerCase().includes(query) ||
        (c.email || '').toLowerCase().includes(query) ||
        (c.phone || '').toLowerCase().includes(query) ||
        (c.id || '').toLowerCase().includes(query)
      );
    }
    return true;
  });

  // Helper to determine the left border color based on status
  const getStatusColor = (status: string) => {
    switch (status) {
      case 'Active':
        return colors.success || '#10b981';
      case 'Lead':
        return colors.warning || '#f59e0b';
      default:
        return colors.textTertiary || '#9ca3af';
    }
  };

  return (
    <ScreenContainer withTopInset={true}>
      <AppHeader
        title="Directory"
        subtitle="Your legal practice clients"
        rightAction={
          <Button
            title="New"
            size="sm"
            leftIcon={<Plus size={16} color={colors.primaryForeground || '#FFFFFF'} />}
            onPress={() => router.push('/clients/new')}
          />
        }
      />

      {/* Modern Asymmetric Stats Dashboard */}
      <View style={styles.dashboardGrid}>
        {/* Main Stat Card */}
        <View style={styles.mainStatCard}>
          <View style={styles.mainStatIconBg}>
            <Users size={20} color={colors.primary} />
          </View>
          <View style={{ marginTop: spacing.md }}>
            <Text style={styles.mainStatValue}>{totalCount}</Text>
            <Text style={styles.mainStatLabel}>Total Clients</Text>
          </View>
        </View>

        {/* Secondary Stats Column */}
        <View style={styles.secondaryStatsColumn}>
          <View style={styles.secondaryStatCard}>
            <View>
              <Text style={styles.secondaryStatLabel}>Active</Text>
              <Text style={styles.secondaryStatValue}>{activeCount}</Text>
            </View>
            <Activity size={16} color={colors.success || '#10b981'} />
          </View>

          <View style={styles.secondaryStatCard}>
            <View>
              <Text style={styles.secondaryStatLabel}>Leads</Text>
              <Text style={styles.secondaryStatValue}>{leadCount}</Text>
            </View>
            <ArrowUpRight size={16} color={colors.warning || '#f59e0b'} />
          </View>
        </View>
      </View>

      {/* Search & Filter Bar */}
      <View style={{ marginBottom: spacing.md }}>
        <SearchFilterBar
          searchPlaceholder="Search by name or ID..."
          searchQuery={searchQuery}
          onSearchChange={setSearchQuery}
          filters={filters}
          activeFilterIndex={activeFilter}
          onSelectFilter={setActiveFilter}
        />
      </View>

      {/* Clients FlatList */}
      <FlatList
        data={filteredClients}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContent}
        showsVerticalScrollIndicator={false}
        ListEmptyComponent={
          <EmptyState
            title="No Clients Found"
            description="Adjust your search or add a new client."
            actionTitle="Clear Filters"
            onAction={() => {
              setSearchQuery('');
              setActiveFilter(0);
            }}
          />
        }
        renderItem={({ item }) => {
          const initials = (item.name || ' ')
            .trim()
            .split(' ')
            .map((n) => n[0])
            .join('')
            .substring(0, 2)
            .toUpperCase();

          const statusColor = getStatusColor(item.status);
          const associatedCount = caseCountByClient[item.id] ?? 0;

          return (
            <TouchableOpacity
              activeOpacity={0.8}
              style={[styles.clientCard, { borderLeftColor: statusColor }]}
              onPress={() => router.push(`/clients/${encodeURIComponent(item.id)}`)}
            >
              {/* Top Row: Avatar & Primary Info */}
              <View style={styles.cardHeader}>
                <View style={styles.avatarRounded}>
                  <Text style={styles.avatarText}>{initials}</Text>
                </View>

                <View style={styles.clientInfo}>
                  <Text style={styles.clientName} numberOfLines={1}>{item.name}</Text>
                  <Text style={styles.clientId} numberOfLines={1}>
                    {item.phone || item.email || `ID: ${item.id}`}
                  </Text>
                  <Text style={styles.clientCaseCount} numberOfLines={1}>
                    {associatedCount} Associated {associatedCount === 1 ? 'Case' : 'Cases'}
                    {item.email && item.phone ? ` · ${item.email}` : ''}
                  </Text>
                </View>

                <StatusBadge
                  label={item.status}
                  variant={
                    item.status === 'Active'
                      ? 'active'
                      : item.status === 'Lead'
                      ? 'lead'
                      : 'inactive'
                  }
                />
              </View>

              {/* Middle Row: Revenue & Tags */}
              <View style={styles.middleRow}>
                <View style={styles.tagsContainer}>
                  {(item.tags || []).map((t) => (
                    <View key={t} style={styles.tagBadge}>
                      <Text style={styles.tagBadgeText}>{t}</Text>
                    </View>
                  ))}
                </View>
                <View style={styles.revenueContainer}>
                  <Text style={styles.revenueLabel}>Revenue</Text>
                  <Text style={styles.revenueValue}>{item.revenue || '$0'}</Text>
                </View>
              </View>

              {/* Bottom Row: Quick Actions */}
              <View style={styles.cardFooter}>
                <Text style={styles.lastActivityText}>
                  Last Active: {item.lastDate || 'N/A'}
                </Text>

                <View style={styles.actionIconGroup}>
                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => item.phone && Linking.openURL(`tel:${item.phone}`)}
                  >
                    <Phone size={14} color={colors.textSecondary} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={styles.iconButton}
                    onPress={() => item.email && Linking.openURL(`mailto:${item.email}`)}
                  >
                    <Mail size={14} color={colors.textSecondary} />
                  </TouchableOpacity>

                  <TouchableOpacity
                    style={[styles.iconButton, styles.iconButtonDestructive]}
                    onPress={() => setClientToDelete(item)}
                  >
                    <Trash2 size={14} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              </View>
            </TouchableOpacity>
          );
        }}
      />

      {/* Delete Confirmation Dialog */}
      <ConfirmDialog
        visible={clientToDelete !== null}
        title="Delete Client"
        message={`Are you sure you want to permanently remove ${clientToDelete?.name}? This action cannot be undone.`}
        confirmText="Delete Client"
        variant="destructive"
        onConfirm={handleDeleteConfirm}
        onCancel={() => setClientToDelete(null)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  // Modern Dashboard Layout
  dashboardGrid: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.lg,
  },
  mainStatCard: {
    flex: 1.2,
    minWidth: 0,
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'space-between',
    ...shadows.card,
  },
  mainStatIconBg: {
    width: 36,
    height: 36,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  mainStatValue: {
    fontSize: 28,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    lineHeight: 34,
  },
  mainStatLabel: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    fontWeight: typography.weights.medium,
  },
  secondaryStatsColumn: {
    flex: 1,
    minWidth: 0,
    gap: spacing.sm,
  },
  secondaryStatCard: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    minWidth: 0,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
  },
  secondaryStatLabel: {
    fontSize: typography.sizes.micro,
    color: colors.textSecondary,
    textTransform: 'uppercase',
    fontWeight: typography.weights.semibold,
    marginBottom: 2,
  },
  secondaryStatValue: {
    fontSize: typography.sizes.bodyLg,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
  },

  // List Layout
  listContent: {
    paddingBottom: spacing.xl * 2,
    gap: spacing.md,
  },
  
  // Sleek Accent-Border Card
  clientCard: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
    borderLeftWidth: 4, // Bold accent border
    ...shadows.sm,
  },
  cardHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  avatarRounded: {
    width: 42,
    height: 42,
    borderRadius: radii.md, // Rounded square instead of circle
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.bold,
    color: colors.primary,
  },
  clientInfo: {
    flex: 1,
    minWidth: 0,
  },
  clientName: {
    fontSize: typography.sizes.bodyLg,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    marginBottom: 2,
    lineHeight: 20,
  },
  clientId: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    fontWeight: typography.weights.medium,
    lineHeight: 17,
  },
  clientCaseCount: {
    fontSize: typography.sizes.caption,
    color: colors.primary,
    fontWeight: typography.weights.semibold,
    lineHeight: 17,
    marginTop: 2,
  },
  
  // Middle Row: Tags & Financials
  middleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
    gap: spacing.sm,
  },
  tagsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    flex: 1,
  },
  tagBadge: {
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.sm,
  },
  tagBadgeText: {
    fontSize: 10,
    fontWeight: typography.weights.semibold,
    color: colors.textSecondary,
    textTransform: 'uppercase',
  },
  revenueContainer: {
    flexShrink: 0,
    alignItems: 'flex-end',
  },
  revenueLabel: {
    fontSize: 10,
    color: colors.textTertiary,
    textTransform: 'uppercase',
    fontWeight: typography.weights.semibold,
  },
  revenueValue: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
  },

  // Bottom Row: Date & Mini Actions
  cardFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: spacing.sm,
  },
  lastActivityText: {
    fontSize: typography.sizes.caption,
    color: colors.textTertiary,
  },
  actionIconGroup: {
    flexDirection: 'row',
    gap: spacing.xs,
  },
  iconButton: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconButtonDestructive: {
    backgroundColor: `${colors.danger}15`,
  },
});
