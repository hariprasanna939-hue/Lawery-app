import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Platform,
  ActivityIndicator,
  Modal,
  TextInput,
  ScrollView,
  KeyboardAvoidingView,
  useWindowDimensions,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import {
  FileText,
  Calendar,
  Building,
  User,
  Shield,
  Trash2,
  Upload,
  Eye,
  Share2,
  File,
  Image as ImageIcon,
  CheckCircle2,
  AlertCircle,
  Clock,
  X,
  Check,
  Lock,
  Phone,
  Mail,
  ExternalLink,
  Edit3,
  UserX,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppCard } from '@/components/ui/AppCard';
import { StatusBadge } from '@/components/ui/StatusBadge';
import { Button } from '@/components/ui/Button';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { IPhoneTimeWheelPicker } from '@/components/ui/IPhoneTimeWheelPicker';
import { ClientSelector } from '@/components/ui/ClientSelector';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { casesService } from '@/services/cases.service';
import { clientsService } from '@/services/clients.service';
import { documentsService } from '@/services/documents.service';
import { ClientRecord, DocumentRecord, DocumentVerificationStatus } from '@/types';
import { colors, spacing, typography, radii, shadows } from '@/theme';
import {
  formatReadableDate,
  parseHearingDateToIso,
  hearingIsoToLocalDate,
} from '@/utils/date';

export default function CaseDetailScreen() {
  const { caseId } = useLocalSearchParams<{ caseId: string }>();
  const router = useRouter();
  const queryClient = useQueryClient();
  const { height: windowHeight } = useWindowDimensions();
  const [deleteVisible, setDeleteVisible] = useState(false);
  const [rescheduleModalVisible, setRescheduleModalVisible] = useState(false);
  const [editHearingDate, setEditHearingDate] = useState('');
  const [editHearingTime, setEditHearingTime] = useState('10:00 AM');
  const [editUrgent, setEditUrgent] = useState(false);
  const [editPersonalNotes, setEditPersonalNotes] = useState('');
  const [notesInputHeight, setNotesInputHeight] = useState(88);
  const [dateError, setDateError] = useState('');
  const [docToDelete, setDocToDelete] = useState<DocumentRecord | null>(null);
  const [docToVerify, setDocToVerify] = useState<DocumentRecord | null>(null);
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<'view' | 'download' | 'delete' | null>(null);
  const [clientPickerVisible, setClientPickerVisible] = useState(false);
  const [pendingClientChange, setPendingClientChange] = useState<ClientRecord | null>(null);
  const [confirmRemoveClient, setConfirmRemoveClient] = useState(false);

  const updateHearingMutation = useMutation({
    mutationFn: async (payload: {
      hearing: string;
      hearingTime: string;
      urgent?: boolean;
      personalNotes?: string;
    }) => {
      return casesService.updateCase(caseId || '', payload);
    },
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['case-detail', caseId] });
      queryClient.invalidateQueries({ queryKey: ['cases'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      if (caseItem?.clientId) {
        queryClient.invalidateQueries({ queryKey: ['client-cases', caseItem.clientId] });
      }
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-agenda'] });
      setRescheduleModalVisible(false);
      setDateError('');
      if (updated.hearing) {
        Alert.alert(
          'Hearing Rescheduled',
          `Hearing scheduled for ${formatReadableDate(updated.hearing)} at ${updated.hearingTime || '10:00 AM'}. Calendar and reminders updated.`
        );
      } else {
        Alert.alert('Hearing Cleared', 'Hearing date removed from docket and reminder notifications canceled.');
      }
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Failed to update hearing schedule.';
      Alert.alert('Update Failed', msg);
    },
  });

  const handleSaveSchedule = () => {
    const rawDate = editHearingDate.trim();
    if (!rawDate) {
      setDateError('Please select a hearing date.');
      return;
    }
    const isoDate = parseHearingDateToIso(rawDate);
    if (!isoDate) {
      setDateError('Please select a valid date.');
      return;
    }
    const parsedDate = hearingIsoToLocalDate(isoDate);
    const now = new Date();
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    if (parsedDate && parsedDate.getTime() < today.getTime()) {
      setDateError('Past dates are not allowed. Select today or a future date.');
      return;
    }

    setDateError('');
    updateHearingMutation.mutate({
      hearing: isoDate,
      hearingTime: editHearingTime.trim() || '10:00 AM',
      urgent: editUrgent,
      personalNotes: editPersonalNotes.trim(),
    });
  };

  const {
    data: caseItem,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ['case-detail', caseId],
    queryFn: () => casesService.getCaseById(caseId || ''),
  });

  const {
    data: caseDocuments = [],
    isLoading: isDocsLoading,
  } = useQuery({
    queryKey: ['case-documents', caseId],
    queryFn: () => documentsService.getDocumentsByCase(caseId || ''),
    enabled: Boolean(caseId),
  });

  const {
    data: linkedClient,
    isLoading: isClientLoading,
  } = useQuery({
    queryKey: ['client', caseItem?.clientId],
    queryFn: () => clientsService.getClientById(caseItem!.clientId!),
    enabled: Boolean(caseItem?.clientId),
  });

  const updateCaseClientMutation = useMutation({
    mutationFn: (newClientId: string | null) =>
      casesService.updateCaseClient(caseId || '', newClientId),
    onSuccess: (_updated, newClientId) => {
      const oldClientId = caseItem?.clientId;
      queryClient.invalidateQueries({ queryKey: ['case-detail', caseId] });
      queryClient.invalidateQueries({ queryKey: ['cases'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      if (oldClientId) {
        queryClient.invalidateQueries({ queryKey: ['client-cases', oldClientId] });
      }
      if (newClientId) {
        queryClient.invalidateQueries({ queryKey: ['client-cases', newClientId] });
      }
      setPendingClientChange(null);
      setConfirmRemoveClient(false);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Unable to update client association.';
      Alert.alert('Client Update Failed', msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => casesService.deleteCase(caseId || ''),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cases'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      if (caseItem?.clientId) {
        queryClient.invalidateQueries({ queryKey: ['client-cases', caseItem.clientId] });
      }
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      if (Platform.OS === 'web') {
        router.back();
      } else {
        Alert.alert('Case Deleted', 'The case has been removed from practice records.', [
          { text: 'OK', onPress: () => router.back() },
        ]);
      }
    },
  });

  const updateStatusMutation = useMutation({
    mutationFn: (newStatus: 'active' | 'disposed') =>
      casesService.updateCase(caseId || '', { status: newStatus }),
    onSuccess: (updated) => {
      queryClient.invalidateQueries({ queryKey: ['case-detail', caseId] });
      queryClient.invalidateQueries({ queryKey: ['cases'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      if (caseItem?.clientId) {
        queryClient.invalidateQueries({ queryKey: ['client-cases', caseItem.clientId] });
      }
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      Alert.alert('Status Updated', `Case marked as ${updated.status?.toUpperCase()}.`);
    },
    onError: (err: Error) => {
      Alert.alert('Status Update Failed', err.message);
    },
  });

  const uploadDocMutation = useMutation({
    mutationFn: async (file: {
      uri: string;
      name: string;
      size?: number;
      mimeType?: string;
    }) => {
      return documentsService.uploadDocument({
        uri: file.uri,
        name: file.name,
        fileSize: file.size,
        mimeType: file.mimeType,
        caseId: caseItem?.id,
        caseNumber: caseItem?.number,
        clientName: caseItem?.parties?.petitioner || 'Counsel Client',
        category: 'Legal Filing',
      });
    },
    onSuccess: (newDoc) => {
      queryClient.invalidateQueries({ queryKey: ['case-documents', caseId] });
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      Alert.alert('Document Uploaded', `"${newDoc.name}" has been linked exclusively to ${caseItem?.number}.`);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Failed to upload document.';
      Alert.alert('Upload Failed', msg);
    },
  });

  const deleteDocMutation = useMutation({
    mutationFn: async (docId: string) => {
      return documentsService.deleteDocument(docId);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['case-documents', caseId] });
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      setDocToDelete(null);
      Alert.alert('Document Removed', 'The document has been removed from this case dossier.');
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Failed to delete document.';
      Alert.alert('Deletion Failed', msg);
    },
  });

  const updateDocStatusMutation = useMutation({
    mutationFn: async ({
      docId,
      status,
    }: {
      docId: string;
      status: DocumentVerificationStatus;
    }) => {
      return documentsService.updateVerificationStatus(docId, status);
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['case-documents', caseId] });
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      setDocToVerify(null);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Could not update document verification status.';
      Alert.alert('Status Update Failed', msg);
    },
  });

  const handlePickDocument = async () => {
    try {
      const result = await DocumentPicker.getDocumentAsync({
        type: [
          'application/pdf',
          'application/msword',
          'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
          'image/*',
        ],
        copyToCacheDirectory: true,
      });

      if (!result.canceled && result.assets && result.assets.length > 0) {
        const file = result.assets[0];
        uploadDocMutation.mutate({
          uri: file.uri,
          name: file.name,
          size: file.size ?? undefined,
          mimeType: file.mimeType ?? undefined,
        });
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not select document.';
      Alert.alert('File Selection Error', msg);
    }
  };

  const handleViewDoc = async (docItem: DocumentRecord) => {
    if (actionLoadingId) return;
    setActionLoadingId(docItem.id);
    setActionType('view');
    try {
      await documentsService.viewDocument(docItem);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not open document viewer.';
      Alert.alert('Unable to Open Document', msg);
    } finally {
      setActionLoadingId(null);
      setActionType(null);
    }
  };

  const handleDownloadAndShare = async (docItem: DocumentRecord) => {
    if (actionLoadingId) return;
    setActionLoadingId(docItem.id);
    setActionType('download');
    try {
      const res = await documentsService.downloadAndShareDocument(docItem);
      if (Platform.OS === 'web') {
        Alert.alert('Download Initiated', res.message);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not download or share document.';
      Alert.alert('Download / Share Failed', msg);
    } finally {
      setActionLoadingId(null);
      setActionType(null);
    }
  };

  const getDocIcon = (type: string) => {
    const t = type.toUpperCase();
    if (t === 'PDF') {
      return <FileText size={18} color={colors.primary} />;
    }
    if (['JPG', 'JPEG', 'PNG'].includes(t)) {
      return <ImageIcon size={18} color={colors.warning} />;
    }
    return <File size={18} color={colors.info} />;
  };

  if (isLoading) {
    return (
      <ScreenContainer>
        <LoadingState message="Loading case dossier..." />
      </ScreenContainer>
    );
  }

  if (isError || !caseItem) {
    return (
      <ScreenContainer>
        <ErrorState
          title="Case Not Found"
          message={error?.message || 'Could not locate case file records.'}
          onRetry={() => refetch()}
        />
      </ScreenContainer>
    );
  }

  return (
    <ScreenContainer scrollable>
      <AppHeader
        title={caseItem.number}
        subtitle="Case Proceedings Dossier"
        showBack
        rightAction={
          <TouchableOpacity
            onPress={() => setDeleteVisible(true)}
            style={styles.headerDeleteBtn}
            accessibilityLabel="Delete Case"
          >
            <Trash2 size={18} color={colors.danger} />
          </TouchableOpacity>
        }
      />

      {/* Hero Case Summary Card (Reference Image 2 Detail Hero) */}
      <AppCard variant="hero" style={{ marginBottom: spacing.md }}>
        <View style={styles.headerRow}>
          <Text
            style={[
              styles.caseTitle,
              { color: colors.textInverse, fontSize: typography.sizes.headingSm, lineHeight: 26 },
            ]}
          >
            {caseItem.title}
          </Text>
          {caseItem.urgent ? (
            <StatusBadge label="Urgent" variant="urgent" showDot />
          ) : (
            <StatusBadge
              label={caseItem.status ? caseItem.status.toUpperCase() : 'ACTIVE'}
              variant="active"
              showDot
            />
          )}
        </View>
        <Text style={[styles.caseType, { color: colors.lavenderSoft, marginTop: 4 }]}>
          {caseItem.type} · {caseItem.court}
        </Text>
      </AppCard>

      {/* 3-Column Compact Summary Tiles */}
      <View
        style={{
          flexDirection: 'row',
          gap: spacing.sm,
          marginBottom: spacing.md,
        }}
      >
        <View
          style={{
            flex: 1,
            backgroundColor: colors.card,
            borderRadius: radii.lg,
            borderWidth: 1,
            borderColor: colors.border,
            padding: spacing.md,
            alignItems: 'center',
            ...shadows.sm,
          }}
        >
          <Calendar size={16} color={colors.primaryDark} />
          <Text
            style={{
              fontSize: typography.sizes.bodySm,
              fontWeight: typography.weights.bold,
              color: colors.textPrimary,
              marginTop: 6,
            }}
            numberOfLines={1}
          >
            {caseItem.hearing && caseItem.hearing !== 'None'
              ? formatReadableDate(caseItem.hearing)
              : 'Unset'}
          </Text>
          <Text style={{ fontSize: typography.sizes.micro, color: colors.textSecondary, marginTop: 2 }}>
            Next Hearing
          </Text>
        </View>

        <View
          style={{
            flex: 1,
            backgroundColor: colors.card,
            borderRadius: radii.lg,
            borderWidth: 1,
            borderColor: colors.border,
            padding: spacing.md,
            alignItems: 'center',
            ...shadows.sm,
          }}
        >
          <FileText size={16} color={colors.primaryDark} />
          <Text
            style={{
              fontSize: typography.sizes.bodySm,
              fontWeight: typography.weights.bold,
              color: colors.textPrimary,
              marginTop: 6,
            }}
            numberOfLines={1}
          >
            {caseDocuments.length}
          </Text>
          <Text style={{ fontSize: typography.sizes.micro, color: colors.textSecondary, marginTop: 2 }}>
            Documents
          </Text>
        </View>

        <View
          style={{
            flex: 1,
            backgroundColor: colors.card,
            borderRadius: radii.lg,
            borderWidth: 1,
            borderColor: colors.border,
            padding: spacing.md,
            alignItems: 'center',
            ...shadows.sm,
          }}
        >
          <Shield size={16} color={colors.primaryDark} />
          <Text
            style={{
              fontSize: typography.sizes.bodySm,
              fontWeight: typography.weights.bold,
              color: colors.textPrimary,
              marginTop: 6,
            }}
            numberOfLines={1}
          >
            {caseItem.status ? caseItem.status.toUpperCase() : 'ACTIVE'}
          </Text>
          <Text style={{ fontSize: typography.sizes.micro, color: colors.textSecondary, marginTop: 2 }}>
            Stage
          </Text>
        </View>
      </View>

      {/* Court & Hearing Schedule */}
      <AppCard title="Court Schedule">
        <View style={styles.grid}>
          <View style={styles.gridCol}>
            <View style={styles.iconRow}>
              <Building size={14} color={colors.textSecondary} />
              <Text style={styles.label}>Court</Text>
            </View>
            <Text style={styles.value}>{caseItem.court}</Text>
          </View>
          <View style={styles.gridCol}>
            <View style={styles.iconRow}>
              <User size={14} color={colors.textSecondary} />
              <Text style={styles.label}>Presiding Judge</Text>
            </View>
            <Text style={styles.value}>{caseItem.judge}</Text>
          </View>
        </View>

        <View style={[styles.grid, { marginTop: spacing.md }]}>
          <View style={styles.gridCol}>
            <View style={styles.iconRow}>
              <Calendar size={14} color={caseItem.urgent ? colors.danger : colors.textSecondary} />
              <Text style={styles.label}>Next Hearing</Text>
            </View>
            <Text
              style={[
                styles.value,
                caseItem.urgent && styles.urgentText,
              ]}
            >
              {caseItem.hearing && caseItem.hearing !== 'None'
                ? formatReadableDate(caseItem.hearing)
                : 'None'}
              {caseItem.hearing && caseItem.hearing !== 'None' ? ` · ${caseItem.hearingTime || '10:00 AM'}` : ''}
            </Text>
          </View>
          <View style={styles.gridCol}>
            <View style={styles.iconRow}>
              <Shield size={14} color={colors.textSecondary} />
              <Text style={styles.label}>Status</Text>
            </View>
            <Text style={styles.value}>
              {caseItem.status ? caseItem.status.toUpperCase() : 'ACTIVE'}
            </Text>
          </View>
        </View>

        {caseItem.personalNotes ? (
          <View style={styles.dossierNotesBox}>
            <View style={styles.iconRow}>
              <Lock size={12} color={colors.primary} />
              <Text style={styles.dossierNotesLabel}>Advocate's Private Notes</Text>
            </View>
            <Text style={styles.dossierNotesText}>{caseItem.personalNotes}</Text>
          </View>
        ) : null}

        <TouchableOpacity
          style={styles.rescheduleActionBtn}
          onPress={() => {
            const initialDate = caseItem.hearing && caseItem.hearing !== 'None'
              ? (parseHearingDateToIso(caseItem.hearing) || caseItem.hearing)
              : '';
            setEditHearingDate(initialDate);
            setEditHearingTime(caseItem.hearingTime || '10:00 AM');
            setEditUrgent(Boolean(caseItem.urgent));
            setEditPersonalNotes(caseItem.personalNotes || '');
            setDateError('');
            setRescheduleModalVisible(true);
          }}
          activeOpacity={0.8}
        >
          <Calendar size={14} color={colors.primary} style={{ marginRight: 6 }} />
          <Text style={styles.rescheduleActionBtnText}>
            {caseItem.hearing && caseItem.hearing !== 'None'
              ? 'Reschedule / Edit Hearing'
              : '+ Schedule Hearing Date'}
          </Text>
        </TouchableOpacity>
      </AppCard>

      {/* Client Information Card */}
      <AppCard title="Client Information">
        {caseItem.clientId ? (
          isClientLoading ? (
            <View style={styles.clientLoadingRow}>
              <ActivityIndicator size="small" color={colors.primary} />
              <Text style={styles.clientLoadingText}>Loading client details...</Text>
            </View>
          ) : (
            <View>
              <Text style={styles.clientNameHeading}>
                {linkedClient?.name || caseItem.clientName || 'Client record unavailable'}
              </Text>

              {!linkedClient ? (
                <Text style={styles.clientMissingNote}>
                  This client record is no longer in your directory. You can reassign or remove the link below.
                </Text>
              ) : null}

              {(linkedClient?.phone || caseItem.clientPhone) ? (
                <View style={styles.clientMetaRow}>
                  <Phone size={14} color={colors.textSecondary} />
                  <Text style={styles.clientMetaValue}>
                    {linkedClient?.phone || caseItem.clientPhone}
                  </Text>
                </View>
              ) : null}

              {linkedClient?.email ? (
                <View style={styles.clientMetaRow}>
                  <Mail size={14} color={colors.textSecondary} />
                  <Text style={styles.clientMetaValue}>{linkedClient.email}</Text>
                </View>
              ) : null}

              <View style={styles.clientActionsRow}>
                {linkedClient ? (
                  <Button
                    title="View Client"
                    variant="outline"
                    size="sm"
                    leftIcon={<ExternalLink size={14} color={colors.primary} />}
                    onPress={() => router.push(`/clients/${encodeURIComponent(linkedClient.id)}`)}
                    style={{ flex: 1 }}
                  />
                ) : null}
                <Button
                  title="Change Client"
                  variant="outline"
                  size="sm"
                  leftIcon={<Edit3 size={14} color={colors.primary} />}
                  onPress={() => setClientPickerVisible(true)}
                  style={{ flex: 1 }}
                />
                <TouchableOpacity
                  style={styles.removeClientBtn}
                  onPress={() => setConfirmRemoveClient(true)}
                  accessibilityLabel="Remove client association"
                >
                  <UserX size={16} color={colors.danger} />
                </TouchableOpacity>
              </View>
            </View>
          )
        ) : (
          <View style={styles.unassignedClientBox}>
            <Text style={styles.unassignedClientText}>No client assigned</Text>
            <Button
              title="Edit Client"
              variant="outline"
              size="sm"
              leftIcon={<Edit3 size={14} color={colors.primary} />}
              onPress={() => setClientPickerVisible(true)}
            />
          </View>
        )}
      </AppCard>

      {/* Parties Involved */}
      <AppCard title="Parties & Counsel">
        <View style={styles.partyItem}>
          <Text style={styles.partyRole}>Petitioner / Appellant</Text>
          <Text style={styles.partyName}>
            {caseItem.parties?.petitioner || 'Arjun Singh & Associates'}
          </Text>
        </View>
        <View style={[styles.partyItem, { marginTop: spacing.md }]}>
          <Text style={styles.partyRole}>Respondent</Text>
          <Text style={styles.partyName}>
            {caseItem.parties?.respondent || 'Global Logistics Ltd.'}
          </Text>
        </View>
      </AppCard>

      {/* Case-Specific Documents Section */}
      <AppCard
        title="Case Documents"
        subtitle={`Attached filings for ${caseItem.number}`}
      >
        <View style={styles.docHeaderActions}>
          <Button
            title="Upload Document"
            size="sm"
            isLoading={uploadDocMutation.isPending}
            disabled={uploadDocMutation.isPending}
            leftIcon={<Upload size={14} color={colors.primaryForeground} />}
            onPress={handlePickDocument}
          />
        </View>

        {isDocsLoading ? (
          <View style={styles.docsLoadingBox}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.docsLoadingText}>Loading case documents...</Text>
          </View>
        ) : caseDocuments.length === 0 ? (
          <View style={styles.docsEmptyBox}>
            <FileText size={32} color={colors.textTertiary} style={{ marginBottom: spacing.xs }} />
            <Text style={styles.docsEmptyTitle}>No Documents Attached</Text>
            <Text style={styles.docsEmptySubtitle}>
              Upload petitions, affidavits, summons, or evidence specific to this case matter.
            </Text>
          </View>
        ) : (
          <View style={styles.docsList}>
            {caseDocuments.map((docItem) => {
              const isItemBusy = actionLoadingId === docItem.id;
              return (
                <View key={docItem.id} style={styles.docRow}>
                  <View style={styles.docIconWrapper}>
                    {getDocIcon(docItem.type)}
                  </View>
                  <View style={styles.docInfoCol}>
                    <Text style={styles.docName} numberOfLines={1} ellipsizeMode="middle">
                      {docItem.name}
                    </Text>
                    <Text style={styles.docMeta}>
                      {docItem.type} · {docItem.size} · {docItem.date}
                    </Text>

                    {/* Verification Status Control */}
                    <TouchableOpacity
                      activeOpacity={0.7}
                      onPress={() => setDocToVerify(docItem)}
                      style={[
                        styles.statusPill,
                        docItem.verificationStatus === 'Verified' && styles.statusPillVerified,
                        docItem.verificationStatus === 'Needs rectification' && styles.statusPillRectify,
                      ]}
                      accessibilityRole="button"
                      accessibilityLabel={`Verification status: ${docItem.verificationStatus || 'Not reviewed'}. Tap to change.`}
                    >
                      {docItem.verificationStatus === 'Verified' ? (
                        <CheckCircle2 size={12} color={colors.success} />
                      ) : docItem.verificationStatus === 'Needs rectification' ? (
                        <AlertCircle size={12} color={colors.warning} />
                      ) : (
                        <Clock size={12} color={colors.textTertiary} />
                      )}
                      <Text
                        style={[
                          styles.statusPillText,
                          docItem.verificationStatus === 'Verified' && styles.statusTextVerified,
                          docItem.verificationStatus === 'Needs rectification' && styles.statusTextRectify,
                        ]}
                      >
                        {docItem.verificationStatus || 'Not reviewed'}
                      </Text>
                    </TouchableOpacity>
                  </View>
                  <View style={styles.docActionsCol}>
                    {/* View Button */}
                    <TouchableOpacity
                      onPress={() => handleViewDoc(docItem)}
                      disabled={isItemBusy}
                      style={styles.actionIconBtn}
                      accessibilityLabel={`View ${docItem.name}`}
                    >
                      {isItemBusy && actionType === 'view' ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                      ) : (
                        <Eye size={17} color={colors.primary} />
                      )}
                    </TouchableOpacity>

                    {/* Download / Share Button */}
                    <TouchableOpacity
                      onPress={() => handleDownloadAndShare(docItem)}
                      disabled={isItemBusy}
                      style={styles.actionIconBtn}
                      accessibilityLabel={`Download or share ${docItem.name}`}
                    >
                      {isItemBusy && actionType === 'download' ? (
                        <ActivityIndicator size="small" color={colors.primary} />
                      ) : (
                        <Share2 size={17} color={colors.textSecondary} />
                      )}
                    </TouchableOpacity>

                    {/* Delete Button */}
                    <TouchableOpacity
                      onPress={() => setDocToDelete(docItem)}
                      disabled={isItemBusy}
                      style={styles.actionIconBtn}
                      accessibilityLabel={`Delete ${docItem.name}`}
                    >
                      <Trash2 size={17} color={colors.danger} />
                    </TouchableOpacity>
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </AppCard>

      {/* Case Management Actions */}
      <View style={styles.actionButtons}>
        <Button
          title={caseItem.status === 'disposed' ? 'Reopen Case' : 'Mark Disposed'}
          variant="outline"
          isLoading={updateStatusMutation.isPending}
          disabled={updateStatusMutation.isPending}
          onPress={() =>
            updateStatusMutation.mutate(caseItem.status === 'disposed' ? 'active' : 'disposed')
          }
          style={{ flex: 1 }}
        />
      </View>

      {/* Confirmation Dialog for Case Deletion */}
      <ConfirmDialog
        visible={deleteVisible}
        title="Delete Case Proceeding"
        message={`Are you sure you want to delete ${caseItem.number}? All linked hearings and notes will be unindexed.`}
        confirmText={deleteMutation.isPending ? 'Deleting...' : 'Delete Case'}
        cancelText="Cancel"
        isDestructive
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => setDeleteVisible(false)}
      />

      {/* Confirmation Dialog for Document Deletion */}
      <ConfirmDialog
        visible={Boolean(docToDelete)}
        title="Delete Case Document"
        message={`Are you sure you want to delete "${docToDelete?.name}"? It will be removed from ${caseItem.number} and cannot be recovered.`}
        confirmText={deleteDocMutation.isPending ? 'Deleting...' : 'Delete Document'}
        cancelText="Cancel"
        isDestructive
        onConfirm={() => {
          if (docToDelete) {
            deleteDocMutation.mutate(docToDelete.id);
          }
        }}
        onCancel={() => setDocToDelete(null)}
      />

      {/* Document Verification Status Selector Modal */}
      <Modal
        visible={Boolean(docToVerify)}
        transparent
        animationType="fade"
        onRequestClose={() => setDocToVerify(null)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setDocToVerify(null)}
        >
          <View
            style={styles.modalContent}
            onStartShouldSetResponder={() => true}
          >
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Document Verification</Text>
              <TouchableOpacity
                onPress={() => setDocToVerify(null)}
                style={{ padding: spacing.xs }}
                accessibilityLabel="Close verification modal"
              >
                <X size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.modalDocName} numberOfLines={1} ellipsizeMode="middle">
              {docToVerify?.name}
            </Text>
            <Text style={styles.modalSubtitle}>
              Select the compliance and verification status for this court document:
            </Text>

            <TouchableOpacity
              style={[
                styles.statusOption,
                docToVerify?.verificationStatus === 'Verified' && styles.statusOptionSelected,
              ]}
              disabled={updateDocStatusMutation.isPending}
              onPress={() => {
                if (docToVerify) {
                  updateDocStatusMutation.mutate({
                    docId: docToVerify.id,
                    status: 'Verified',
                  });
                }
              }}
            >
              <CheckCircle2 size={20} color={colors.success} />
              <View style={{ flex: 1 }}>
                <Text style={styles.statusOptionTitle}>Verified</Text>
                <Text style={styles.statusOptionDesc}>
                  Document is verified, legally valid, and ready for court presentation.
                </Text>
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.statusOption,
                docToVerify?.verificationStatus === 'Needs rectification' && styles.statusOptionSelected,
              ]}
              disabled={updateDocStatusMutation.isPending}
              onPress={() => {
                if (docToVerify) {
                  updateDocStatusMutation.mutate({
                    docId: docToVerify.id,
                    status: 'Needs rectification',
                  });
                }
              }}
            >
              <AlertCircle size={20} color={colors.warning} />
              <View style={{ flex: 1 }}>
                <Text style={styles.statusOptionTitle}>Needs rectification</Text>
                <Text style={styles.statusOptionDesc}>
                  Filing defect detected. Requires counsel correction, amendment, or re-signing.
                </Text>
              </View>
            </TouchableOpacity>

            {updateDocStatusMutation.isPending && (
              <View style={styles.modalSavingRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.modalSavingText}>Saving status to Cloud Firestore...</Text>
              </View>
            )}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Reschedule / Edit Hearing Modal */}
      <Modal
        visible={rescheduleModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRescheduleModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.modalOverlay}
        >
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setRescheduleModalVisible(false)}
          />
          <View
            style={[
              styles.rescheduleModalContent,
              { maxHeight: Math.max(360, Math.round(windowHeight * 0.86)) },
            ]}
            onStartShouldSetResponder={() => true}
          >
            <View style={styles.modalHeader}>
              <View style={{ flex: 1, paddingRight: spacing.sm }}>
                <Text style={styles.modalTitle}>Reschedule Hearing</Text>
                <Text style={styles.rescheduleCaseName} numberOfLines={1}>
                  {caseItem.number} — {caseItem.title}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setRescheduleModalVisible(false)}
                style={{ padding: spacing.xs }}
                accessibilityLabel="Close reschedule modal"
              >
                <X size={20} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.rescheduleScrollContent}
              keyboardShouldPersistTaps="handled"
            >
              {/* 1. Hearing Date Picker */}
              <DatePickerField
                label="Hearing Date"
                value={editHearingDate}
                onChange={(newIso) => {
                  setEditHearingDate(newIso);
                  setDateError('');
                }}
                error={dateError}
              />

              {/* Quick Date Presets */}
              <View style={styles.quickDateRow}>
                {['Today', 'Tomorrow', 'In 1 Week', 'In 2 Weeks'].map((preset) => (
                  <TouchableOpacity
                    key={preset}
                    style={styles.quickDateChip}
                    onPress={() => {
                      const now = new Date();
                      if (preset === 'Today') {
                        setEditHearingDate(
                          `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
                        );
                      } else if (preset === 'Tomorrow') {
                        const tm = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
                        setEditHearingDate(
                          `${tm.getFullYear()}-${String(tm.getMonth() + 1).padStart(2, '0')}-${String(tm.getDate()).padStart(2, '0')}`
                        );
                      } else if (preset === 'In 1 Week') {
                        const nextWk = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
                        setEditHearingDate(
                          `${nextWk.getFullYear()}-${String(nextWk.getMonth() + 1).padStart(2, '0')}-${String(nextWk.getDate()).padStart(2, '0')}`
                        );
                      } else {
                        const next2Wk = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 14);
                        setEditHearingDate(
                          `${next2Wk.getFullYear()}-${String(next2Wk.getMonth() + 1).padStart(2, '0')}-${String(next2Wk.getDate()).padStart(2, '0')}`
                        );
                      }
                      setDateError('');
                    }}
                  >
                    <Text style={styles.quickDateText}>+{preset}</Text>
                  </TouchableOpacity>
                ))}
              </View>

              {/* 2. iPhone-Style Scrolling Time Picker */}
              <View style={{ marginTop: spacing.xs }}>
                <IPhoneTimeWheelPicker
                  label="Hearing Time"
                  value={editHearingTime}
                  onChange={setEditHearingTime}
                  showPresets
                />
              </View>

              {/* 3. Personal Hearing Notes Box */}
              <View style={styles.notesSection}>
                <View style={styles.notesHeaderRow}>
                  <View style={styles.notesTitleWithIcon}>
                    <Lock size={12} color={colors.primary} />
                    <Text style={styles.notesLabel}>Personal Notes</Text>
                  </View>
                  <View style={styles.confidentialBadge}>
                    <Text style={styles.confidentialBadgeText}>Advocate Only</Text>
                  </View>
                </View>

                <TextInput
                  style={[styles.notesInput, { minHeight: 84, height: notesInputHeight }]}
                  placeholder="Write your notes here..."
                  placeholderTextColor={colors.textTertiary}
                  multiline
                  maxLength={500}
                  value={editPersonalNotes}
                  onChangeText={setEditPersonalNotes}
                  onContentSizeChange={(e) => {
                    const h = e.nativeEvent.contentSize.height;
                    setNotesInputHeight(Math.min(180, Math.max(84, h + 16)));
                  }}
                  textAlignVertical="top"
                />

                <View style={styles.notesFooterRow}>
                  <Text style={styles.notesDisclaimerText}>
                    Strictly confidential advocate notes. Never dispatched via WhatsApp or notifications.
                  </Text>
                  <Text style={styles.characterCountText}>
                    {editPersonalNotes.length} / 500
                  </Text>
                </View>
              </View>

              {/* Priority Checkbox */}
              <TouchableOpacity
                style={styles.checkboxRow}
                onPress={() => setEditUrgent(!editUrgent)}
                activeOpacity={0.8}
              >
                <View style={[styles.checkbox, editUrgent && styles.checkboxActive]}>
                  {editUrgent && <Check size={14} color="#FFFFFF" />}
                </View>
                <Text style={styles.checkboxLabel}>Mark as Urgent / Priority Hearing</Text>
              </TouchableOpacity>

              {/* Modal Action Buttons */}
              <View style={styles.modalActionButtons}>
                <Button
                  title="Cancel"
                  variant="outline"
                  size="md"
                  disabled={updateHearingMutation.isPending}
                  onPress={() => setRescheduleModalVisible(false)}
                  style={{ flex: 1 }}
                />
                <Button
                  title={updateHearingMutation.isPending ? 'Saving...' : 'Save Changes'}
                  variant="primary"
                  size="md"
                  isLoading={updateHearingMutation.isPending}
                  disabled={updateHearingMutation.isPending}
                  onPress={handleSaveSchedule}
                  style={{ flex: 1 }}
                />
              </View>

              {caseItem.hearing && caseItem.hearing !== 'None' && (
                <TouchableOpacity
                  onPress={() => {
                    Alert.alert(
                      'Clear Scheduled Hearing',
                      'Are you sure you want to remove this scheduled hearing? Reminder notifications will be canceled.',
                      [
                        { text: 'Keep Hearing', style: 'cancel' },
                        {
                          text: 'Clear Hearing',
                          style: 'destructive',
                          onPress: () => {
                            updateHearingMutation.mutate({
                              hearing: '',
                              hearingTime: '',
                              urgent: false,
                              personalNotes: '',
                            });
                          },
                        },
                      ]
                    );
                  }}
                  style={styles.clearHearingBtn}
                  activeOpacity={0.7}
                >
                  <Text style={styles.clearHearingBtnText}>Clear Scheduled Hearing</Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>
      <ClientSelector
        selectedClient={linkedClient || null}
        inlineField={false}
        modalVisible={clientPickerVisible}
        onCloseModal={() => setClientPickerVisible(false)}
        modalTitle={caseItem.clientId ? 'Change Associated Client' : 'Assign Client to Case'}
        onSelectClient={(chosen) => {
          if (!chosen) return;
          if (caseItem.clientId && caseItem.clientId !== chosen.id) {
            setPendingClientChange(chosen);
          } else if (!caseItem.clientId) {
            updateCaseClientMutation.mutate(chosen.id);
          }
        }}
      />

      <ConfirmDialog
        visible={Boolean(pendingClientChange)}
        title="Change Client Association?"
        message={
          pendingClientChange
            ? `Switch this case's client to ${pendingClientChange.name}? The previous client and their other cases will remain intact.`
            : ''
        }
        confirmText={updateCaseClientMutation.isPending ? 'Updating...' : 'Change Client'}
        cancelText="Cancel"
        onConfirm={() => {
          if (pendingClientChange) {
            updateCaseClientMutation.mutate(pendingClientChange.id);
          }
        }}
        onCancel={() => setPendingClientChange(null)}
      />

      <ConfirmDialog
        visible={confirmRemoveClient}
        title="Remove Client Association?"
        message="This will unlink the client from this case without deleting the client record or this case."
        confirmText={updateCaseClientMutation.isPending ? 'Removing...' : 'Remove Client'}
        cancelText="Keep Client"
        isDestructive
        onConfirm={() => updateCaseClientMutation.mutate(null)}
        onCancel={() => setConfirmRemoveClient(false)}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  headerDeleteBtn: {
    padding: spacing.xs,
  },
  clientLoadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.sm,
  },
  clientLoadingText: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  clientNameHeading: {
    fontSize: 16,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    marginBottom: 6,
  },
  clientMissingNote: {
    fontSize: 12,
    color: colors.warning,
    marginBottom: spacing.xs,
  },
  clientMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginTop: 4,
  },
  clientMetaValue: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  clientActionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  removeClientBtn: {
    padding: 9,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  unassignedClientBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  unassignedClientText: {
    fontSize: 14,
    color: colors.textSecondary,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: spacing.xs,
  },
  caseTitle: {
    flex: 1,
    fontSize: 16,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    marginRight: spacing.sm,
  },
  caseType: {
    fontSize: 13,
    color: colors.primary,
    fontFamily: typography.fontMedium,
  },
  grid: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  gridCol: {
    flex: 1,
  },
  iconRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    marginBottom: 4,
  },
  label: {
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: typography.fontMedium,
  },
  value: {
    fontSize: 13,
    color: colors.textPrimary,
    fontFamily: typography.fontSemiBold,
  },
  urgentText: {
    color: colors.danger,
    fontFamily: typography.fontBold,
  },
  partyItem: {
    padding: spacing.sm,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.md,
  },
  partyRole: {
    fontSize: 11,
    color: colors.textSecondary,
    fontFamily: typography.fontMedium,
    marginBottom: 2,
  },
  partyName: {
    fontSize: 13,
    color: colors.textPrimary,
    fontFamily: typography.fontSemiBold,
  },
  docHeaderActions: {
    flexDirection: 'row',
    justifyContent: 'flex-end',
    marginBottom: spacing.sm,
  },
  docsLoadingBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg,
    gap: spacing.sm,
  },
  docsLoadingText: {
    fontSize: 13,
    color: colors.textSecondary,
    fontFamily: typography.fontMedium,
  },
  docsEmptyBox: {
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.lg,
    paddingHorizontal: spacing.md,
  },
  docsEmptyTitle: {
    fontSize: 14,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
    marginBottom: 4,
  },
  docsEmptySubtitle: {
    fontSize: 12,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    textAlign: 'center',
    maxWidth: 260,
  },
  docsList: {
    gap: spacing.xs,
  },
  docRow: {
    flexDirection: 'row',
    alignItems: 'center',
    padding: spacing.sm,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.md,
    marginBottom: spacing.xs,
  },
  docIconWrapper: {
    width: 36,
    height: 36,
    borderRadius: radii.sm,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  docInfoCol: {
    flex: 1,
    marginRight: spacing.xs,
  },
  docName: {
    fontSize: 13,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  docMeta: {
    fontSize: 11,
    fontFamily: typography.fontRegular,
    color: colors.textTertiary,
  },
  docActionsCol: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
  },
  actionIconBtn: {
    padding: spacing.xs,
    borderRadius: radii.sm,
  },
  actionButtons: {
    flexDirection: 'row',
    marginTop: spacing.md,
    marginBottom: spacing.xxl,
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: 4,
    paddingVertical: 2,
    paddingHorizontal: 8,
    borderRadius: radii.full,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statusPillVerified: {
    backgroundColor: colors.successLight,
    borderColor: colors.successBorder,
  },
  statusPillRectify: {
    backgroundColor: colors.warningLight,
    borderColor: colors.warningBorder,
  },
  statusPillText: {
    fontSize: 10,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  statusTextVerified: {
    color: colors.successForeground,
    fontFamily: typography.fontBold,
  },
  statusTextRectify: {
    color: colors.warningForeground,
    fontFamily: typography.fontBold,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  modalContent: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    ...shadows.modal,
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  modalTitle: {
    fontSize: 16,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  modalDocName: {
    fontSize: 13,
    fontFamily: typography.fontSemiBold,
    color: colors.primary,
    marginBottom: spacing.xs,
  },
  modalSubtitle: {
    fontSize: 12,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  statusOption: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radii.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.background,
    marginBottom: spacing.sm,
  },
  statusOptionSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.surfaceSecondary,
  },
  statusOptionTitle: {
    fontSize: 14,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  statusOptionDesc: {
    fontSize: 11,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    lineHeight: 15,
  },
  modalSavingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  modalSavingText: {
    fontSize: 12,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  rescheduleActionBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.md,
    backgroundColor: 'rgba(19, 34, 56, 0.05)',
    borderRadius: radii.sm,
    marginTop: spacing.md,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  rescheduleActionBtnText: {
    fontSize: 12,
    fontFamily: typography.fontBold,
    color: colors.primary,
  },
  rescheduleModalContent: {
    width: '100%',
    maxWidth: 420,
    maxHeight: '90%',
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.md,
    ...shadows.modal,
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.5)',
  },
  rescheduleScrollContent: {
    gap: spacing.xs,
    paddingBottom: spacing.xs,
  },
  rescheduleCaseName: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.primary,
    marginTop: 2,
  },
  notesSection: {
    marginTop: spacing.xs,
  },
  notesHeaderRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  notesTitleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  notesLabel: {
    fontSize: 11,
    fontFamily: typography.fontSemiBold,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  confidentialBadge: {
    backgroundColor: colors.surfaceSecondary,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: 6,
    borderWidth: 1,
    borderColor: colors.border,
  },
  confidentialBadgeText: {
    fontSize: 10,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  notesInput: {
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 10,
    padding: spacing.sm + 2,
    fontSize: 13,
    color: colors.textPrimary,
    fontFamily: typography.fontRegular,
    lineHeight: 18,
  },
  notesFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginTop: 4,
    gap: spacing.sm,
  },
  notesDisclaimerText: {
    fontSize: 10,
    fontFamily: typography.fontRegular,
    color: colors.textTertiary,
    flex: 1,
    lineHeight: 14,
  },
  characterCountText: {
    fontSize: 11,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  dossierNotesBox: {
    backgroundColor: colors.primaryLight,
    borderRadius: radii.sm,
    padding: spacing.sm,
    marginTop: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
  },
  dossierNotesLabel: {
    fontSize: 11,
    fontFamily: typography.fontBold,
    color: colors.primary,
    marginLeft: 4,
  },
  dossierNotesText: {
    fontSize: 13,
    fontFamily: typography.fontRegular,
    color: colors.textPrimary,
    marginTop: 4,
    lineHeight: 18,
  },
  quickDateRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: 4,
    marginBottom: spacing.xxs,
  },
  quickDateChip: {
    paddingVertical: 4,
    paddingHorizontal: 10,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickDateText: {
    fontSize: 11,
    fontFamily: typography.fontMedium,
    color: colors.primary,
  },
  quickTimeChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  quickTimeTextActive: {
    color: '#FFFFFF',
    fontFamily: typography.fontBold,
  },
  checkboxRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: radii.sm,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkboxActive: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
  checkboxLabel: {
    fontSize: 13,
    fontFamily: typography.fontMedium,
    color: colors.textPrimary,
  },
  modalActionButtons: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.md,
  },
  clearHearingBtn: {
    alignItems: 'center',
    paddingVertical: spacing.sm,
    marginTop: spacing.xs,
  },
  clearHearingBtnText: {
    fontSize: 12,
    fontFamily: typography.fontMedium,
    color: colors.danger,
    textDecorationLine: 'underline',
  },
});
