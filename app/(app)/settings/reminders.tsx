import React, { useState, useEffect, useCallback } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Switch,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import {
  Bell,
  BellOff,
  Clock,
  CheckCircle2,
  AlertTriangle,
  ShieldCheck,
  MessageSquare,
  CheckCheck,
  RefreshCw,
  XCircle,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppCard } from '@/components/ui/AppCard';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import {
  hearingRemindersService,
  getExpoNotifications,
} from '@/services/hearingReminders.service';
import { casesService } from '@/services/cases.service';
import { whatsappService, WhatsAppDeliveryStatus } from '@/services/whatsapp.service';
import { HearingReminderPreferences } from '@/types';
import { colors, spacing, typography, radii } from '@/theme';

export default function HearingRemindersScreen() {
  const [loading, setLoading] = useState(true);
  const [, setSaving] = useState(false);
  const [resyncing, setResyncing] = useState(false);
  const [testPhone, setTestPhone] = useState('919843505202');
  const [sendingWhatsApp, setSendingWhatsApp] = useState(false);
  const [lastDispatchedMessageId, setLastDispatchedMessageId] = useState<string | null>(null);
  const [deliveryStatus, setDeliveryStatus] = useState<WhatsAppDeliveryStatus | null>(null);
  const [deliveryError, setDeliveryError] = useState<string | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);
  const [permissionStatus, setPermissionStatus] = useState<
    'granted' | 'denied' | 'undetermined'
  >('undetermined');

  const [prefs, setPrefs] = useState<HearingReminderPreferences>({
    masterEnabled: true,
    oneDayBefore: true,
    twoHoursBefore: true,
    thirtyMinutesBefore: true,
  });

  const loadSettings = useCallback(async () => {
    try {
      setLoading(true);
      const [status, loadedPrefs] = await Promise.all([
        hearingRemindersService.getPermissionStatus(),
        hearingRemindersService.getReminderPreferences(),
      ]);
      setPermissionStatus(status);
      setPrefs(loadedPrefs);
    } catch (err) {
      console.warn('Error loading hearing reminder settings:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadSettings();
  }, [loadSettings]);

  const handleToggle = async (key: keyof HearingReminderPreferences, value: boolean) => {
    const updated = { ...prefs, [key]: value };
    setPrefs(updated);
    setSaving(true);
    try {
      await hearingRemindersService.updateReminderPreferences(updated);
      // Resynchronize reminders for current cases in background
      const allCases = await casesService.getCases();
      await hearingRemindersService.resyncAllCaseReminders(allCases, updated);
    } catch (err) {
      console.warn('Failed to persist reminder preference:', err);
      Alert.alert('Save Notice', 'Preferences stored locally. Could not update remote profile.');
    } finally {
      setSaving(false);
    }
  };

  const handleRequestPermission = async () => {
    try {
      const granted = await hearingRemindersService.requestPermissions();
      const status = await hearingRemindersService.getPermissionStatus();
      setPermissionStatus(status);
      if (granted) {
        Alert.alert(
          'Permission Granted',
          'Hearing reminders are now enabled. Your scheduled courtroom proceedings will alert on this device.'
        );
        // Resync
        const allCases = await casesService.getCases();
        await hearingRemindersService.resyncAllCaseReminders(allCases, prefs);
      } else {
        Alert.alert(
          'Permission Required',
          'Notifications are currently disabled for AdvocateCaseHub. Please open your device Settings > Apps > AdvocateCaseHub and turn on Notifications.'
        );
      }
    } catch (err) {
      console.warn('Permission request error:', err);
    }
  };

  const handleResyncAll = async () => {
    setResyncing(true);
    try {
      const allCases = await casesService.getCases();
      const count = await hearingRemindersService.resyncAllCaseReminders(allCases, prefs);
      Alert.alert(
        'Reminders Synchronized',
        `Successfully verified and scheduled ${count} courtroom reminder notification(s) across your active portfolio.`
      );
    } catch (err) {
      console.warn('Error resyncing reminders:', err);
      Alert.alert('Sync Notice', 'Failed to synchronize all hearing reminders.');
    } finally {
      setResyncing(false);
    }
  };

  const handleSendTestNotification = async () => {
    const Notifications = getExpoNotifications();
    if (!Notifications) {
      Alert.alert('Notice', 'Notifications module is not available in this environment.');
      return;
    }

    try {
      await Notifications.scheduleNotificationAsync({
        content: {
          title: 'Test Hearing Reminder',
          body: 'Matter #CV-2026-9011 is scheduled for hearing tomorrow at 10:30 AM before Court 4.',
          sound: true,
          data: { type: 'test_notification' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes?.TIME_INTERVAL || 'timeInterval',
          seconds: 2,
        } as any,
      });
      Alert.alert('Test Notification Sent', 'A test reminder will appear in 2 seconds.');
    } catch {
      Alert.alert('Test Failed', 'Could not dispatch test notification. Please verify permissions.');
    }
  };

  const checkDeliveryStatus = async (msgId: string) => {
    setCheckingStatus(true);
    try {
      const res = await whatsappService.getMessageStatus(msgId);
      if (res.found) {
        setDeliveryStatus(res.status);
        if (res.status === 'failed' && res.error) {
          setDeliveryError(`${res.error.title}: ${res.error.message || ''}`);
        } else {
          setDeliveryError(null);
        }
      } else {
        setDeliveryStatus('accepted');
      }
    } catch {
      // Ignored
    } finally {
      setCheckingStatus(false);
    }
  };

  const handleSendTestWhatsApp = async () => {
    const clean = testPhone.trim();
    if (!clean) {
      Alert.alert('Phone Required', 'Please enter a recipient phone number with country code.');
      return;
    }
    setSendingWhatsApp(true);
    try {
      const result = await whatsappService.sendTestReminder(clean);
      if (result.success && result.messageId) {
        setLastDispatchedMessageId(result.messageId);
        setDeliveryStatus(result.status || 'accepted');
        setDeliveryError(null);
        Alert.alert(
          'WhatsApp Queued with Meta',
          `Message request accepted by Meta Cloud API and enqueued for dispatch.\n\n` +
          `• Message ID: ${result.messageId}\n` +
          `• Initial Status: Accepted by Meta (Handset delivery pending confirmation)\n\n` +
          `Note: When using Meta's test developer number, the recipient (+${clean.replace(/\D/g, '')}) ` +
          `must be added to the allowed "To" list in Meta Developer Portal to receive messages.`,
          [{ text: 'OK' }]
        );
      } else {
        Alert.alert('WhatsApp Dispatch Failed', result.error || 'Could not send test message.');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unknown error';
      Alert.alert('WhatsApp Error', msg);
    } finally {
      setSendingWhatsApp(false);
    }
  };

  if (loading) {
    return (
      <ScreenContainer>
        <AppHeader
          title="Hearing Reminders"
          subtitle="Court appearance alerts"
          showBack
        />
        <View style={styles.loadingContainer}>
          <ActivityIndicator size="large" color={colors.primary} />
          <Text style={styles.loadingText}>Loading reminder preferences...</Text>
        </View>
      </ScreenContainer>
    );
  }

  const isPermissionGranted = permissionStatus === 'granted';

  return (
    <ScreenContainer scrollable>
      <AppHeader
        title="Hearing Reminders"
        subtitle="Automated alerts for court hearings"
        showBack
      />

      {/* Permission Status Banner */}
      <View style={[styles.statusCard, isPermissionGranted ? styles.statusGranted : styles.statusWarning]}>
        <View style={styles.statusHeader}>
          {isPermissionGranted ? (
            <ShieldCheck size={20} color={colors.success} />
          ) : (
            <AlertTriangle size={20} color={colors.warning} />
          )}
          <Text
            style={[
              styles.statusTitle,
              isPermissionGranted ? styles.statusTitleGranted : styles.statusTitleWarning,
            ]}
          >
            {isPermissionGranted
              ? 'Notification Permissions Active'
              : 'Notification Permissions Needed'}
          </Text>
        </View>
        <Text style={styles.statusDescription}>
          {isPermissionGranted
            ? 'Your device is configured to receive high-priority alerts for court hearings and case listings.'
            : 'AdvocateCaseHub needs notification access to alert you prior to courtroom appearances. Without permissions, local reminders will not fire.'}
        </Text>
        {!isPermissionGranted && (
          <TouchableOpacity
            style={styles.enablePermissionBtn}
            onPress={handleRequestPermission}
            activeOpacity={0.8}
          >
            <Text style={styles.enablePermissionBtnText}>Enable System Permissions</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* Master Toggle */}
      <AppCard variant="elevated">
        <View style={styles.masterRow}>
          <View style={styles.masterIconCircle}>
            {prefs.masterEnabled ? (
              <Bell size={22} color={colors.primary} />
            ) : (
              <BellOff size={22} color={colors.textTertiary} />
            )}
          </View>
          <View style={styles.masterTextCol}>
            <Text style={styles.masterTitle}>Court Hearing Reminders</Text>
            <Text style={styles.masterSubtitle}>
              Automatically schedule alerts when adding or editing case hearing dates
            </Text>
          </View>
          <Switch
            value={prefs.masterEnabled}
            onValueChange={(val) => handleToggle('masterEnabled', val)}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>
      </AppCard>

      {/* Individual Reminder Interval Toggles */}
      <AppCard
        title="Reminder Intervals"
        subtitle="Choose when to receive notifications prior to hearings"
      >
        {!prefs.masterEnabled && (
          <View style={styles.disabledNotice}>
            <Clock size={16} color={colors.textTertiary} style={{ marginRight: 8 }} />
            <Text style={styles.disabledNoticeText}>
              Turn on Court Hearing Reminders above to enable individual reminder intervals.
            </Text>
          </View>
        )}

        {/* 1 Day Before */}
        <View style={[styles.switchRow, !prefs.masterEnabled && styles.rowDisabled]}>
          <View style={styles.switchTextCol}>
            <View style={styles.intervalTitleRow}>
              <Text style={styles.switchTitle}>1 Day Before</Text>
              <View style={styles.defaultBadge}>
                <Text style={styles.defaultBadgeText}>Default</Text>
              </View>
            </View>
            <Text style={styles.switchDesc}>
              24 hours prior to scheduled courtroom proceeding
            </Text>
          </View>
          <Switch
            disabled={!prefs.masterEnabled}
            value={prefs.oneDayBefore}
            onValueChange={(val) => handleToggle('oneDayBefore', val)}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>

        {/* 2 Hours Before */}
        <View style={[styles.switchRow, !prefs.masterEnabled && styles.rowDisabled]}>
          <View style={styles.switchTextCol}>
            <View style={styles.intervalTitleRow}>
              <Text style={styles.switchTitle}>2 Hours Before</Text>
              <View style={styles.defaultBadge}>
                <Text style={styles.defaultBadgeText}>Default</Text>
              </View>
            </View>
            <Text style={styles.switchDesc}>
              Final transit and courtroom dossier briefing alert
            </Text>
          </View>
          <Switch
            disabled={!prefs.masterEnabled}
            value={prefs.twoHoursBefore}
            onValueChange={(val) => handleToggle('twoHoursBefore', val)}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>

        {/* 30 Minutes Before */}
        <View style={[styles.switchRow, !prefs.masterEnabled && styles.rowDisabled]}>
          <View style={styles.switchTextCol}>
            <View style={styles.intervalTitleRow}>
              <Text style={styles.switchTitle}>30 Minutes Before</Text>
              <View style={styles.defaultBadge}>
                <Text style={styles.defaultBadgeText}>Default</Text>
              </View>
            </View>
            <Text style={styles.switchDesc}>
              Immediate notice to report outside the courtroom hall
            </Text>
          </View>
          <Switch
            disabled={!prefs.masterEnabled}
            value={prefs.thirtyMinutesBefore}
            onValueChange={(val) => handleToggle('thirtyMinutesBefore', val)}
            trackColor={{ false: colors.border, true: colors.primary }}
          />
        </View>
      </AppCard>

      {/* Sync & Diagnostics Card */}
      <AppCard title="Diagnostics & Maintenance" subtitle="Sync and test notification delivery">
        <View style={styles.actionCol}>
          <Button
            title={resyncing ? 'Synchronizing Reminders...' : 'Reschedule Reminders for All Cases'}
            variant="outline"
            size="md"
            isLoading={resyncing}
            disabled={resyncing || !prefs.masterEnabled}
            onPress={handleResyncAll}
          />
          <Button
            title="Dispatch 2-Second Test Alert"
            variant="ghost"
            size="md"
            onPress={handleSendTestNotification}
            style={{ marginTop: spacing.xs }}
          />
        </View>
      </AppCard>

      {/* WhatsApp Hearing Alerts Card */}
      <AppCard
        title="WhatsApp Hearing Alerts"
        subtitle="Meta WhatsApp Cloud API notifications for counsel and clients"
      >
        <View style={styles.actionCol}>
          <Input
            label="Recipient WhatsApp Number"
            placeholder="e.g. 919843505202"
            value={testPhone}
            onChangeText={setTestPhone}
            keyboardType="phone-pad"
          />
          <Button
            title={sendingWhatsApp ? 'Dispatching WhatsApp...' : 'Send Test WhatsApp Reminder'}
            variant="primary"
            size="md"
            leftIcon={<MessageSquare size={16} color="#FFFFFF" />}
            isLoading={sendingWhatsApp}
            disabled={sendingWhatsApp}
            onPress={handleSendTestWhatsApp}
            style={{ marginTop: spacing.xs }}
          />

          {lastDispatchedMessageId && (
            <View style={styles.statusTrackerCard}>
              <View style={styles.trackerHeaderRow}>
                <Text style={styles.trackerTitle}>Message Delivery Status</Text>
                <TouchableOpacity
                  onPress={() => checkDeliveryStatus(lastDispatchedMessageId)}
                  disabled={checkingStatus}
                  style={styles.refreshStatusBtn}
                  activeOpacity={0.7}
                >
                  <RefreshCw size={12} color={colors.primary} />
                  <Text style={styles.refreshStatusText}>
                    {checkingStatus ? 'Checking...' : 'Refresh Status'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.trackerStatusRow}>
                {deliveryStatus === 'delivered' ? (
                  <View style={[styles.statusBadge, styles.statusDelivered]}>
                    <CheckCheck size={14} color={colors.success} />
                    <Text style={styles.statusTextDelivered}>Delivered to Device</Text>
                  </View>
                ) : deliveryStatus === 'read' ? (
                  <View style={[styles.statusBadge, styles.statusRead]}>
                    <CheckCheck size={14} color={colors.info} />
                    <Text style={styles.statusTextRead}>Read by Recipient</Text>
                  </View>
                ) : deliveryStatus === 'failed' ? (
                  <View style={[styles.statusBadge, styles.statusFailed]}>
                    <XCircle size={14} color={colors.danger} />
                    <Text style={styles.statusTextFailed}>Delivery Failed by Meta</Text>
                  </View>
                ) : (
                  <View style={[styles.statusBadge, styles.statusAccepted]}>
                    <Clock size={14} color={colors.warning} />
                    <Text style={styles.statusTextAccepted}>Accepted by Meta (Enqueued)</Text>
                  </View>
                )}
              </View>

              <Text style={styles.trackerIdText} numberOfLines={1}>
                wamid: {lastDispatchedMessageId}
              </Text>

              {deliveryError ? (
                <View style={styles.deliveryErrorBox}>
                  <AlertTriangle size={13} color={colors.danger} style={{ marginRight: 4 }} />
                  <Text style={styles.deliveryErrorText}>{deliveryError}</Text>
                </View>
              ) : null}

              {deliveryStatus !== 'delivered' && deliveryStatus !== 'read' && (
                <Text style={styles.trackerHelperText}>
                  Note: In Development mode, Meta only delivers to numbers explicitly verified under Meta
                  Developer Portal → WhatsApp → API Setup → To field.
                </Text>
              )}
            </View>
          )}
        </View>
      </AppCard>

      {/* Info Card */}
      <View style={styles.infoCard}>
        <CheckCircle2 size={16} color={colors.primary} style={{ marginRight: 8, marginTop: 2 }} />
        <Text style={styles.infoText}>
          Reminders are scheduled natively on your device. When you tap a reminder, you will be
          guided directly to that case dossier.
        </Text>
      </View>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
  loadingText: {
    fontSize: 13,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  statusCard: {
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    padding: spacing.base,
    borderRadius: radii.md,
    borderWidth: 1,
  },
  statusGranted: {
    backgroundColor: 'rgba(16, 185, 129, 0.08)',
    borderColor: 'rgba(16, 185, 129, 0.25)',
  },
  statusWarning: {
    backgroundColor: 'rgba(245, 158, 11, 0.08)',
    borderColor: 'rgba(245, 158, 11, 0.3)',
  },
  statusHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    marginBottom: spacing.xs,
  },
  statusTitle: {
    fontSize: 14,
    fontFamily: typography.fontBold,
  },
  statusTitleGranted: {
    color: colors.success,
  },
  statusTitleWarning: {
    color: colors.warning,
  },
  statusDescription: {
    fontSize: 12,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  enablePermissionBtn: {
    backgroundColor: colors.primary,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.base,
    borderRadius: radii.sm,
    alignSelf: 'flex-start',
    marginTop: spacing.sm,
  },
  enablePermissionBtnText: {
    fontSize: 12,
    fontFamily: typography.fontBold,
    color: '#FFFFFF',
  },
  masterRow: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  masterIconCircle: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(19, 34, 56, 0.06)',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  masterTextCol: {
    flex: 1,
    marginRight: spacing.sm,
  },
  masterTitle: {
    fontSize: 15,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  masterSubtitle: {
    fontSize: 12,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  disabledNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.sm,
    borderRadius: radii.sm,
    marginBottom: spacing.sm,
  },
  disabledNoticeText: {
    fontSize: 12,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    flex: 1,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  rowDisabled: {
    opacity: 0.45,
  },
  switchTextCol: {
    flex: 1,
    marginRight: spacing.base,
  },
  intervalTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
  },
  switchTitle: {
    fontSize: 14,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  defaultBadge: {
    backgroundColor: 'rgba(19, 34, 56, 0.08)',
    paddingVertical: 1,
    paddingHorizontal: 6,
    borderRadius: radii.full,
  },
  defaultBadgeText: {
    fontSize: 10,
    fontFamily: typography.fontMedium,
    color: colors.primary,
  },
  switchDesc: {
    fontSize: 12,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginTop: 2,
  },
  actionCol: {
    gap: spacing.xs,
  },
  infoCard: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: 'rgba(19, 34, 56, 0.04)',
    marginHorizontal: spacing.md,
    marginTop: spacing.md,
    marginBottom: spacing.xxl,
    padding: spacing.md,
    borderRadius: radii.md,
  },
  infoText: {
    fontSize: 12,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    flex: 1,
    lineHeight: 18,
  },
  statusTrackerCard: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.md,
    padding: spacing.md,
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  trackerHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  trackerTitle: {
    fontSize: 12,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  refreshStatusBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingVertical: 2,
    paddingHorizontal: 6,
    borderRadius: radii.sm,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  refreshStatusText: {
    fontSize: 11,
    fontFamily: typography.fontMedium,
    color: colors.primary,
  },
  trackerStatusRow: {
    marginVertical: 4,
  },
  statusBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    alignSelf: 'flex-start',
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radii.sm,
  },
  statusAccepted: {
    backgroundColor: 'rgba(245, 158, 11, 0.12)',
  },
  statusDelivered: {
    backgroundColor: 'rgba(16, 185, 129, 0.12)',
  },
  statusRead: {
    backgroundColor: 'rgba(59, 130, 246, 0.12)',
  },
  statusFailed: {
    backgroundColor: 'rgba(239, 68, 68, 0.12)',
  },
  statusTextAccepted: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.warning,
  },
  statusTextDelivered: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.success,
  },
  statusTextRead: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.info,
  },
  statusTextFailed: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.danger,
  },
  trackerIdText: {
    fontSize: 11,
    fontFamily: typography.fontRegular,
    color: colors.textTertiary,
    marginTop: 4,
  },
  deliveryErrorBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(239, 68, 68, 0.08)',
    borderRadius: radii.xs,
    padding: 6,
    marginTop: 6,
  },
  deliveryErrorText: {
    fontSize: 11,
    fontFamily: typography.fontMedium,
    color: colors.danger,
    flex: 1,
  },
  trackerHelperText: {
    fontSize: 10,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginTop: 6,
    lineHeight: 14,
  },
});
