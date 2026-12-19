import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Alert,
  Modal,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  ArrowDownLeft,
  ArrowUpRight,
  ChevronLeft,
  MessageSquare,
  Send,
  X,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { LoadingState } from '@/components/ui/LoadingState';
import { EmptyState } from '@/components/ui/EmptyState';
import { communicationService } from '@/services/communication.service';
import { whatsappService } from '@/services/whatsapp.service';
import { WhatsAppMessageLog } from '@/types';
import { colors, spacing, typography, radii, shadows } from '@/theme';

export default function CommunicationScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [tab, setTab] = useState<'all' | 'outgoing' | 'incoming'>('all');
  const [composeVisible, setComposeVisible] = useState(false);
  const [phone, setPhone] = useState('919843505202');
  const [consentChecked, setConsentChecked] = useState(true);
  const [sending, setSending] = useState(false);

  const {
    data: logs = [],
    isLoading,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['whatsapp-logs'],
    queryFn: () => communicationService.getWhatsAppLogs(),
  });

  const filtered = useMemo(() => {
    if (tab === 'all') return logs;
    return logs.filter((l) => l.direction === tab);
  }, [logs, tab]);

  const handleSend = async () => {
    if (!consentChecked) {
      Alert.alert(
        'Consent Required',
        'Confirm client WhatsApp opt-in consent before sending a template.'
      );
      return;
    }
    setSending(true);
    try {
      const res = await whatsappService.sendTestReminder(phone);
      if (res.success) {
        Alert.alert(
          'Template Accepted by Meta',
          `Message ID: ${res.messageId || 'queued'}. Delivery status updates will appear once Meta webhook confirms.`
        );
        setComposeVisible(false);
        queryClient.invalidateQueries({ queryKey: ['whatsapp-logs'] });
      } else {
        Alert.alert(
          'Dispatch Pending / Failed',
          res.error || 'Ensure Cloud Functions backend is running or deployed.'
        );
      }
    } catch (err) {
      Alert.alert(
        'WhatsApp Error',
        err instanceof Error ? err.message : 'Unable to send WhatsApp message.'
      );
    } finally {
      setSending(false);
    }
  };

  if (isLoading) {
    return (
      <ScreenContainer withTopInset>
        <LoadingState message="Loading WhatsApp history..." />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer withTopInset>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <ChevronLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.topTitleCol}>
          <Text style={styles.topKicker}>CLIENT MESSAGING</Text>
          <Text style={styles.topTitle}>WhatsApp Hub</Text>
        </View>
        <TouchableOpacity
          onPress={() => setComposeVisible(true)}
          style={styles.sendBtn}
        >
          <Send size={16} color="#FFFFFF" />
        </TouchableOpacity>
      </View>

      <View style={styles.infoBanner}>
        <MessageSquare size={16} color={colors.lavenderSoft} />
        <Text style={styles.infoText}>
          Secured via Firebase Cloud Functions & Meta Cloud API. No access
          tokens are stored on this device.
        </Text>
      </View>

      <View style={styles.tabsRow}>
        {(['all', 'outgoing', 'incoming'] as const).map((k) => {
          const active = tab === k;
          return (
            <TouchableOpacity
              key={k}
              onPress={() => setTab(k)}
              style={[styles.tabPill, active && styles.tabPillActive]}
            >
              <Text style={[styles.tabText, active && styles.tabTextActive]}>
                {k === 'all' ? 'All' : k === 'outgoing' ? 'Sent' : 'Inbox'}
              </Text>
            </TouchableOpacity>
          );
        })}
      </View>

      <FlatList
        data={filtered}
        keyExtractor={(item: WhatsAppMessageLog) => `${item.direction}-${item.id}`}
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
            title="No WhatsApp Messages"
            description="Outgoing hearing/fee templates and incoming client replies will appear here."
            actionTitle="Send Template Reminder"
            onAction={() => setComposeVisible(true)}
          />
        }
        renderItem={({ item }) => {
          const isIncoming = item.direction === 'incoming';
          return (
            <View style={styles.card}>
              <View style={styles.cardHead}>
                <View style={styles.dirBadge}>
                  {isIncoming ? (
                    <ArrowDownLeft size={14} color={colors.successForeground} />
                  ) : (
                    <ArrowUpRight size={14} color={colors.primaryDark} />
                  )}
                  <Text style={styles.dirText}>
                    {isIncoming
                      ? item.senderPhone || 'Client'
                      : item.recipientPhone || 'Recipient'}
                  </Text>
                </View>
                <Text style={styles.statusTag}>{item.status.toUpperCase()}</Text>
              </View>
              <Text style={styles.bodyText}>{item.body}</Text>
              {item.errorMessage && (
                <Text style={styles.errorText}>{item.errorMessage}</Text>
              )}
              <Text style={styles.timeText}>{item.timestamp || '—'}</Text>
            </View>
          );
        }}
      />

      <Modal visible={composeVisible} transparent animationType="fade">
        <View style={styles.modalOverlay}>
          <View style={styles.modalCard}>
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Send WhatsApp Template</Text>
              <TouchableOpacity onPress={() => setComposeVisible(false)}>
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Input
              label="Client WhatsApp Number (with country code)"
              placeholder="919843505202"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
            />
            <TouchableOpacity
              onPress={() => setConsentChecked((p) => !p)}
              style={styles.consentRow}
            >
              <View
                style={[styles.checkbox, consentChecked && styles.checkboxOn]}
              />
              <Text style={styles.consentText}>
                Client has opted in to receive WhatsApp case & fee alerts
              </Text>
            </TouchableOpacity>
            <Button
              title={sending ? 'Dispatching...' : 'Send Approved Template'}
              isLoading={sending}
              onPress={handleSend}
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
  sendBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.primaryDark,
    borderRadius: radii.lg,
    padding: spacing.sm + 4,
    marginBottom: spacing.md,
  },
  infoText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: typography.fontRegular,
    color: colors.lavenderSoft,
  },
  tabsRow: { flexDirection: 'row', gap: 8, marginBottom: spacing.md },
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
    marginBottom: spacing.sm,
    ...shadows.sm,
  },
  cardHead: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 4,
  },
  dirBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  dirText: {
    fontSize: 12.5,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  statusTag: {
    fontSize: 10,
    fontFamily: typography.fontBold,
    color: colors.primaryDark,
    backgroundColor: colors.lavenderSoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.full,
  },
  bodyText: {
    fontSize: 13,
    lineHeight: 18,
    fontFamily: typography.fontRegular,
    color: colors.textPrimary,
  },
  errorText: {
    fontSize: 11,
    color: colors.danger,
    marginTop: 4,
  },
  timeText: {
    fontSize: 10.5,
    color: colors.textTertiary,
    marginTop: 6,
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
    gap: spacing.sm,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  modalTitle: {
    fontSize: 17,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  consentRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 4,
  },
  checkbox: {
    width: 18,
    height: 18,
    borderRadius: 5,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  checkboxOn: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
  },
  consentText: {
    flex: 1,
    fontSize: 12,
    color: colors.textSecondary,
  },
});
