import React, { useState } from 'react';
import { View, Text, StyleSheet, Linking, TouchableOpacity, Alert, Platform, ActivityIndicator } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { Phone, Mail, Trash2, Briefcase, Building, User, Calendar, ChevronRight } from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppCard } from '@/components/ui/AppCard';
import { Button } from '@/components/ui/Button';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingState } from '@/components/ui/LoadingState';
import { EmptyState } from '@/components/ui/EmptyState';
import { clientsService } from '@/services/clients.service';
import { casesService } from '@/services/cases.service';
import { formatReadableDate } from '@/utils/date';
import { colors, spacing, typography, radii } from '@/theme';

export default function ClientDetailScreen() {
  const { clientId } = useLocalSearchParams<{ clientId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [deleteVisible, setDeleteVisible] = useState(false);

  const { data: client, isLoading } = useQuery({
    queryKey: ['client', clientId],
    queryFn: () => clientsService.getClientById(clientId as string),
    enabled: Boolean(clientId),
  });

  const { data: associatedCases = [], isLoading: isCasesLoading } = useQuery({
    queryKey: ['client-cases', clientId],
    queryFn: () => casesService.getCasesByClientId(clientId as string),
    enabled: Boolean(clientId),
  });

  const deleteMutation = useMutation({
    mutationFn: () => clientsService.deleteClient(clientId as string),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      if (Platform.OS === 'web') {
        router.back();
      } else {
        Alert.alert('Client Removed', 'The client dossier has been deleted from your directory.', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      }
    },
    onError: (err: Error) => {
      Alert.alert('Unable to Delete Client', err.message);
    },
  });

  if (isLoading) {
    return (
      <ScreenContainer>
        <AppHeader title="Client Dossier" showBack />
        <LoadingState message="Loading authorized client dossier..." />
      </ScreenContainer>
    );
  }

  if (!client) {
    return (
      <ScreenContainer>
        <AppHeader title="Client Dossier" showBack />
        <EmptyState
          title="Client Record Not Found"
          description="The requested client dossier does not exist in your authorized portfolio."
        />
      </ScreenContainer>
    );
  }

  const initials = client.name
    ? client.name
        .split(' ')
        .map((n: string) => n[0])
        .join('')
    : 'CL';

  return (
    <ScreenContainer scrollable>
      <AppHeader
        title={client.name}
        subtitle={`Client File: ${client.id}`}
        showBack
        rightAction={
          <TouchableOpacity
            onPress={() => setDeleteVisible(true)}
            style={{ padding: spacing.xs }}
            accessibilityLabel="Delete Client"
          >
            <Trash2 size={18} color={colors.danger} />
          </TouchableOpacity>
        }
      />

      <AppCard variant="elevated">
        <View style={styles.headerRow}>
          <View style={styles.avatar}>
            <Text style={styles.avatarText}>{initials}</Text>
          </View>
          <View style={styles.infoCol}>
            <Text style={styles.name}>{client.name}</Text>
            <Text style={styles.idText}>{client.id}</Text>
            <StatusBadge
              label={client.status}
              variant={client.status === 'Active' ? 'active' : client.status === 'Lead' ? 'lead' : 'inactive'}
            />
          </View>
        </View>

        <View style={styles.actionsRow}>
          <Button
            title="Call"
            variant="outline"
            size="sm"
            leftIcon={<Phone size={14} color={colors.primary} />}
            onPress={() => Linking.openURL(`tel:${client.phone}`)}
            style={{ flex: 1 }}
          />
          <Button
            title="Email"
            variant="outline"
            size="sm"
            leftIcon={<Mail size={14} color={colors.primary} />}
            onPress={() => Linking.openURL(`mailto:${client.email}`)}
            style={{ flex: 1 }}
          />
        </View>
      </AppCard>

      <AppCard title="Contact Information">
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Email Address</Text>
          <Text style={styles.detailValue}>{client.email}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Phone Number</Text>
          <Text style={styles.detailValue}>{client.phone}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Client Classification</Text>
          <Text style={styles.detailValue}>
            {client.type ? client.type.toUpperCase() : 'INDIVIDUAL'}
          </Text>
        </View>
      </AppCard>

      <AppCard title="Practice Retainer Overview">
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Associated Cases</Text>
          <Text style={styles.detailValue}>{associatedCases.length} Proceedings</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Total Billed</Text>
          <Text style={styles.detailValue}>{client.revenue}</Text>
        </View>
        <View style={styles.detailRow}>
          <Text style={styles.detailLabel}>Last Interaction</Text>
          <Text style={styles.detailValue}>{client.lastDate}</Text>
        </View>
      </AppCard>

      {/* Associated Cases Section */}
      <AppCard title={`Associated Cases (${associatedCases.length})`}>
        {isCasesLoading ? (
          <View style={styles.casesLoadingBox}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.casesLoadingText}>Loading linked proceedings...</Text>
          </View>
        ) : associatedCases.length === 0 ? (
          <View style={styles.casesEmptyBox}>
            <Briefcase size={24} color={colors.textTertiary} />
            <Text style={styles.casesEmptyText}>No cases linked to this client yet.</Text>
          </View>
        ) : (
          <View style={styles.casesList}>
            {associatedCases.map((c) => {
              const readableHearing =
                c.hearing && c.hearing !== 'None' ? formatReadableDate(c.hearing) : '';
              const statusLabel = c.status ? c.status.toUpperCase() : 'ACTIVE';
              const statusVariant =
                c.status === 'disposed' || c.status === 'archived'
                  ? 'inactive'
                  : c.urgent
                  ? 'urgent'
                  : 'active';

              return (
                <TouchableOpacity
                  key={c.id}
                  testID={`associated-case-${c.id}`}
                  style={styles.associatedCaseCard}
                  activeOpacity={0.75}
                  onPress={() => router.push(`/cases/${encodeURIComponent(c.id)}`)}
                >
                  <View style={styles.associatedCaseTop}>
                    <Text style={styles.associatedCaseNumber} numberOfLines={1}>
                      {c.number}
                    </Text>
                    <View style={styles.associatedCaseTopRight}>
                      <StatusBadge label={statusLabel} variant={statusVariant} />
                      <ChevronRight size={16} color={colors.textTertiary} />
                    </View>
                  </View>

                  <Text style={styles.associatedCaseTitle} numberOfLines={2}>
                    {c.title}
                  </Text>

                  <View style={styles.associatedCaseMetaRow}>
                    <Building size={13} color={colors.textSecondary} />
                    <Text style={styles.associatedCaseMetaText} numberOfLines={1}>
                      {c.court}
                    </Text>
                  </View>

                  {c.judge ? (
                    <View style={styles.associatedCaseMetaRow}>
                      <User size={13} color={colors.textSecondary} />
                      <Text style={styles.associatedCaseMetaText} numberOfLines={1}>
                        {c.judge}
                      </Text>
                    </View>
                  ) : null}

                  {readableHearing ? (
                    <View style={styles.associatedCaseMetaRow}>
                      <Calendar size={13} color={c.urgent ? colors.danger : colors.primary} />
                      <Text
                        style={[
                          styles.associatedCaseMetaText,
                          { color: c.urgent ? colors.danger : colors.primary, fontWeight: '600' },
                        ]}
                      >
                        Next Hearing: {readableHearing}
                      </Text>
                    </View>
                  ) : null}
                </TouchableOpacity>
              );
            })}
          </View>
        )}
      </AppCard>

      <ConfirmDialog
        visible={deleteVisible}
        title="Delete Client Record"
        message={`Are you sure you want to delete ${client.name}? This will remove the client dossier from your firm records.`}
        confirmText={deleteMutation.isPending ? 'Deleting...' : 'Delete Client'}
        cancelText="Cancel"
        isDestructive
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteVisible(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.base,
  },
  avatar: {
    width: 56,
    height: 56,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.md,
  },
  avatarText: {
    fontSize: 20,
    fontFamily: typography.fontBold,
    color: colors.white,
  },
  infoCol: {
    flex: 1,
    gap: 4,
  },
  name: {
    fontSize: 18,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  idText: {
    fontSize: 12,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: spacing.base,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  detailLabel: {
    fontSize: 14,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
  },
  detailValue: {
    fontSize: 14,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  casesLoadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg,
    gap: spacing.sm,
  },
  casesLoadingText: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  casesEmptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg,
    gap: spacing.xs,
  },
  casesEmptyText: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  casesList: {
    gap: spacing.sm,
  },
  associatedCaseCard: {
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  associatedCaseTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 4,
  },
  associatedCaseNumber: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
    flex: 1,
    marginRight: spacing.xs,
  },
  associatedCaseTopRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  associatedCaseTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 6,
  },
  associatedCaseMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 3,
  },
  associatedCaseMetaText: {
    fontSize: 13,
    color: colors.textSecondary,
    flex: 1,
  },
});
