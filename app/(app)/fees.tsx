import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
  RefreshControl,
  Modal,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  CheckCircle2,
  ChevronLeft,
  IndianRupee,
  Plus,
  Receipt,
  Trash2,
  X,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { LoadingState } from '@/components/ui/LoadingState';
import { EmptyState } from '@/components/ui/EmptyState';
import { feesService } from '@/services/fees.service';
import { FeeRecord, FeeStatus } from '@/types';
import { colors, spacing, typography, radii, shadows } from '@/theme';

const FILTER_TABS: { key: 'all' | FeeStatus; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'pending', label: 'Pending' },
  { key: 'overdue', label: 'Overdue' },
  { key: 'paid', label: 'Paid' },
];

function getStatusBadge(status: FeeStatus) {
  switch (status) {
    case 'paid':
      return { label: 'PAID', bg: colors.successLight, text: colors.successForeground };
    case 'overdue':
      return { label: 'OVERDUE', bg: '#FEF2F2', text: colors.danger };
    case 'partial':
      return { label: 'PARTIAL', bg: colors.warningLight, text: colors.warningForeground };
    default:
      return { label: 'PENDING', bg: colors.lavenderSoft, text: colors.primaryDark };
  }
}

export default function FeesScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [filter, setFilter] = useState<'all' | FeeStatus>('all');
  const [createVisible, setCreateVisible] = useState(false);
  const [payTarget, setPayTarget] = useState<FeeRecord | null>(null);
  const [payAmount, setPayAmount] = useState('');

  // New Fee Form
  const [title, setTitle] = useState('');
  const [clientName, setClientName] = useState('');
  const [caseNumber, setCaseNumber] = useState('');
  const [totalAmount, setTotalAmount] = useState('');
  const [paidAmount, setPaidAmount] = useState('');
  const [dueDate, setDueDate] = useState('');

  const {
    data: fees = [],
    isLoading,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['fees'],
    queryFn: () => feesService.getFees(),
  });

  const createMutation = useMutation({
    mutationFn: () =>
      feesService.createFee({
        title,
        clientName,
        caseNumber,
        totalAmount: Number(totalAmount),
        paidAmount: Number(paidAmount || 0),
        dueDate: dueDate || new Date().toISOString().slice(0, 10),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['fees'] });
      setTitle('');
      setClientName('');
      setCaseNumber('');
      setTotalAmount('');
      setPaidAmount('');
      setDueDate('');
      setCreateVisible(false);
      Alert.alert('Fee Recorded', 'Fee entry saved to your practice ledger.');
    },
    onError: (err: Error) => Alert.alert('Error', err.message),
  });

  const payMutation = useMutation({
    mutationFn: ({ fee, amount }: { fee: FeeRecord; amount: number }) =>
      feesService.recordPayment(fee, amount),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['fees'] });
      setPayTarget(null);
      setPayAmount('');
      Alert.alert(
        'Payment Recorded',
        `Receipt ${updated.receiptNumber || ''} generated.`
      );
    },
    onError: (err: Error) => Alert.alert('Error', err.message),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => feesService.deleteFee(id),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['fees'] }),
  });

  const summary = useMemo(() => {
    const billed = fees.reduce((s, f) => s + f.totalAmount, 0);
    const collected = fees.reduce((s, f) => s + f.paidAmount, 0);
    const outstanding = Math.max(0, billed - collected);
    return { billed, collected, outstanding };
  }, [fees]);

  const filtered = useMemo(() => {
    if (filter === 'all') return fees;
    return fees.filter((f) => f.status === filter);
  }, [fees, filter]);

  const handleCreate = () => {
    if (!title.trim() || !clientName.trim() || Number(totalAmount) <= 0) {
      Alert.alert(
        'Required Fields',
        'Please enter fee description, client name, and valid total amount.'
      );
      return;
    }
    createMutation.mutate();
  };

  if (isLoading) {
    return (
      <ScreenContainer withTopInset>
        <LoadingState message="Loading fee ledger..." />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer withTopInset>
      <View style={styles.topBar}>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.iconBtn}
          accessibilityLabel="Go back"
        >
          <ChevronLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.topTitleCol}>
          <Text style={styles.topKicker}>PRACTICE FINANCE</Text>
          <Text style={styles.topTitle}>Fee Ledger</Text>
        </View>
        <TouchableOpacity
          onPress={() => setCreateVisible(true)}
          style={styles.addBtn}
          accessibilityLabel="Add fee invoice"
        >
          <Plus size={18} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      {/* Dark Plum Financial Summary */}
      <View style={styles.heroCard}>
        <View style={styles.heroRow}>
          <View style={styles.heroCell}>
            <Text style={styles.heroLabel}>BILLED</Text>
            <Text style={styles.heroValue}>
              ₹{summary.billed.toLocaleString('en-IN')}
            </Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroCell}>
            <Text style={styles.heroLabel}>COLLECTED</Text>
            <Text style={[styles.heroValue, { color: '#34D399' }]}>
              ₹{summary.collected.toLocaleString('en-IN')}
            </Text>
          </View>
          <View style={styles.heroDivider} />
          <View style={styles.heroCell}>
            <Text style={styles.heroLabel}>OUTSTANDING</Text>
            <Text style={[styles.heroValue, { color: '#FBBF24' }]}>
              ₹{summary.outstanding.toLocaleString('en-IN')}
            </Text>
          </View>
        </View>
      </View>

      {/* Filter Tabs */}
      <View style={styles.tabsRow}>
        {FILTER_TABS.map((t) => {
          const active = filter === t.key;
          return (
            <TouchableOpacity
              key={t.key}
              onPress={() => setFilter(t.key)}
              style={[styles.tabPill, active && styles.tabPillActive]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {t.label}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: spacing.xxl }}
        refreshControl={
          <RefreshControl
            refreshing={isRefetching}
            onRefresh={() => {
              void refetch();
            }}
            colors={[colors.primaryDark]}
          />
        }
        ListEmptyComponent={
          <EmptyState
            title="No Fee Records"
            description="Add a client fee or retainer invoice to track paid, pending, and overdue amounts."
            actionTitle="Add Fee Invoice"
            onAction={() => setCreateVisible(true)}
          />
        }
        renderItem={({ item }) => {
          const badge = getStatusBadge(item.status);
          const balance = Math.max(0, item.totalAmount - item.paidAmount);
          return (
            <View style={styles.card}>
              <View style={styles.cardTop}>
                <View style={{ flex: 1, minWidth: 0 }}>
                  <Text style={styles.cardTitle} numberOfLines={1}>
                    {item.title}
                  </Text>
                  <Text style={styles.cardSub} numberOfLines={1}>
                    {item.clientName}
                    {item.caseNumber ? ` · ${item.caseNumber}` : ''}
                  </Text>
                </View>
                <View style={[styles.badge, { backgroundColor: badge.bg }]}>
                  <Text style={[styles.badgeText, { color: badge.text }]}>
                    {badge.label}
                  </Text>
                </View>
              </View>

              <View style={styles.metricsRow}>
                <View style={styles.metricItem}>
                  <Text style={styles.metricLbl}>TOTAL</Text>
                  <Text style={styles.metricVal}>
                    ₹{item.totalAmount.toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={styles.metricItem}>
                  <Text style={styles.metricLbl}>PAID</Text>
                  <Text style={[styles.metricVal, { color: colors.successForeground }]}>
                    ₹{item.paidAmount.toLocaleString('en-IN')}
                  </Text>
                </View>
                <View style={styles.metricItem}>
                  <Text style={styles.metricLbl}>BALANCE</Text>
                  <Text style={[styles.metricVal, balance > 0 && { color: colors.danger }]}>
                    ₹{balance.toLocaleString('en-IN')}
                  </Text>
                </View>
              </View>

              <View style={styles.cardFooter}>
                <View style={styles.metaRow}>
                  <Receipt size={13} color={colors.textTertiary} />
                  <Text style={styles.metaText}>
                    {item.receiptNumber
                      ? `Receipt ${item.receiptNumber}`
                      : `Due ${item.dueDate || '—'}`}
                  </Text>
                </View>
                <View style={styles.actionsRow}>
                  {balance > 0 && (
                    <TouchableOpacity
                      onPress={() => {
                        setPayTarget(item);
                        setPayAmount(String(balance));
                      }}
                      style={styles.payBtn}
                    >
                      <CheckCircle2 size={13} color={colors.primaryDark} />
                      <Text style={styles.payBtnText}>Record Payment</Text>
                    </TouchableOpacity>
                  )}
                  <TouchableOpacity
                    onPress={() => deleteMutation.mutate(item.id)}
                    style={styles.deleteBtn}
                  >
                    <Trash2 size={14} color={colors.danger} />
                  </TouchableOpacity>
                </View>
              </View>
            </View>
          );
        }}
      />

      {/* Create Fee Modal */}
      <Modal visible={createVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>New Fee Invoice</Text>
              <TouchableOpacity onPress={() => setCreateVisible(false)}>
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Input
              label="Fee Description *"
              placeholder="e.g. Appearance & Drafting Fee"
              value={title}
              onChangeText={setTitle}
            />
            <Input
              label="Client Name *"
              placeholder="e.g. Rajesh Kumar"
              value={clientName}
              onChangeText={setClientName}
            />
            <Input
              label="Case Number (Optional)"
              placeholder="e.g. WP/2026/104"
              value={caseNumber}
              onChangeText={setCaseNumber}
            />
            <Input
              label="Total Amount (INR) *"
              placeholder="e.g. 25000"
              keyboardType="numeric"
              value={totalAmount}
              onChangeText={setTotalAmount}
            />
            <Input
              label="Paid Amount (INR)"
              placeholder="0"
              keyboardType="numeric"
              value={paidAmount}
              onChangeText={setPaidAmount}
            />
            <Input
              label="Due Date (YYYY-MM-DD)"
              placeholder="2026-12-31"
              value={dueDate}
              onChangeText={setDueDate}
            />
            <Button
              title={createMutation.isPending ? 'Saving...' : 'Save Fee'}
              isLoading={createMutation.isPending}
              onPress={handleCreate}
            />
          </View>
        </View>
      </Modal>

      {/* Record Payment Modal */}
      <Modal visible={Boolean(payTarget)} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Record Payment</Text>
              <TouchableOpacity onPress={() => setPayTarget(null)}>
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalSub}>
              {payTarget?.title} · {payTarget?.clientName}
            </Text>
            <Input
              label="Amount Received (INR)"
              keyboardType="numeric"
              value={payAmount}
              onChangeText={setPayAmount}
              leftIcon={<IndianRupee size={16} color={colors.textTertiary} />}
            />
            <Button
              title={payMutation.isPending ? 'Updating...' : 'Confirm & Issue Receipt'}
              isLoading={payMutation.isPending}
              onPress={() => {
                const amt = Number(payAmount);
                if (!payTarget || Number.isNaN(amt) || amt <= 0) {
                  Alert.alert('Invalid Amount', 'Enter a valid payment amount.');
                  return;
                }
                payMutation.mutate({ fee: payTarget, amount: amt });
              }}
            />
          </View>
        </View>
      </Modal>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitleCol: { flex: 1, alignItems: 'center' },
  topKicker: {
    fontSize: 9.5,
    fontFamily: typography.fontBold,
    color: colors.textTertiary,
    letterSpacing: 1,
  },
  topTitle: {
    fontSize: 18,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  addBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  heroCard: {
    backgroundColor: colors.primaryDark,
    borderRadius: radii.xl,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.sm,
    marginBottom: spacing.md,
    ...shadows.hover,
  },
  heroRow: { flexDirection: 'row', alignItems: 'center' },
  heroCell: { flex: 1, alignItems: 'center' },
  heroDivider: {
    width: 1,
    height: 28,
    backgroundColor: 'rgba(255,255,255,0.16)',
  },
  heroLabel: {
    fontSize: 9.5,
    fontFamily: typography.fontBold,
    color: colors.lavenderMuted,
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  heroValue: {
    fontSize: 16,
    fontFamily: typography.fontBold,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },
  tabsRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: spacing.md,
  },
  tabPill: {
    flex: 1,
    height: 34,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabPillActive: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
  },
  tabText: {
    fontSize: 12,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  tabTextActive: {
    color: '#FFFFFF',
    fontFamily: typography.fontSemiBold,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm + 2,
    ...shadows.sm,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  cardTitle: {
    fontSize: 15,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  cardSub: {
    fontSize: 12,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginTop: 2,
  },
  badge: {
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  badgeText: {
    fontSize: 9.5,
    fontFamily: typography.fontBold,
    letterSpacing: 0.4,
  },
  metricsRow: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.md,
    paddingVertical: spacing.xs + 4,
    marginBottom: spacing.sm,
  },
  metricItem: { flex: 1, alignItems: 'center' },
  metricLbl: {
    fontSize: 9,
    fontFamily: typography.fontBold,
    color: colors.textTertiary,
  },
  metricVal: {
    fontSize: 13,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  cardFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  metaText: {
    fontSize: 11.5,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  actionsRow: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  payBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: radii.full,
    backgroundColor: colors.lavenderSoft,
  },
  payBtnText: {
    fontSize: 11.5,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
  },
  deleteBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: '#FEF2F2',
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(18, 9, 28, 0.5)',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  modalCard: {
    backgroundColor: colors.surface,
    borderRadius: radii.xl,
    padding: spacing.lg,
    gap: spacing.xs,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  modalTitle: {
    fontSize: 17,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  modalSub: {
    fontSize: 12.5,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
});
