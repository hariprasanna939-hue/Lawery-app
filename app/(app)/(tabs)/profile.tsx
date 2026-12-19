import React, { useCallback, useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  useWindowDimensions,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery } from '@tanstack/react-query';
import {
  AlarmClock,
  BarChart3,
  Bell,
  Building2,
  ChevronRight,
  FileText,
  IndianRupee,
  LogOut,
  Mail,
  MessageSquare,
  Pencil,
  Settings,
  ShieldCheck,
  UploadCloud,
  type LucideIcon,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { useAuth } from '@/store/AuthContext';
import { casesService } from '@/services/cases.service';
import { colors, spacing, typography, radii, shadows } from '@/theme';

type SettingsRow = {
  id: string;
  title: string;
  subtitle: string;
  Icon: LucideIcon;
  iconBg: string;
  iconBorder: string;
  iconColor: string;
  route: string;
  tag?: string;
};

type SettingsGroup = {
  id: string;
  label: string;
  items: SettingsRow[];
};

const SETTINGS_GROUPS: SettingsGroup[] = [
  {
    id: 'practice',
    label: 'PRACTICE MODULES',
    items: [
      {
        id: 'fees',
        title: 'Fee Ledger & Receipts',
        subtitle: 'Paid, pending, overdue invoices & receipts',
        Icon: IndianRupee,
        iconBg: '#ECFDF5',
        iconBorder: '#A7F3D0',
        iconColor: '#047857',
        route: '/(app)/fees',
      },
      {
        id: 'reports',
        title: 'Practice Reports & Diary PDF',
        subtitle: 'Court diary, active/critical cases & fee exports',
        Icon: BarChart3,
        iconBg: colors.lavenderSoft,
        iconBorder: 'rgba(67, 41, 102, 0.16)',
        iconColor: colors.primaryDark,
        route: '/(app)/reports',
      },
      {
        id: 'communication',
        title: 'WhatsApp Hub',
        subtitle: 'Client messaging, templates & delivery status',
        Icon: MessageSquare,
        iconBg: '#ECFDF5',
        iconBorder: '#A7F3D0',
        iconColor: '#059669',
        route: '/(app)/communication',
      },
      {
        id: 'drafts',
        title: 'Legal Drafts & Templates',
        subtitle: 'Editable IAs, affidavits, notices & petitions',
        Icon: FileText,
        iconBg: '#FFFBEB',
        iconBorder: '#FDE68A',
        iconColor: '#B45309',
        route: '/(app)/drafts',
      },
      {
        id: 'import-cases',
        title: 'eCourts & Bulk Import',
        subtitle: 'CNR lookup & CSV/JSON batch case import',
        Icon: UploadCloud,
        iconBg: '#EFF6FF',
        iconBorder: '#BFDBFE',
        iconColor: '#1D4ED8',
        route: '/(app)/import-cases',
      },
    ],
  },
  {
    id: 'alerts',
    label: 'ALERTS & DOCKET',
    items: [
      {
        id: 'hearing-reminders',
        title: 'Hearing Reminders',
        subtitle: '1-day, 2-hr & 30-min automated court alerts',
        Icon: AlarmClock,
        iconBg: '#FFFBEB',
        iconBorder: '#FDE68A',
        iconColor: '#B45309',
        route: '/settings/reminders',
        tag: 'AUTO',
      },
      {
        id: 'notifications',
        title: 'Notifications',
        subtitle: 'Cause-list matches & bench updates',
        Icon: Bell,
        iconBg: '#EFF6FF',
        iconBorder: '#BFDBFE',
        iconColor: '#1D4ED8',
        route: '/settings',
      },
    ],
  },
  {
    id: 'account',
    label: 'ACCOUNT & SECURITY',
    items: [
      {
        id: 'account-settings',
        title: 'Account Settings',
        subtitle: 'Profile, firm identity & contact details',
        Icon: Settings,
        iconBg: colors.lavenderSoft,
        iconBorder: 'rgba(67, 41, 102, 0.16)',
        iconColor: colors.primaryDark,
        route: '/settings',
      },
      {
        id: 'security',
        title: 'Security & 2FA',
        subtitle: 'Password, session protection & biometric login',
        Icon: ShieldCheck,
        iconBg: '#ECFDF5',
        iconBorder: '#A7F3D0',
        iconColor: '#047857',
        route: '/settings',
      },
    ],
  },
];

function getInitials(name?: string): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'VM';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function ProfileScreen() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { session, logout } = useAuth();
  const user = session?.user;

  const [signOutModalVisible, setSignOutModalVisible] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  const isCompact = width < 360;
  const isTablet = width >= 680;

  // Shares cached metrics from DashboardScreen; fails silently so Profile always renders
  const {
    data: metrics,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['dashboard-metrics'],
    queryFn: () => casesService.getDashboardMetrics(),
    retry: false,
    staleTime: 30_000,
  });

  const initials = useMemo(() => getInitials(user?.name), [user?.name]);

  const handleConfirmSignOut = useCallback(async () => {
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
  }, [logout, router]);

  const floatingBottomClearance = Math.max(insets.bottom, 12) + 108;

  const displayName = user?.name || 'Advocate';
  const displayFirm = user?.firm || 'Advocate Chambers';
  const displayEmail = user?.email || 'counsel@chambers.com';

  return (
    <ScreenContainer
      scrollable
      contentContainerStyle={{ paddingBottom: floatingBottomClearance }}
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
    >
      <View style={[styles.shell, isTablet && styles.tabletShell]}>
        {/* Editorial Header */}
        <View style={styles.header}>
          <View style={styles.headerLeft}>
            <Text style={styles.headerKicker}>COUNSEL ACCOUNT</Text>
            <Text style={styles.headerTitle}>Profile</Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.78}
            onPress={() => router.push('/settings' as any)}
            style={styles.headerActionBtn}
            accessibilityRole="button"
            accessibilityLabel="Open account settings"
          >
            <Settings
              size={20}
              color={colors.textPrimary}
            />
          </TouchableOpacity>
        </View>

        {/* Sculpted Digital Chambers Credential Card */}
        <View style={[styles.credentialCard, isCompact && styles.credentialCardCompact]}>
          <View style={styles.glowTopRight} pointerEvents="none" />
          <View style={styles.glowBottomLeft} pointerEvents="none" />

          {/* Card Eyebrow & Quick Edit Pill */}
          <View style={styles.credentialTopBar}>
            <View style={styles.roleChip}>
              <View style={styles.roleDot} />
              <Text style={styles.roleChipText} numberOfLines={1}>
                SENIOR PARTNER
              </Text>
            </View>

            <TouchableOpacity
              activeOpacity={0.78}
              onPress={() => router.push('/settings' as any)}
              style={styles.editPill}
              accessibilityRole="button"
              accessibilityLabel="Edit profile settings"
            >
              <Pencil
                size={13}
                color={colors.lavenderSoft}
              />
              <Text style={styles.editPillText}>Edit</Text>
            </TouchableOpacity>
          </View>

          {/* Identity Block */}
          <View style={styles.identityRow}>
            <View style={styles.avatarRing}>
              <View
                style={[styles.avatar, isCompact && styles.avatarCompact]}
              >
                <Text
                  style={[
                    styles.avatarText,
                    isCompact && styles.avatarTextCompact,
                  ]}
                >
                  {initials}
                </Text>
              </View>
              <View style={styles.avatarActiveDot} />
            </View>

            <View style={styles.identityCol}>
              <Text
                style={[
                  styles.userName,
                  isCompact && styles.userNameCompact,
                ]}
                numberOfLines={1}
              >
                {displayName}
              </Text>

              <View style={styles.metaLine}>
                <Building2
                  size={12.5}
                  color={colors.lavenderSoft}
                />
                <Text style={styles.userFirm} numberOfLines={1}>
                  {displayFirm}
                </Text>
              </View>

              <View style={styles.metaLine}>
                <Mail
                  size={12.5}
                  color={colors.lavenderMuted}
                />
                <Text style={styles.userEmail} numberOfLines={1}>
                  {displayEmail}
                </Text>
              </View>
            </View>
          </View>

          {/* Integrated 3-Column Practice Snapshot */}
          <View style={styles.statsBar}>
            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.statCell}
              onPress={() => router.push('/(app)/(tabs)/cases')}
              accessibilityRole="button"
              accessibilityLabel="View active cases"
            >
              <Text
                style={styles.statValue}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {metrics ? String(metrics.activeCasesCount) : '—'}
              </Text>
              <Text style={styles.statLabel} numberOfLines={1}>
                Active Cases
              </Text>
            </TouchableOpacity>

            <View style={styles.statDivider} />

            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.statCell}
              onPress={() => router.push('/(app)/(tabs)/clients')}
              accessibilityRole="button"
              accessibilityLabel="View clients directory"
            >
              <Text
                style={styles.statValue}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {metrics ? metrics.totalClientsCount.toLocaleString() : '—'}
              </Text>
              <Text style={styles.statLabel} numberOfLines={1}>
                Clients
              </Text>
            </TouchableOpacity>

            <View style={styles.statDivider} />

            <TouchableOpacity
              activeOpacity={0.75}
              style={styles.statCell}
              onPress={() => router.push('/(app)/(tabs)/calendar')}
              accessibilityRole="button"
              accessibilityLabel="View upcoming hearings"
            >
              <Text
                style={styles.statValue}
                numberOfLines={1}
                adjustsFontSizeToFit
                minimumFontScale={0.8}
              >
                {metrics ? String(metrics.upcomingHearingsCount) : '—'}
              </Text>
              <Text style={styles.statLabel} numberOfLines={1}>
                Hearings
              </Text>
            </TouchableOpacity>
          </View>
        </View>

        {/* Grouped Inset Settings Sections */}
        {SETTINGS_GROUPS.map((group) => (
          <View key={group.id} style={styles.sectionBlock}>
            <Text style={styles.sectionLabel}>{group.label}</Text>

            <View style={styles.groupCard}>
              {group.items.map((opt, idx) => {
                const isLast = idx === group.items.length - 1;
                const RowIcon = opt.Icon;
                return (
                  <View key={opt.id}>
                    <TouchableOpacity
                      activeOpacity={0.72}
                      style={[
                        styles.menuRow,
                        isCompact && styles.menuRowCompact,
                      ]}
                      onPress={() => router.push(opt.route as any)}
                      accessibilityRole="button"
                      accessibilityLabel={`${opt.title}, ${opt.subtitle}`}
                    >
                      <View
                        style={[
                          styles.menuIconBox,
                          {
                            backgroundColor: opt.iconBg,
                            borderColor: opt.iconBorder,
                          },
                        ]}
                      >
                        <RowIcon
                          size={18}
                          color={opt.iconColor}
                        />
                      </View>

                      <View style={styles.menuTextCol}>
                        <View style={styles.menuTitleRow}>
                          <Text style={styles.menuTitle} numberOfLines={1}>
                            {opt.title}
                          </Text>
                          {Boolean(opt.tag) && (
                            <View style={styles.menuTag}>
                              <Text style={styles.menuTagText}>{opt.tag}</Text>
                            </View>
                          )}
                        </View>
                        <Text style={styles.menuSubtitle} numberOfLines={2}>
                          {opt.subtitle}
                        </Text>
                      </View>

                      <ChevronRight
                        size={16}
                        color={colors.textTertiary}
                      />
                    </TouchableOpacity>

                    {!isLast && (
                      <View
                        style={[
                          styles.rowDivider,
                          isCompact && styles.rowDividerCompact,
                        ]}
                      />
                    )}
                  </View>
                );
              })}
            </View>
          </View>
        ))}

        {/* Session / Sign Out Action Card */}
        <View style={styles.sectionBlock}>
          <Text style={styles.sectionLabel}>SESSION</Text>

          <TouchableOpacity
            activeOpacity={0.75}
            disabled={isSigningOut}
            onPress={() => setSignOutModalVisible(true)}
            style={[
              styles.signOutCard,
              isCompact && styles.menuRowCompact,
              isSigningOut && styles.signOutCardDisabled,
            ]}
            accessibilityRole="button"
            accessibilityLabel="Sign Out of Workspace"
          >
            <View style={styles.signOutIconBox}>
              {isSigningOut ? (
                <ActivityIndicator size="small" color={colors.destructive} />
              ) : (
                <LogOut
                  size={18}
                  color={colors.destructive}
                />
              )}
            </View>

            <View style={styles.menuTextCol}>
              <Text style={styles.signOutTitle} numberOfLines={1}>
                {isSigningOut ? 'Signing Out...' : 'Sign Out of Workspace'}
              </Text>
              <Text style={styles.signOutSubtitle} numberOfLines={1}>
                End your active session on this device
              </Text>
            </View>

            <ChevronRight
              size={16}
              color="#FCA5A5"
            />
          </TouchableOpacity>
        </View>

        {/* Quiet Workspace Footer */}
        <View style={styles.footerBrand}>
          <Text style={styles.footerName}>AdvocateCaseHub</Text>
          <Text style={styles.footerCaption}>Chambers Workspace</Text>
        </View>
      </View>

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
  shell: {
    width: '100%',
  },
  tabletShell: {
    maxWidth: 760,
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
  headerActionBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
    ...shadows.sm,
  },

  /* Digital Chambers Credential Card */
  credentialCard: {
    backgroundColor: colors.primaryDark,
    borderRadius: 26,
    padding: spacing.lg,
    marginBottom: spacing.lg,
    overflow: 'hidden',
    position: 'relative',
    ...Platform.select({
      ios: {
        shadowColor: colors.primaryDark,
        shadowOffset: { width: 0, height: 10 },
        shadowOpacity: 0.24,
        shadowRadius: 20,
      },
      android: { elevation: 7 },
      default: {},
    }),
  },
  credentialCardCompact: {
    padding: spacing.md,
    borderRadius: 22,
  },
  glowTopRight: {
    position: 'absolute',
    top: -46,
    right: -34,
    width: 158,
    height: 158,
    borderRadius: 79,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  glowBottomLeft: {
    position: 'absolute',
    bottom: -58,
    left: -34,
    width: 136,
    height: 136,
    borderRadius: 68,
    backgroundColor: 'rgba(226, 221, 231, 0.05)',
  },
  credentialTopBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md + 2,
  },
  roleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.16)',
    paddingHorizontal: 10,
    paddingVertical: 4.5,
    borderRadius: radii.full,
    flexShrink: 1,
  },
  roleDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
    backgroundColor: '#34D399',
  },
  roleChipText: {
    fontSize: 9.5,
    fontFamily: typography.fontBold,
    color: colors.lavenderSoft,
    letterSpacing: 0.9,
  },
  editPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 11,
    height: 28,
    borderRadius: radii.full,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.14)',
    flexShrink: 0,
  },
  editPillText: {
    fontSize: 11.5,
    fontFamily: typography.fontSemiBold,
    color: colors.lavenderSoft,
  },
  identityRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    marginBottom: spacing.lg,
  },
  avatarRing: {
    position: 'relative',
    padding: 3,
    borderRadius: radii.full,
    borderWidth: 1.5,
    borderColor: 'rgba(226, 221, 231, 0.30)',
    backgroundColor: 'rgba(255, 255, 255, 0.06)',
    flexShrink: 0,
  },
  avatar: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: 'rgba(226, 221, 231, 0.18)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarCompact: {
    width: 52,
    height: 52,
    borderRadius: 26,
  },
  avatarText: {
    fontSize: 21,
    fontFamily: typography.fontBold,
    color: '#FFFFFF',
    letterSpacing: 0.5,
  },
  avatarTextCompact: {
    fontSize: 18,
  },
  avatarActiveDot: {
    position: 'absolute',
    right: 3,
    bottom: 3,
    width: 12,
    height: 12,
    borderRadius: 6,
    backgroundColor: '#34D399',
    borderWidth: 2,
    borderColor: colors.primaryDark,
  },
  identityCol: {
    flex: 1,
    minWidth: 0,
    gap: 3,
  },
  userName: {
    fontSize: 20,
    lineHeight: 25,
    fontFamily: typography.fontBold,
    color: colors.textInverse,
    letterSpacing: -0.35,
    marginBottom: 1,
  },
  userNameCompact: {
    fontSize: 18,
    lineHeight: 22,
  },
  metaLine: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  userFirm: {
    flex: 1,
    minWidth: 0,
    fontSize: 12.5,
    lineHeight: 17,
    fontFamily: typography.fontMedium,
    color: colors.lavenderSoft,
  },
  userEmail: {
    flex: 1,
    minWidth: 0,
    fontSize: 12,
    lineHeight: 16,
    fontFamily: typography.fontRegular,
    color: colors.lavenderMuted,
  },

  /* Integrated Metrics Bar */
  statsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingVertical: spacing.sm + 4,
  },
  statCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  statDivider: {
    width: 1,
    height: 26,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  statValue: {
    fontSize: 19,
    lineHeight: 23,
    fontFamily: typography.fontBold,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.4,
  },
  statLabel: {
    fontSize: 10.5,
    lineHeight: 14,
    fontFamily: typography.fontMedium,
    color: colors.lavenderSoft,
    marginTop: 2,
  },

  /* Grouped Inset Sections */
  sectionBlock: {
    marginBottom: spacing.md + 4,
  },
  sectionLabel: {
    fontSize: 10.5,
    lineHeight: 14,
    fontFamily: typography.fontBold,
    color: colors.textTertiary,
    letterSpacing: 1.05,
    marginBottom: spacing.xs + 4,
    paddingHorizontal: 4,
  },
  groupCard: {
    backgroundColor: colors.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 3 },
        shadowOpacity: 0.035,
        shadowRadius: 10,
      },
      android: { elevation: 1.5 },
      default: {},
    }),
  },
  menuRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    gap: spacing.md,
  },
  menuRowCompact: {
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 4,
    gap: spacing.sm + 2,
  },
  menuIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  menuTextCol: {
    flex: 1,
    minWidth: 0,
  },
  menuTitleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
  },
  menuTitle: {
    flexShrink: 1,
    fontSize: 14.5,
    lineHeight: 20,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  menuTag: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: radii.full,
    backgroundColor: '#FEF3C7',
    borderWidth: 1,
    borderColor: '#FDE68A',
  },
  menuTagText: {
    fontSize: 9,
    lineHeight: 11,
    fontFamily: typography.fontBold,
    color: '#B45309',
    letterSpacing: 0.4,
  },
  menuSubtitle: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginTop: 2,
  },
  rowDivider: {
    height: 1,
    backgroundColor: colors.divider,
    marginLeft: 66,
    marginRight: spacing.base,
  },
  rowDividerCompact: {
    marginLeft: 60,
    marginRight: spacing.md,
  },

  /* Sign Out Card */
  signOutCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: '#FECACA',
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.md,
    gap: spacing.md,
    ...Platform.select({
      ios: {
        shadowColor: '#DC2626',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.04,
        shadowRadius: 8,
      },
      android: { elevation: 1 },
      default: {},
    }),
  },
  signOutCardDisabled: {
    opacity: 0.65,
  },
  signOutIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  signOutTitle: {
    fontSize: 14.5,
    lineHeight: 20,
    fontFamily: typography.fontSemiBold,
    color: colors.destructive,
  },
  signOutSubtitle: {
    fontSize: 12,
    lineHeight: 16,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginTop: 1,
  },

  /* Footer Brand */
  footerBrand: {
    alignItems: 'center',
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
    gap: 2,
  },
  footerName: {
    fontSize: 12,
    fontFamily: typography.fontBold,
    color: colors.textTertiary,
    letterSpacing: 0.3,
  },
  footerCaption: {
    fontSize: 11,
    fontFamily: typography.fontRegular,
    color: colors.textTertiary,
  },
});
