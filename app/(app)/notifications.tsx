import React from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  RefreshControl,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle2, TrendingUp, Briefcase } from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { AppHeader } from '@/components/layout/AppHeader';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { notificationsService } from '@/services/notifications.service';
import { NotificationRecord } from '@/types';
import { colors, spacing, typography, radii } from '@/theme';

export default function NotificationsScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const {
    data: notifications = [],
    isLoading,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => notificationsService.getNotifications(),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => notificationsService.markAsRead(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const markAllMutation = useMutation({
    mutationFn: () => notificationsService.markAllAsRead(),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['notifications'] });
    },
  });

  const handleNotificationPress = async (item: NotificationRecord) => {
    markReadMutation.mutate(item.id);
    const link = notificationsService.parseDeepLink({ type: item.type });
    router.push(link as Parameters<typeof router.push>[0]);
  };

  const getIcon = (type: NotificationRecord['type']) => {
    switch (type) {
      case 'hearing':
        return <CheckCircle2 size={18} color={colors.primary} />;
      case 'bench_change':
        return <TrendingUp size={18} color={colors.warning} />;
      default:
        return <Briefcase size={18} color={colors.info} />;
    }
  };

  return (
    <ScreenContainer>
      <AppHeader
        title="Notifications"
        subtitle="Hearing alerts & portfolio updates"
        showBack
        rightAction={
          notifications.some((n) => !n.isRead) ? (
            <TouchableOpacity onPress={() => markAllMutation.mutate()}>
              <Text style={styles.markAllText}>Mark all read</Text>
            </TouchableOpacity>
          ) : undefined
        }
      />

      {isLoading ? (
        <LoadingState message="Loading legal alerts..." />
      ) : (
        <FlatList
          data={notifications}
          keyExtractor={(item) => item.id}
          contentContainerStyle={styles.listContent}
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
          ListEmptyComponent={
            <EmptyState
              title="No Notifications"
              description="You have no unread hearing alerts or portfolio notices."
            />
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              style={[
                styles.notifCard,
                !item.isRead && styles.unreadCard,
              ]}
              onPress={() => handleNotificationPress(item)}
            >
              <View style={styles.iconCircle}>{getIcon(item.type)}</View>
              <View style={styles.contentCol}>
                <View style={styles.titleRow}>
                  <Text style={styles.title}>{item.title}</Text>
                  <Text style={styles.time}>{item.time}</Text>
                </View>
                <Text style={styles.message}>{item.message}</Text>
              </View>
              {!item.isRead && <View style={styles.unreadDot} />}
            </TouchableOpacity>
          )}
        />
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  listContent: {
    padding: spacing.base,
    gap: spacing.sm,
  },
  markAllText: {
    fontSize: 13,
    fontFamily: typography.fontSemiBold,
    color: colors.primary,
  },
  notifCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    padding: spacing.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  unreadCard: {
    backgroundColor: '#F8FAFC',
    borderColor: colors.primary,
  },
  iconCircle: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  contentCol: {
    flex: 1,
  },
  titleRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 2,
  },
  title: {
    fontSize: 14,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  time: {
    fontSize: 11,
    fontFamily: typography.fontRegular,
    color: colors.textTertiary,
  },
  message: {
    fontSize: 13,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    lineHeight: 18,
  },
  unreadDot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: colors.primary,
    marginLeft: spacing.sm,
  },
});
