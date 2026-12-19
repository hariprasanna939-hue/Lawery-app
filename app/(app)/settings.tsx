import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  Switch,
  TouchableOpacity,
  Alert,
} from 'react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppCard } from '@/components/ui/AppCard';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { useAuth } from '@/store/AuthContext';
import { auth } from '@/services/firebase';
import {
  EmailAuthProvider,
  deleteUser,
  reauthenticateWithCredential,
  updatePassword,
} from 'firebase/auth';
import { useRouter } from 'expo-router';
import { colors, spacing, typography, radii, shadows } from '@/theme';

export default function SettingsScreen() {
  const router = useRouter();
  const { session, updateProfile, updatePreferences, logout } = useAuth();
  const user = session?.user;
  const [activeTab, setActiveTab] = useState<'profile' | 'notifications' | 'security' | 'billing'>('profile');

  // Profile fields
  const [name, setName] = useState(user?.name || 'Advocate');
  const [email, setEmail] = useState(user?.email || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [firm, setFirm] = useState(user?.firm || 'Advocate Chambers');
  const [isSaving, setIsSaving] = useState(false);

  // Notification toggles
  const [hearingReminders, setHearingReminders] = useState(user?.preferences?.hearingReminders ?? true);
  const [causeListUpdates, setCauseListUpdates] = useState(user?.preferences?.causeListUpdates ?? true);
  const [benchChanges, setBenchChanges] = useState(user?.preferences?.benchChanges ?? true);
  const [clientMessages, setClientMessages] = useState(user?.preferences?.clientMessages ?? false);
  const [weeklyDigest, setWeeklyDigest] = useState(user?.preferences?.weeklyDigest ?? true);

  // Security
  const [twoFactorAuth, setTwoFactorAuth] = useState(false);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');

  const tabs: Array<{ id: 'profile' | 'notifications' | 'security' | 'billing'; label: string }> = [
    { id: 'profile', label: 'Profile' },
    { id: 'notifications', label: 'Notifications' },
    { id: 'security', label: 'Security' },
    { id: 'billing', label: 'Billing' },
  ];

  const handleSaveProfile = async () => {
    if (!name.trim()) {
      Alert.alert('Required Field', 'Full name is required.');
      return;
    }
    setIsSaving(true);
    try {
      await updateProfile({
        name: name.trim(),
        phone: phone.trim(),
        firm: firm.trim(),
      });
      Alert.alert('Profile Saved', 'Your counsel credentials have been updated and persisted to Firestore.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not save profile to database.';
      Alert.alert('Save Failed', msg);
    } finally {
      setIsSaving(false);
    }
  };

  const handleTogglePreference = async (key: string, val: boolean) => {
    const updated = {
      hearingReminders: key === 'hearingReminders' ? val : hearingReminders,
      causeListUpdates: key === 'causeListUpdates' ? val : causeListUpdates,
      benchChanges: key === 'benchChanges' ? val : benchChanges,
      clientMessages: key === 'clientMessages' ? val : clientMessages,
      weeklyDigest: key === 'weeklyDigest' ? val : weeklyDigest,
    };
    try {
      await updatePreferences(updated);
    } catch (err: unknown) {
      console.warn('Preference update error:', err);
    }
  };

  return (
    <ScreenContainer scrollable>
      <AppHeader
        title="Settings"
        subtitle="Manage your account and practice preferences"
        showBack
      />

      {/* Tabs Selector */}
      <View style={styles.tabsRow}>
        {tabs.map((tab) => (
          <TouchableOpacity
            key={tab.id}
            onPress={() => setActiveTab(tab.id)}
            style={[styles.tabButton, activeTab === tab.id && styles.tabButtonActive]}
          >
            <Text
              style={[
                styles.tabText,
                activeTab === tab.id && styles.tabTextActive,
              ]}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {/* Profile Tab */}
      {activeTab === 'profile' && (
        <AppCard title="Profile Information" subtitle="Advocate credentials & firm details">
          <Input label="Full Name" value={name} onChangeText={setName} />
          <Input label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" />
          <Input label="Phone" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
          <Input label="Role" value="Senior Partner" editable={false} />
          <Input label="Firm Name" value={firm} onChangeText={setFirm} />
          <Button
            title={isSaving ? 'Saving Profile...' : 'Save Profile Changes'}
            variant="primary"
            size="md"
            isLoading={isSaving}
            disabled={isSaving}
            onPress={handleSaveProfile}
            style={{ marginTop: spacing.xs }}
          />
        </AppCard>
      )}

      {/* Notifications Tab */}
      {activeTab === 'notifications' && (
        <AppCard title="Notification Preferences" subtitle="Push alerts and digests">
          <View style={styles.pushRegBanner}>
            <View style={{ flex: 1, marginRight: spacing.sm }}>
              <Text style={styles.pushRegTitle}>Device Push Notifications</Text>
              <Text style={styles.pushRegSub}>
                Enable instant courtroom alerts directly on this phone
              </Text>
            </View>
            <Button
              title="Request Permission"
              size="sm"
              variant="outline"
              onPress={async () => {
                const { notificationsService } = await import('@/services/notifications.service');
                const token = await notificationsService.registerForPushNotifications();
                if (token) {
                  Alert.alert(
                    'Push Notifications Enabled',
                    'Your device is now securely registered for courtroom hearing reminders.'
                  );
                } else {
                  Alert.alert(
                    'Permission Required',
                    'Please enable notifications in device settings to receive instant hearing alerts.'
                  );
                }
              }}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchTextCol}>
              <Text style={styles.switchTitle}>Hearing Reminders</Text>
              <Text style={styles.switchDesc}>Automated 1-day, 2-hr & 30-min alerts</Text>
            </View>
            <Switch
              value={hearingReminders}
              onValueChange={(val) => {
                setHearingReminders(val);
                handleTogglePreference('hearingReminders', val);
              }}
              trackColor={{ false: colors.border, true: colors.primary }}
            />
          </View>
          <TouchableOpacity
            style={styles.remindersSubLink}
            onPress={() => router.push('/settings/reminders' as any)}
          >
            <Text style={styles.remindersSubLinkText}>
              Configure 1-Day, 2-Hr & 30-Min Reminder Intervals →
            </Text>
          </TouchableOpacity>

          <View style={styles.switchRow}>
            <View style={styles.switchTextCol}>
              <Text style={styles.switchTitle}>Cause List Matches</Text>
              <Text style={styles.switchDesc}>Daily automated court listing notifications</Text>
            </View>
            <Switch
              value={causeListUpdates}
              onValueChange={(val) => {
                setCauseListUpdates(val);
                handleTogglePreference('causeListUpdates', val);
              }}
              trackColor={{ false: colors.border, true: colors.primary }}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchTextCol}>
              <Text style={styles.switchTitle}>Bench Changes</Text>
              <Text style={styles.switchDesc}>Instant alerts when judges bench changes</Text>
            </View>
            <Switch
              value={benchChanges}
              onValueChange={(val) => {
                setBenchChanges(val);
                handleTogglePreference('benchChanges', val);
              }}
              trackColor={{ false: colors.border, true: colors.primary }}
            />
          </View>

          <View style={styles.switchRow}>
            <View style={styles.switchTextCol}>
              <Text style={styles.switchTitle}>Client Messages</Text>
              <Text style={styles.switchDesc}>Notify upon new communications</Text>
            </View>
            <Switch
              value={clientMessages}
              onValueChange={(val) => {
                setClientMessages(val);
                handleTogglePreference('clientMessages', val);
              }}
              trackColor={{ false: colors.border, true: colors.primary }}
            />
          </View>

          <View style={[styles.switchRow, { borderBottomWidth: 0 }]}>
            <View style={styles.switchTextCol}>
              <Text style={styles.switchTitle}>Weekly Practice Digest</Text>
              <Text style={styles.switchDesc}>Summary of activity and upcoming hearings</Text>
            </View>
            <Switch
              value={weeklyDigest}
              onValueChange={(val) => {
                setWeeklyDigest(val);
                handleTogglePreference('weeklyDigest', val);
              }}
              trackColor={{ false: colors.border, true: colors.primary }}
            />
          </View>
        </AppCard>
      )}

      {/* Security Tab */}
      {activeTab === 'security' && (
        <AppCard title="Security & Authentication" subtitle="Password & login security">
          <Input
            label="Current Password"
            placeholder="Enter current password"
            secureTextEntry
            value={currentPassword}
            onChangeText={setCurrentPassword}
          />
          <Input
            label="New Password"
            placeholder="Enter new password"
            secureTextEntry
            value={newPassword}
            onChangeText={setNewPassword}
          />
          <Button
            title="Update Password"
            variant="primary"
            size="md"
            onPress={async () => {
              const fbUser = auth.currentUser;
              if (!fbUser || !fbUser.email) {
                Alert.alert('Authentication Required', 'Please sign in again to update your password.');
                return;
              }
              if (!currentPassword || newPassword.length < 6) {
                Alert.alert('Invalid Password', 'Enter your current password and a new password (min 6 chars).');
                return;
              }
              try {
                const cred = EmailAuthProvider.credential(fbUser.email, currentPassword);
                await reauthenticateWithCredential(fbUser, cred);
                await updatePassword(fbUser, newPassword);
                setCurrentPassword('');
                setNewPassword('');
                Alert.alert('Password Updated', 'Your Firebase Authentication password has been updated.');
              } catch (err) {
                Alert.alert(
                  'Password Update Failed',
                  err instanceof Error ? err.message : 'Unable to update password.'
                );
              }
            }}
            style={{ marginBottom: spacing.lg }}
          />

          <View style={[styles.switchRow, { borderTopWidth: 1, borderTopColor: colors.divider }]}>
            <View style={styles.switchTextCol}>
              <Text style={styles.switchTitle}>Two-Factor Authentication</Text>
              <Text style={styles.switchDesc}>Extra security verification on new device logins</Text>
            </View>
            <Switch
              value={twoFactorAuth}
              onValueChange={setTwoFactorAuth}
              trackColor={{ false: colors.border, true: colors.primary }}
            />
          </View>

          <View style={{ marginTop: spacing.lg, paddingTop: spacing.md, borderTopWidth: 1, borderTopColor: colors.divider }}>
            <Button
              title="Delete Account"
              variant="destructive"
              size="md"
              onPress={() => {
                Alert.alert(
                  'Delete Account Permanently?',
                  'This will permanently remove your Firebase Authentication account. Associated case data in Firestore is retained unless cleared separately.',
                  [
                    { text: 'Cancel', style: 'cancel' },
                    {
                      text: 'Delete Account',
                      style: 'destructive',
                      onPress: async () => {
                        try {
                          if (auth.currentUser) {
                            await deleteUser(auth.currentUser);
                          }
                          await logout();
                          router.replace('/(auth)/login');
                        } catch (err) {
                          Alert.alert(
                            'Re-authentication Required',
                            err instanceof Error
                              ? err.message
                              : 'Sign out and sign back in recently before deleting your account.'
                          );
                        }
                      },
                    },
                  ]
                );
              }}
            />
          </View>
        </AppCard>
      )}

      {/* Billing Tab */}
      {activeTab === 'billing' && (
        <AppCard title="Billing & Quotas" subtitle="Enterprise legal tier">
          <View style={styles.planCard}>
            <View style={styles.planHeader}>
              <Text style={styles.planTitle}>Premium Suite</Text>
              <Text style={styles.planPrice}>₹24,999/yr</Text>
            </View>
            <Text style={styles.planRenewal}>Billed annually · Renews Jan 2027</Text>
          </View>

          <View style={styles.quotaRow}>
            <Text style={styles.quotaLabel}>Cloud Storage</Text>
            <Text style={styles.quotaValue}>4.2 GB / 10 GB</Text>
          </View>
          <View style={styles.progressBarBg}>
            <View style={[styles.progressBarFill, { width: '42%' }]} />
          </View>

          <View style={[styles.quotaRow, { marginTop: spacing.md }]}>
            <Text style={styles.quotaLabel}>Team Members</Text>
            <Text style={styles.quotaValue}>24 / 50</Text>
          </View>

          <View style={[styles.quotaRow, { marginTop: spacing.sm }]}>
            <Text style={styles.quotaLabel}>Case Limit</Text>
            <Text style={styles.quotaValue}>128 / Unlimited</Text>
          </View>

          <Button
            title="Manage Subscription"
            variant="outline"
            size="md"
            onPress={() => Alert.alert('Billing Portal', 'Redirecting to enterprise billing management.')}
            style={{ marginTop: spacing.base }}
          />
        </AppCard>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  tabsRow: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.md,
    padding: spacing.xxs,
    marginBottom: spacing.md,
  },
  tabButton: {
    flex: 1,
    paddingVertical: spacing.sm,
    alignItems: 'center',
    borderRadius: radii.sm,
  },
  tabButtonActive: {
    backgroundColor: colors.card,
    ...shadows.card,
  },
  tabText: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.medium,
    color: colors.textSecondary,
  },
  tabTextActive: {
    color: colors.textPrimary,
    fontWeight: typography.weights.bold,
  },
  pushRegBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surfaceSecondary,
    padding: spacing.md,
    borderRadius: radii.md,
    marginBottom: spacing.md,
  },
  pushRegTitle: {
    fontSize: 13,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  pushRegSub: {
    fontSize: 11,
    color: colors.textSecondary,
    marginTop: 2,
  },
  switchRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  switchTextCol: {
    flex: 1,
    marginRight: spacing.md,
  },
  switchTitle: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
  },
  switchDesc: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  remindersSubLink: {
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.xs,
    marginBottom: spacing.xs,
  },
  remindersSubLinkText: {
    fontSize: 12,
    fontFamily: typography.fontBold,
    color: colors.primary,
  },
  planCard: {
    backgroundColor: colors.primaryLight + '30',
    borderColor: colors.primary + '20',
    borderWidth: 1,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.base,
  },
  planHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  planTitle: {
    fontSize: typography.sizes.bodyLg,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
  },
  planPrice: {
    fontSize: typography.sizes.bodyLg,
    fontWeight: typography.weights.bold,
    color: colors.primary,
  },
  planRenewal: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    marginTop: 4,
  },
  quotaRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    marginBottom: spacing.xs,
  },
  quotaLabel: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
  },
  quotaValue: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
  },
  progressBarBg: {
    height: 6,
    borderRadius: 3,
    backgroundColor: colors.surfaceSecondary,
    overflow: 'hidden',
  },
  progressBarFill: {
    height: '100%',
    backgroundColor: colors.primary,
  },
});
