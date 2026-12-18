import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
} from 'react-native';
import { useRouter } from 'expo-router';
import {
  Settings,
  Bell,
  Shield,
  LogOut,
  ChevronRight,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppCard } from '@/components/ui/AppCard';
import { Button } from '@/components/ui/Button';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useAuth } from '@/store/AuthContext';
import { colors, spacing, typography } from '@/theme';

export default function ProfileScreen() {
  const router = useRouter();
  const { session, logout } = useAuth();
  const user = session?.user;
  const [signOutModalVisible, setSignOutModalVisible] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const initials = user?.name
    ? user.name
        .split(' ')
        .map((n) => n[0])
        .join('')
        .toUpperCase()
    : 'VM';

  const handleConfirmSignOut = async () => {
    setIsSigningOut(true);
    try {
      await logout();
      router.replace('/(auth)/login');
    } catch (err) {
      console.warn('Sign out error:', err);
    } finally {
      setIsSigningOut(false);
      setSignOutModalVisible(false);
    }
  };

  const menuOptions = [
    { title: 'Hearing Reminders', subtitle: 'Automated 1-day, 2-hr & 30-min court alerts', icon: Bell, route: '/settings/reminders' },
    { title: 'Account Settings', subtitle: 'Profile, Firm & Contact Details', icon: Settings, route: '/settings' },
    { title: 'Notifications', subtitle: 'Cause-list matches, bench updates', icon: Bell, route: '/settings' },
    { title: 'Security & 2FA', subtitle: 'Password, Biometric login', icon: Shield, route: '/settings' },
  ];

  return (
    <ScreenContainer scrollable>
      <AppHeader title="Profile" subtitle="Counsel credentials & preferences" />

      {/* Profile Header Card */}
      <AppCard variant="hero">
        <View style={styles.profileHeader}>
          <View style={[styles.avatar, { backgroundColor: 'rgba(226, 221, 231, 0.16)' }]}>
            <Text style={[styles.avatarText, { color: colors.lavenderSoft }]}>{initials}</Text>
          </View>
          <View style={styles.profileInfo}>
            <Text style={[styles.userName, { color: colors.textInverse }]} numberOfLines={1}>
              {user?.name || 'Advocate'}
            </Text>
            <Text style={[styles.userRole, { color: colors.lavenderSoft }]} numberOfLines={2}>
              Senior Partner · {user?.firm || 'Advocate Chambers'}
            </Text>
            <Text style={[styles.userEmail, { color: colors.lavenderMuted }]} numberOfLines={1}>
              {user?.email || 'counsel@chambers.com'}
            </Text>
          </View>
        </View>
      </AppCard>

      {/* Menu Navigation */}
      <AppCard title="Preferences">
        <View style={styles.menuList}>
          {menuOptions.map((opt, idx) => {
            const IconComp = opt.icon;
            return (
              <TouchableOpacity
                key={idx}
                style={styles.menuItem}
                onPress={() => router.push(opt.route as any)}
              >
                <View style={styles.menuIconCircle}>
                  <IconComp size={18} color={colors.primary} />
                </View>
                <View style={styles.menuTextCol}>
                  <Text style={styles.menuTitle} numberOfLines={1}>{opt.title}</Text>
                  <Text style={styles.menuSubtitle} numberOfLines={2}>{opt.subtitle}</Text>
                </View>
                <ChevronRight size={18} color={colors.textTertiary} />
              </TouchableOpacity>
            );
          })}
        </View>
      </AppCard>

      {/* Sign Out Button */}
      <Button
        title={isSigningOut ? 'Signing Out...' : 'Sign Out of Workspace'}
        variant="outline"
        size="lg"
        leftIcon={<LogOut size={18} color={colors.destructive} />}
        onPress={() => setSignOutModalVisible(true)}
        isLoading={isSigningOut}
        disabled={isSigningOut}
        style={styles.signOutButton}
      />

      {/* Cross-Platform Confirmation Dialog */}
      <ConfirmDialog
        visible={signOutModalVisible}
        title="Sign Out of Workspace"
        message="Are you sure you want to end your workspace session? You will need to sign in again to access confidential case matters."
        confirmText={isSigningOut ? 'Signing Out...' : 'Sign Out'}
        cancelText="Cancel"
        isDestructive
        onConfirm={handleConfirmSignOut}
        onCancel={() => {
          if (!isSigningOut) {
            setSignOutModalVisible(false);
          }
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  profileHeader: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.base,
    flexShrink: 0,
  },
  avatarText: {
    fontSize: typography.sizes.heading,
    fontWeight: typography.weights.bold,
    color: colors.primaryForeground,
  },
  profileInfo: {
    flex: 1,
    minWidth: 0,
  },
  userName: {
    fontSize: typography.sizes.headingSm,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    lineHeight: 22,
  },
  userRole: {
    fontSize: typography.sizes.bodySm,
    color: colors.textSecondary,
    marginTop: 2,
    lineHeight: 17,
  },
  userEmail: {
    fontSize: typography.sizes.caption,
    color: colors.primary,
    marginTop: 2,
    lineHeight: 16,
  },
  menuList: {
    gap: spacing.md,
  },
  menuItem: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.xs,
  },
  menuIconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
    flexShrink: 0,
  },
  menuTextCol: {
    flex: 1,
    minWidth: 0,
    paddingRight: spacing.sm,
  },
  menuTitle: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
    lineHeight: 20,
  },
  menuSubtitle: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    marginTop: 2,
    lineHeight: 16,
  },
  signOutButton: {
    marginTop: spacing.sm,
    borderColor: colors.destructiveLight,
  },
});
