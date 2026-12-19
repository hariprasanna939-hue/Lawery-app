import React, { useCallback, useMemo, useState } from 'react';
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
  RefreshControl,
  Linking,
  useWindowDimensions,
} from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeftRight,
  Building2,
  Calendar,
  Check,
  CheckCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  Clock,
  ExternalLink,
  Eye,
  EyeOff,
  File,
  FileText,
  FolderOpen,
  History,
  Image as ImageIcon,
  LayoutGrid,
  Lock,
  Mail,
  Paperclip,
  Pencil,
  Phone,
  PlusCircle,
  RotateCcw,
  Share2,
  ShieldCheck,
  Trash2,
  UploadCloud,
  UserMinus,
  UserPlus,
  X,
  type LucideIcon,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { Button } from '@/components/ui/Button';
import { DatePickerField } from '@/components/ui/DatePickerField';
import { IPhoneTimeWheelPicker } from '@/components/ui/IPhoneTimeWheelPicker';
import { ClientSelector } from '@/components/ui/ClientSelector';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { casesService } from '@/services/cases.service';
import { caseDiaryService } from '@/services/caseDiary.service';
import { clientsService } from '@/services/clients.service';
import { documentsService } from '@/services/documents.service';
import {
  ClientRecord,
  DocumentRecord,
  DocumentVerificationStatus,
} from '@/types';
import { colors, spacing, typography, radii, shadows } from '@/theme';
import {
  formatReadableDate,
  parseHearingDateToIso,
  hearingIsoToLocalDate,
} from '@/utils/date';

type DossierTab = 'overview' | 'documents';

const MONTHS_SHORT = [
  'JAN',
  'FEB',
  'MAR',
  'APR',
  'MAY',
  'JUN',
  'JUL',
  'AUG',
  'SEP',
  'OCT',
  'NOV',
  'DEC',
] as const;

const QUICK_DATE_PRESETS = [
  { label: 'Today', daysOffset: 0 },
  { label: 'Tomorrow', daysOffset: 1 },
  { label: '1 Week', daysOffset: 7 },
  { label: '2 Weeks', daysOffset: 14 },
] as const;

const AVATAR_TONES = [
  { bg: '#F2EEF7', text: '#3F2859', border: '#E1D7EC' },
  { bg: '#EDF2F9', text: '#1E3A68', border: '#D4E0F0' },
  { bg: '#ECF6F4', text: '#115E59', border: '#CBE7E2' },
  { bg: '#F8F2EC', text: '#7C4A1D', border: '#EBDAC8' },
  { bg: '#EFF1FA', text: '#313B7B', border: '#D8DCF2' },
  { bg: '#F7EEF0', text: '#6D2838', border: '#E8D3D8' },
] as const;

function getAvatarTone(seed: string) {
  let hash = 0;
  for (let i = 0; i < seed.length; i += 1) {
    hash = (hash * 31 + seed.charCodeAt(i)) % AVATAR_TONES.length;
  }
  return AVATAR_TONES[Math.abs(hash) % AVATAR_TONES.length];
}

function getInitials(name?: string, fallback = 'CL'): string {
  const parts = (name || '').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return fallback;
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function toIsoWithOffset(daysOffset: number): string {
  const now = new Date();
  const target = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() + daysOffset
  );
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(target.getDate()).padStart(2, '0')}`;
}

function getHearingStubMeta(rawHearing?: string) {
  if (!rawHearing || rawHearing === 'None' || !rawHearing.trim()) {
    return null;
  }
  const iso = parseHearingDateToIso(rawHearing);
  const dt = iso ? hearingIsoToLocalDate(iso) : null;
  if (!dt) {
    return {
      month: 'DATE',
      day: '—',
      tag: 'SET',
      isSoon: false,
      readable: formatReadableDate(rawHearing),
    };
  }
  const now = new Date();
  const todayStart = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate()
  ).getTime();
  const targetStart = new Date(
    dt.getFullYear(),
    dt.getMonth(),
    dt.getDate()
  ).getTime();
  const diffDays = Math.round((targetStart - todayStart) / 86400000);

  let tag = String(dt.getFullYear());
  if (diffDays === 0) tag = 'TODAY';
  else if (diffDays === 1) tag = 'TMRW';
  else if (diffDays > 1 && diffDays <= 7) tag = `IN ${diffDays}D`;
  else if (diffDays < 0) tag = 'PAST';

  return {
    month: MONTHS_SHORT[dt.getMonth()],
    day: String(dt.getDate()).padStart(2, '0'),
    tag,
    isSoon: diffDays === 0 || diffDays === 1,
    readable: formatReadableDate(rawHearing),
  };
}

function getDocTypeStyle(type?: string): {
  Icon: LucideIcon;
  bg: string;
  border: string;
  tint: string;
  label: string;
} {
  const t = (type || 'FILE').toUpperCase();
  if (t === 'PDF') {
    return {
      Icon: FileText,
      bg: '#FEF2F2',
      border: '#FECACA',
      tint: '#DC2626',
      label: 'PDF',
    };
  }
  if (['JPG', 'JPEG', 'PNG', 'WEBP', 'HEIC'].includes(t)) {
    return {
      Icon: ImageIcon,
      bg: '#FFFBEB',
      border: '#FDE68A',
      tint: '#D97706',
      label: t === 'JPEG' ? 'JPG' : t,
    };
  }
  if (['DOC', 'DOCX'].includes(t)) {
    return {
      Icon: File,
      bg: '#EFF6FF',
      border: '#BFDBFE',
      tint: '#2563EB',
      label: t,
    };
  }
  return {
    Icon: Paperclip,
    bg: colors.surfaceSecondary,
    border: colors.border,
    tint: colors.primaryDark,
    label: t.slice(0, 4),
  };
}

export default function CaseDetailScreen() {
  const { caseId } = useLocalSearchParams<{ caseId: string }>();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { width, height: windowHeight } = useWindowDimensions();

  const isCompact = width < 360;
  const isTablet = width >= 680;

  const [activeTab, setActiveTab] = useState<DossierTab>('overview');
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
  const [actionType, setActionType] = useState<
    'view' | 'download' | 'delete' | null
  >(null);
  const [clientPickerVisible, setClientPickerVisible] = useState(false);
  const [pendingClientChange, setPendingClientChange] =
    useState<ClientRecord | null>(null);
  const [confirmRemoveClient, setConfirmRemoveClient] = useState(false);
  const [diaryModalVisible, setDiaryModalVisible] = useState(false);
  const [diaryStage, setDiaryStage] = useState('Hearing');
  const [diaryBusiness, setDiaryBusiness] = useState('');
  const [diaryAdjourned, setDiaryAdjourned] = useState(false);

  const {
    data: caseItem,
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['case-detail', caseId],
    queryFn: () => casesService.getCaseById(caseId || ''),
  });

  const {
    data: caseDocuments = [],
    isLoading: isDocsLoading,
    refetch: refetchDocs,
    isRefetching: isDocsRefetching,
  } = useQuery({
    queryKey: ['case-documents', caseId],
    queryFn: () => documentsService.getDocumentsByCase(caseId || ''),
    enabled: Boolean(caseId),
  });

  const {
    data: linkedClient,
    isLoading: isClientLoading,
    refetch: refetchClient,
  } = useQuery({
    queryKey: ['client', caseItem?.clientId],
    queryFn: () => clientsService.getClientById(caseItem!.clientId!),
    enabled: Boolean(caseItem?.clientId),
  });

  const { data: diaryEntries = [] } = useQuery({
    queryKey: ['case-diary', caseId],
    queryFn: () => caseDiaryService.getDiaryEntries(caseId || ''),
    enabled: Boolean(caseId),
  });

  const addDiaryMutation = useMutation({
    mutationFn: () =>
      caseDiaryService.addDiaryEntry(caseId || '', {
        date: new Date().toISOString().slice(0, 10),
        stage: diaryStage,
        purpose: diaryStage,
        business: diaryBusiness,
        judge: caseItem?.judge,
        adjourned: diaryAdjourned,
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['case-diary', caseId] });
      setDiaryBusiness('');
      setDiaryAdjourned(false);
      setDiaryModalVisible(false);
    },
    onError: (err: Error) => Alert.alert('Diary Error', err.message),
  });

  const handleRefresh = useCallback(() => {
    void refetch();
    if (caseId) void refetchDocs();
    if (caseItem?.clientId) void refetchClient();
  }, [caseId, caseItem?.clientId, refetch, refetchClient, refetchDocs]);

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
      const targetClientId = updated.clientId || caseItem?.clientId;
      queryClient.invalidateQueries({ queryKey: ['case-detail', caseId] });
      queryClient.invalidateQueries({ queryKey: ['cases'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      if (targetClientId) {
        queryClient.invalidateQueries({
          queryKey: ['client-cases', targetClientId],
        });
      }
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-agenda'] });
      setRescheduleModalVisible(false);
      setDateError('');
      if (updated.hearing) {
        Alert.alert(
          'Hearing Rescheduled',
          `Hearing scheduled for ${formatReadableDate(updated.hearing)} at ${
            updated.hearingTime || '10:00 AM'
          }. Calendar and reminders updated.`
        );
      } else {
        Alert.alert(
          'Hearing Cleared',
          'Hearing date removed from docket and reminder notifications canceled.'
        );
      }
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error
          ? err.message
          : 'Failed to update hearing schedule.';
      Alert.alert('Update Failed', msg);
    },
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
        queryClient.invalidateQueries({
          queryKey: ['client-cases', oldClientId],
        });
      }
      if (newClientId) {
        queryClient.invalidateQueries({
          queryKey: ['client-cases', newClientId],
        });
      }
      setPendingClientChange(null);
      setConfirmRemoveClient(false);
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error
          ? err.message
          : 'Unable to update client association.';
      Alert.alert('Client Update Failed', msg);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => casesService.deleteCase(caseId || ''),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['cases'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      if (caseItem?.clientId) {
        queryClient.invalidateQueries({
          queryKey: ['client-cases', caseItem.clientId],
        });
      }
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      setDeleteVisible(false);
      if (Platform.OS === 'web') {
        router.back();
      } else {
        Alert.alert(
          'Case Deleted',
          'The case has been removed from practice records.',
          [{ text: 'OK', onPress: () => router.back() }]
        );
      }
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error ? err.message : 'Failed to delete case.';
      Alert.alert('Delete Failed', msg);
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
        queryClient.invalidateQueries({
          queryKey: ['client-cases', caseItem.clientId],
        });
      }
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      Alert.alert(
        'Status Updated',
        `Case marked as ${updated.status?.toUpperCase()}.`
      );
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
      Alert.alert(
        'Document Uploaded',
        `"${newDoc.name}" has been linked exclusively to ${caseItem?.number}.`
      );
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error ? err.message : 'Failed to upload document.';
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
      Alert.alert(
        'Document Removed',
        'The document has been removed from this case dossier.'
      );
    },
    onError: (err: unknown) => {
      const msg =
        err instanceof Error ? err.message : 'Failed to delete document.';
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
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not update document verification status.';
      Alert.alert('Status Update Failed', msg);
    },
  });

  const openRescheduleModal = useCallback(() => {
    if (!caseItem) return;
    const initialDate =
      caseItem.hearing && caseItem.hearing !== 'None'
        ? parseHearingDateToIso(caseItem.hearing) || caseItem.hearing
        : '';
    setEditHearingDate(initialDate);
    setEditHearingTime(caseItem.hearingTime || '10:00 AM');
    setEditUrgent(Boolean(caseItem.urgent));
    setEditPersonalNotes(caseItem.personalNotes || '');
    setDateError('');
    setRescheduleModalVisible(true);
  }, [caseItem]);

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
      setDateError(
        'Past dates are not allowed. Select today or a future date.'
      );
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
      const msg =
        err instanceof Error ? err.message : 'Could not select document.';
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
      const msg =
        err instanceof Error ? err.message : 'Could not open document viewer.';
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
      const msg =
        err instanceof Error
          ? err.message
          : 'Could not download or share document.';
      Alert.alert('Download / Share Failed', msg);
    } finally {
      setActionLoadingId(null);
      setActionType(null);
    }
  };

  const handleCall = (phone?: string) => {
    const cleaned = phone?.trim();
    if (!cleaned) return;
    Linking.openURL(`tel:${cleaned}`).catch(() => {});
  };

  const handleEmail = (email?: string) => {
    const cleaned = email?.trim();
    if (!cleaned) return;
    Linking.openURL(`mailto:${cleaned}`).catch(() => {});
  };

  const docStats = useMemo(() => {
    let verified = 0;
    let rectify = 0;
    for (const d of caseDocuments) {
      if (d.verificationStatus === 'Verified') verified += 1;
      else if (d.verificationStatus === 'Needs rectification') rectify += 1;
    }
    return {
      total: caseDocuments.length,
      verified,
      rectify,
    };
  }, [caseDocuments]);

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
          onRetry={() => {
            void refetch();
          }}
        />
      </ScreenContainer>
    );
  }

  const isDisposed = caseItem.status === 'disposed';
  const isArchived = caseItem.status === 'archived';
  const isUrgent = Boolean(caseItem.urgent && !isDisposed && !isArchived);
  const statusLabel = caseItem.status
    ? caseItem.status.toUpperCase()
    : 'ACTIVE';
  const hearingStub = getHearingStubMeta(caseItem.hearing);
  const hasHearing = Boolean(hearingStub);
  const highlightHearing = Boolean(isUrgent || hearingStub?.isSoon);

  const clientDisplayName =
    linkedClient?.name || caseItem.clientName || 'Client record unavailable';
  const clientPhone = linkedClient?.phone || caseItem.clientPhone;
  const clientEmail = linkedClient?.email;
  const clientAvatarTone = getAvatarTone(
    clientDisplayName || caseItem.clientId || 'client'
  );
  const judgeInitial =
    caseItem.judgeInit ||
    caseItem.judge?.trim().charAt(0).toUpperCase() ||
    'J';

  const dockBottomPad = Math.max(insets.bottom, 12);

  return (
    <ScreenContainer>
      <View style={[styles.root, isTablet && styles.tabletShell]}>
        {/* Minimal Editorial Top Bar */}
        <View style={styles.topBar}>
          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => router.back()}
            style={styles.navCircleBtn}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <ChevronLeft
              size={20}
              color={colors.textPrimary}
            />
          </TouchableOpacity>

          <View style={styles.topTitleCol}>
            <Text style={styles.topKicker}>CASE DOSSIER</Text>
            <Text
              style={styles.topCaseNo}
              numberOfLines={1}
              ellipsizeMode="middle"
            >
              {caseItem.number}
            </Text>
          </View>

          <TouchableOpacity
            activeOpacity={0.75}
            onPress={() => setDeleteVisible(true)}
            style={styles.navDeleteBtn}
            accessibilityRole="button"
            accessibilityLabel="Delete Case"
          >
            <Trash2 size={18} color={colors.danger} />
          </TouchableOpacity>
        </View>

        {/* Scrollable Dossier Content */}
        <ScrollView
          style={styles.scroll}
          contentContainerStyle={[
            styles.scrollContent,
            { paddingBottom: 92 + dockBottomPad },
          ]}
          showsVerticalScrollIndicator={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching || isDocsRefetching}
              onRefresh={handleRefresh}
              colors={[colors.primaryDark]}
              tintColor={colors.primaryDark}
            />
          }
        >
          {/* Sculpted Dark-Plum Dossier Hero Card */}
          <View style={[styles.heroCard, isCompact && styles.heroCardCompact]}>
            <View style={styles.heroGlowTop} pointerEvents="none" />
            <View style={styles.heroGlowBottom} pointerEvents="none" />

            <View style={styles.heroMetaTop}>
              <View
                style={[
                  styles.heroStatusPill,
                  isUrgent
                    ? styles.heroStatusUrgent
                    : isDisposed || isArchived
                    ? styles.heroStatusMuted
                    : styles.heroStatusActive,
                ]}
              >
                <View
                  style={[
                    styles.heroStatusDot,
                    isUrgent
                      ? styles.dotUrgent
                      : isDisposed || isArchived
                      ? styles.dotMuted
                      : styles.dotActive,
                  ]}
                />
                <Text style={styles.heroStatusText}>
                  {isUrgent ? 'URGENT' : statusLabel}
                </Text>
              </View>

              {Boolean(caseItem.type) && (
                <View style={styles.heroTypeChip}>
                  <Text style={styles.heroTypeText} numberOfLines={1}>
                    {caseItem.type}
                  </Text>
                </View>
              )}
            </View>

            <Text
              style={[
                styles.heroTitle,
                isCompact && styles.heroTitleCompact,
              ]}
            >
              {caseItem.title}
            </Text>

            <View style={styles.heroCourtRow}>
              <Building2
                size={13}
                color={colors.lavenderSoft}
              />
              <Text style={styles.heroCourtText} numberOfLines={1}>
                {caseItem.court}
              </Text>
            </View>

            {/* Integrated 3-Column Hairline Metrics */}
            <View style={styles.heroStatsBar}>
              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.heroStatCell}
                onPress={openRescheduleModal}
                accessibilityRole="button"
                accessibilityLabel="Edit next hearing date"
              >
                <Text style={styles.heroStatLabel}>NEXT HEARING</Text>
                <Text style={styles.heroStatValue} numberOfLines={1}>
                  {hasHearing ? hearingStub!.readable : 'Unset'}
                </Text>
              </TouchableOpacity>

              <View style={styles.heroStatDivider} />

              <TouchableOpacity
                activeOpacity={0.75}
                style={styles.heroStatCell}
                onPress={() => setActiveTab('documents')}
                accessibilityRole="button"
                accessibilityLabel={`Open ${caseDocuments.length} documents`}
              >
                <Text style={styles.heroStatLabel}>DOCUMENTS</Text>
                <Text style={styles.heroStatValue} numberOfLines={1}>
                  {caseDocuments.length}{' '}
                  {caseDocuments.length === 1 ? 'file' : 'files'}
                </Text>
              </TouchableOpacity>

              <View style={styles.heroStatDivider} />

              <View style={styles.heroStatCell}>
                <Text style={styles.heroStatLabel}>STAGE</Text>
                <Text style={styles.heroStatValue} numberOfLines={1}>
                  {statusLabel}
                </Text>
              </View>
            </View>
          </View>

          {/* Segmented Switcher (Overview vs Documents) */}
          <View style={styles.segmentTrack}>
            <TouchableOpacity
              activeOpacity={0.82}
              onPress={() => setActiveTab('overview')}
              style={[
                styles.segmentItem,
                activeTab === 'overview' && styles.segmentItemActive,
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'overview' }}
            >
              <LayoutGrid
                size={14}
                color={
                  activeTab === 'overview'
                    ? colors.primaryDark
                    : colors.textSecondary
                }
              />
              <Text
                style={[
                  styles.segmentText,
                  activeTab === 'overview' && styles.segmentTextActive,
                ]}
              >
                Overview
              </Text>
            </TouchableOpacity>

            <TouchableOpacity
              activeOpacity={0.82}
              onPress={() => setActiveTab('documents')}
              style={[
                styles.segmentItem,
                activeTab === 'documents' && styles.segmentItemActive,
              ]}
              accessibilityRole="tab"
              accessibilityState={{ selected: activeTab === 'documents' }}
            >
              <FolderOpen
                size={15}
                color={
                  activeTab === 'documents'
                    ? colors.primaryDark
                    : colors.textSecondary
                }
              />
              <Text
                style={[
                  styles.segmentText,
                  activeTab === 'documents' && styles.segmentTextActive,
                ]}
              >
                Documents
              </Text>
              <View
                style={[
                  styles.segmentBadge,
                  activeTab === 'documents' && styles.segmentBadgeActive,
                ]}
              >
                <Text
                  style={[
                    styles.segmentBadgeText,
                    activeTab === 'documents' && styles.segmentBadgeTextActive,
                  ]}
                >
                  {caseDocuments.length}
                </Text>
              </View>
            </TouchableOpacity>
          </View>

          {activeTab === 'overview' ? (
            <View style={styles.tabBody}>
              {/* 1. Next Hearing Ticket Spotlight */}
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionLabel}>HEARING SCHEDULE</Text>
              </View>

              <TouchableOpacity
                activeOpacity={0.82}
                onPress={openRescheduleModal}
                style={[
                  styles.hearingTicket,
                  highlightHearing && styles.hearingTicketUrgent,
                ]}
                accessibilityRole="button"
                accessibilityLabel={
                  hasHearing
                    ? 'Reschedule or edit hearing'
                    : 'Schedule hearing date'
                }
              >
                <View
                  style={[
                    styles.ticketStub,
                    highlightHearing
                      ? styles.ticketStubUrgent
                      : hasHearing
                      ? styles.ticketStubDefault
                      : styles.ticketStubEmpty,
                  ]}
                >
                  {hasHearing ? (
                    <>
                      <Text
                        style={[
                          styles.stubMonth,
                          highlightHearing
                            ? styles.textUrgent
                            : styles.textPlum,
                        ]}
                      >
                        {hearingStub!.month}
                      </Text>
                      <Text
                        style={[
                          styles.stubDay,
                          highlightHearing
                            ? styles.textUrgent
                            : styles.textDark,
                        ]}
                      >
                        {hearingStub!.day}
                      </Text>
                      <View
                        style={[
                          styles.stubTagPill,
                          highlightHearing
                            ? styles.stubTagUrgent
                            : styles.stubTagDefault,
                        ]}
                      >
                        <Text
                          style={[
                            styles.stubTagText,
                            highlightHearing
                              ? styles.textUrgent
                              : styles.textPlum,
                          ]}
                        >
                          {hearingStub!.tag}
                        </Text>
                      </View>
                    </>
                  ) : (
                    <>
                      <Calendar
                        size={19}
                        color={colors.textTertiary}
                      />
                      <Text style={styles.stubEmptyText}>UNSET</Text>
                    </>
                  )}
                </View>

                <View style={styles.ticketDivider} />

                <View style={styles.ticketRight}>
                  <View style={styles.ticketRightTop}>
                    <View style={{ flex: 1, minWidth: 0 }}>
                      <Text style={styles.ticketHeading} numberOfLines={1}>
                        {hasHearing
                          ? hearingStub!.readable
                          : 'No hearing scheduled'}
                      </Text>
                      <View style={styles.ticketTimeRow}>
                        <Clock
                          size={13}
                          color={
                            highlightHearing
                              ? colors.danger
                              : colors.textSecondary
                          }
                        />
                        <Text
                          style={[
                            styles.ticketTimeText,
                            highlightHearing && styles.textUrgent,
                          ]}
                          numberOfLines={1}
                        >
                          {hasHearing
                            ? caseItem.hearingTime || '10:00 AM'
                            : 'Tap to add date & reminder'}
                        </Text>
                      </View>
                    </View>

                    <View style={styles.ticketEditPill}>
                      <Pencil
                        size={13}
                        color={colors.primaryDark}
                      />
                      <Text style={styles.ticketEditText}>
                        {hasHearing ? 'Edit' : 'Set'}
                      </Text>
                    </View>
                  </View>

                  {isUrgent && hasHearing && (
                    <View style={styles.priorityNoteRow}>
                      <AlertCircle
                        size={12}
                        color={colors.danger}
                      />
                      <Text style={styles.priorityNoteText}>
                        Priority / urgent hearing flagged
                      </Text>
                    </View>
                  )}
                </View>
              </TouchableOpacity>

              {/* 2. Court & Bench Details */}
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionLabel}>COURT & BENCH</Text>
              </View>

              <View style={styles.surfaceCard}>
                <View style={styles.detailRow}>
                  <View style={styles.detailIconBox}>
                    <Building2
                      size={16}
                      color={colors.primaryDark}
                    />
                  </View>
                  <View style={styles.detailContent}>
                    <Text style={styles.detailLabel}>Court Complex</Text>
                    <Text style={styles.detailValue}>{caseItem.court}</Text>
                  </View>
                </View>

                <View style={styles.hairlineDivider} />

                <View style={styles.detailRow}>
                  <View style={styles.judgeMonogramBox}>
                    <Text style={styles.judgeMonogramText}>{judgeInitial}</Text>
                  </View>
                  <View style={styles.detailContent}>
                    <Text style={styles.detailLabel}>Presiding Judge</Text>
                    <Text style={styles.detailValue}>{caseItem.judge}</Text>
                  </View>
                </View>

                <View style={styles.hairlineDivider} />

                <View style={styles.detailRow}>
                  <View style={styles.detailIconBox}>
                    <ShieldCheck
                      size={16}
                      color={colors.primaryDark}
                    />
                  </View>
                  <View style={styles.detailContent}>
                    <Text style={styles.detailLabel}>Proceeding Stage</Text>
                    <Text style={styles.detailValue}>{statusLabel}</Text>
                  </View>
                </View>
              </View>

              {/* 3. Confidential Advocate Notes */}
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleWithIcon}>
                  <Lock
                    size={11}
                    color={colors.primaryDark}
                  />
                  <Text style={styles.sectionLabel}>ADVOCATE NOTES</Text>
                </View>
                <TouchableOpacity
                  onPress={openRescheduleModal}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <Text style={styles.sectionActionText}>
                    {caseItem.personalNotes ? 'Edit' : 'Add Note'}
                  </Text>
                </TouchableOpacity>
              </View>

              <TouchableOpacity
                activeOpacity={0.82}
                onPress={openRescheduleModal}
                style={styles.notesCard}
                accessibilityRole="button"
                accessibilityLabel="Edit private advocate notes"
              >
                <View style={styles.notesCardTop}>
                  <View style={styles.privateBadge}>
                    <EyeOff
                      size={11}
                      color={colors.primaryDark}
                    />
                    <Text style={styles.privateBadgeText}>
                      Confidential · Counsel Only
                    </Text>
                  </View>
                </View>
                {caseItem.personalNotes ? (
                  <Text style={styles.notesBodyText}>
                    {caseItem.personalNotes}
                  </Text>
                ) : (
                  <Text style={styles.notesPlaceholder}>
                    Tap to jot down hearing strategy, arguments, or confidential
                    client reminders.
                  </Text>
                )}
              </TouchableOpacity>

              {/* 4. Linked Client Card */}
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionLabel}>CLIENT RECORD</Text>
              </View>

              <View style={styles.surfaceCard}>
                {caseItem.clientId ? (
                  isClientLoading ? (
                    <View style={styles.clientLoadingRow}>
                      <ActivityIndicator
                        size="small"
                        color={colors.primaryDark}
                      />
                      <Text style={styles.clientLoadingText}>
                        Loading client details...
                      </Text>
                    </View>
                  ) : (
                    <View>
                      <View style={styles.clientHeaderRow}>
                        <View
                          style={[
                            styles.clientAvatar,
                            {
                              backgroundColor: clientAvatarTone.bg,
                              borderColor: clientAvatarTone.border,
                            },
                          ]}
                        >
                          <Text
                            style={[
                              styles.clientAvatarText,
                              { color: clientAvatarTone.text },
                            ]}
                          >
                            {getInitials(clientDisplayName)}
                          </Text>
                        </View>

                        <View style={styles.clientHeaderInfo}>
                          <Text style={styles.clientNameText} numberOfLines={1}>
                            {clientDisplayName}
                          </Text>
                          {clientPhone ? (
                            <Text style={styles.clientMetaLine} numberOfLines={1}>
                              {clientPhone}
                            </Text>
                          ) : null}
                          {clientEmail ? (
                            <Text style={styles.clientMetaLine} numberOfLines={1}>
                              {clientEmail}
                            </Text>
                          ) : null}
                        </View>

                        <TouchableOpacity
                          style={styles.unlinkCircleBtn}
                          onPress={() => setConfirmRemoveClient(true)}
                          accessibilityRole="button"
                          accessibilityLabel="Remove client association"
                        >
                          <UserMinus
                            size={15}
                            color={colors.danger}
                          />
                        </TouchableOpacity>
                      </View>

                      {!linkedClient && (
                        <View style={styles.missingClientBanner}>
                          <AlertTriangle
                            size={14}
                            color={colors.warningForeground}
                          />
                          <Text style={styles.missingClientText}>
                            This client record is no longer in your directory.
                            Reassign or unlink below.
                          </Text>
                        </View>
                      )}

                      <View style={styles.clientPillRow}>
                        {Boolean(clientPhone) && (
                          <TouchableOpacity
                            style={styles.clientPillBtn}
                            onPress={() => handleCall(clientPhone)}
                            activeOpacity={0.75}
                          >
                            <Phone
                              size={13}
                              color={colors.primaryDark}
                            />
                            <Text style={styles.clientPillText}>Call</Text>
                          </TouchableOpacity>
                        )}

                        {Boolean(clientEmail) && (
                          <TouchableOpacity
                            style={styles.clientPillBtn}
                            onPress={() => handleEmail(clientEmail)}
                            activeOpacity={0.75}
                          >
                            <Mail
                              size={13}
                              color={colors.primaryDark}
                            />
                            <Text style={styles.clientPillText}>Email</Text>
                          </TouchableOpacity>
                        )}

                        {linkedClient && (
                          <TouchableOpacity
                            style={styles.clientPillBtn}
                            onPress={() =>
                              router.push(
                                `/clients/${encodeURIComponent(linkedClient.id)}`
                              )
                            }
                            activeOpacity={0.75}
                          >
                            <ExternalLink
                              size={13}
                              color={colors.primaryDark}
                            />
                            <Text style={styles.clientPillText}>Profile</Text>
                          </TouchableOpacity>
                        )}

                        <TouchableOpacity
                          style={[styles.clientPillBtn, styles.clientPillMuted]}
                          onPress={() => setClientPickerVisible(true)}
                          activeOpacity={0.75}
                        >
                          <ArrowLeftRight
                            size={13}
                            color={colors.textPrimary}
                          />
                          <Text style={styles.clientPillMutedText}>Change</Text>
                        </TouchableOpacity>
                      </View>
                    </View>
                  )
                ) : (
                  <View style={styles.unassignedRow}>
                    <View style={styles.unassignedLeft}>
                      <View style={styles.unassignedIconBox}>
                        <UserPlus
                          size={17}
                          color={colors.textSecondary}
                        />
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text style={styles.unassignedTitle}>
                          No client assigned
                        </Text>
                        <Text style={styles.unassignedSub}>
                          Link a party from your directory
                        </Text>
                      </View>
                    </View>
                    <TouchableOpacity
                      style={styles.assignClientBtn}
                      onPress={() => setClientPickerVisible(true)}
                      activeOpacity={0.8}
                    >
                      <Text style={styles.assignClientBtnText}>Assign</Text>
                    </TouchableOpacity>
                  </View>
                )}
              </View>

              {/* 5. Parties & Counsel (Opposing Sides Layout) */}
              <View style={styles.sectionHeader}>
                <Text style={styles.sectionLabel}>PARTIES & COUNSEL</Text>
              </View>

              <View style={styles.surfaceCard}>
                <View style={styles.partyRow}>
                  <View style={[styles.partyBadge, styles.partyBadgePetitioner]}>
                    <Text style={styles.partyBadgeTextPet}>P</Text>
                  </View>
                  <View style={styles.partyContent}>
                    <Text style={styles.partyRole}>Petitioner / Appellant</Text>
                    <Text style={styles.partyName}>
                      {caseItem.parties?.petitioner ||
                        'Arjun Singh & Associates'}
                    </Text>
                  </View>
                </View>

                <View style={styles.vsDividerRow}>
                  <View style={styles.vsLine} />
                  <View style={styles.vsPill}>
                    <Text style={styles.vsText}>VS</Text>
                  </View>
                  <View style={styles.vsLine} />
                </View>

                <View style={styles.partyRow}>
                  <View style={[styles.partyBadge, styles.partyBadgeRespondent]}>
                    <Text style={styles.partyBadgeTextRes}>R</Text>
                  </View>
                  <View style={styles.partyContent}>
                    <Text style={styles.partyRole}>Respondent</Text>
                    <Text style={styles.partyName}>
                      {caseItem.parties?.respondent || 'Global Logistics Ltd.'}
                    </Text>
                  </View>
                </View>
              </View>

              {/* 6. Chronological Case Diary */}
              <View style={styles.sectionHeader}>
                <View style={styles.sectionTitleWithIcon}>
                  <History size={12} color={colors.primaryDark} />
                  <Text style={styles.sectionLabel}>CASE DIARY & HISTORY</Text>
                </View>
                <TouchableOpacity onPress={() => setDiaryModalVisible(true)}>
                  <Text style={styles.sectionActionText}>+ Log Proceeding</Text>
                </TouchableOpacity>
              </View>

              <View style={styles.surfaceCard}>
                {diaryEntries.length === 0 ? (
                  <Text style={styles.notesPlaceholder}>
                    No hearing outcomes logged yet. Tap "+ Log Proceeding" to
                    record court business or adjournments.
                  </Text>
                ) : (
                  diaryEntries.map((entry, idx) => (
                    <View
                      key={entry.id}
                      style={[
                        styles.detailRow,
                        idx < diaryEntries.length - 1 && {
                          borderBottomWidth: 1,
                          borderBottomColor: colors.divider,
                        },
                      ]}
                    >
                      <View style={styles.detailContent}>
                        <Text style={styles.detailLabel}>
                          {entry.date} · {entry.stage}
                          {entry.adjourned ? ' · ADJOURNED' : ''}
                        </Text>
                        <Text style={styles.detailValue}>
                          {entry.business || entry.purpose}
                        </Text>
                      </View>
                    </View>
                  ))
                )}
              </View>
            </View>
          ) : (
            /* Documents Vault Tab */
            <View style={styles.tabBody}>
              {/* 3-Column Filing Verification Strip */}
              <View style={styles.docStatsCard}>
                <View style={styles.docStatCell}>
                  <Text style={styles.docStatVal}>{docStats.total}</Text>
                  <Text style={styles.docStatLbl}>Total Filings</Text>
                </View>
                <View style={styles.docStatDivider} />
                <View style={styles.docStatCell}>
                  <Text
                    style={[
                      styles.docStatVal,
                      docStats.verified > 0 && { color: colors.successForeground },
                    ]}
                  >
                    {docStats.verified}
                  </Text>
                  <Text style={styles.docStatLbl}>Verified</Text>
                </View>
                <View style={styles.docStatDivider} />
                <View style={styles.docStatCell}>
                  <Text
                    style={[
                      styles.docStatVal,
                      docStats.rectify > 0 && { color: colors.warningForeground },
                    ]}
                  >
                    {docStats.rectify}
                  </Text>
                  <Text style={styles.docStatLbl}>Needs Fix</Text>
                </View>
              </View>

              {/* Dashed Upload Zone */}
              <TouchableOpacity
                activeOpacity={0.8}
                disabled={uploadDocMutation.isPending}
                onPress={handlePickDocument}
                style={styles.uploadZone}
                accessibilityRole="button"
                accessibilityLabel="Upload case document"
              >
                <View style={styles.uploadIconCircle}>
                  {uploadDocMutation.isPending ? (
                    <ActivityIndicator
                      size="small"
                      color={colors.primaryDark}
                    />
                  ) : (
                    <UploadCloud
                      size={22}
                      color={colors.primaryDark}
                    />
                  )}
                </View>
                <View style={styles.uploadTextCol}>
                  <Text style={styles.uploadTitle}>
                    {uploadDocMutation.isPending
                      ? 'Uploading filing...'
                      : 'Upload Case Document'}
                  </Text>
                  <Text style={styles.uploadSub} numberOfLines={1}>
                    PDF, Word, or image · Linked to {caseItem.number}
                  </Text>
                </View>
                <PlusCircle
                  size={22}
                  color={colors.primaryDark}
                />
              </TouchableOpacity>

              <View style={styles.sectionHeader}>
                <Text style={styles.sectionLabel}>ATTACHED FILINGS</Text>
              </View>

              {isDocsLoading ? (
                <View style={styles.docsStateCard}>
                  <ActivityIndicator size="small" color={colors.primaryDark} />
                  <Text style={styles.docsLoadingText}>
                    Loading case documents...
                  </Text>
                </View>
              ) : caseDocuments.length === 0 ? (
                <View style={styles.docsEmptyCard}>
                  <View style={styles.emptyDocCircle}>
                    <FileText
                      size={26}
                      color={colors.textTertiary}
                    />
                  </View>
                  <Text style={styles.docsEmptyTitle}>
                    No Documents Attached
                  </Text>
                  <Text style={styles.docsEmptySubtitle}>
                    Upload petitions, affidavits, summons, or evidence tied to{' '}
                    {caseItem.number}.
                  </Text>
                </View>
              ) : (
                <View style={styles.docsList}>
                  {caseDocuments.map((docItem) => {
                    const isItemBusy = actionLoadingId === docItem.id;
                    const docMeta = getDocTypeStyle(docItem.type);
                    const DocIcon = docMeta.Icon;
                    const isVerified =
                      docItem.verificationStatus === 'Verified';
                    const needsFix =
                      docItem.verificationStatus === 'Needs rectification';

                    return (
                      <View key={docItem.id} style={styles.docCard}>
                        <View style={styles.docTopRow}>
                          <View
                            style={[
                              styles.docBadgeBox,
                              {
                                backgroundColor: docMeta.bg,
                                borderColor: docMeta.border,
                              },
                            ]}
                          >
                            <DocIcon
                              size={18}
                              color={docMeta.tint}
                            />
                            <Text
                              style={[
                                styles.docBadgeExt,
                                { color: docMeta.tint },
                              ]}
                            >
                              {docMeta.label}
                            </Text>
                          </View>

                          <View style={styles.docInfoCol}>
                            <Text
                              style={styles.docName}
                              numberOfLines={1}
                              ellipsizeMode="middle"
                            >
                              {docItem.name}
                            </Text>
                            <Text style={styles.docMeta}>
                              {docItem.size} · {docItem.date}
                            </Text>

                            <TouchableOpacity
                              activeOpacity={0.72}
                              onPress={() => setDocToVerify(docItem)}
                              style={[
                                styles.statusPill,
                                isVerified && styles.statusPillVerified,
                                needsFix && styles.statusPillRectify,
                              ]}
                              accessibilityRole="button"
                              accessibilityLabel={`Verification status: ${
                                docItem.verificationStatus || 'Not reviewed'
                              }. Tap to change.`}
                            >
                              {isVerified ? (
                                <CheckCircle2
                                  size={12}
                                  color={colors.successForeground}
                                />
                              ) : needsFix ? (
                                <AlertCircle
                                  size={12}
                                  color={colors.warningForeground}
                                />
                              ) : (
                                <Clock
                                  size={12}
                                  color={colors.textTertiary}
                                />
                              )}
                              <Text
                                style={[
                                  styles.statusPillText,
                                  isVerified && styles.statusTextVerified,
                                  needsFix && styles.statusTextRectify,
                                ]}
                              >
                                {docItem.verificationStatus || 'Not reviewed'}
                              </Text>
                              <ChevronDown
                                size={11}
                                color={
                                  isVerified
                                    ? colors.successForeground
                                    : needsFix
                                    ? colors.warningForeground
                                    : colors.textTertiary
                                }
                              />
                            </TouchableOpacity>
                          </View>
                        </View>

                        <View style={styles.docActionBar}>
                          <TouchableOpacity
                            onPress={() => handleViewDoc(docItem)}
                            disabled={isItemBusy}
                            style={styles.docActionPill}
                            accessibilityLabel={`View ${docItem.name}`}
                          >
                            {isItemBusy && actionType === 'view' ? (
                              <ActivityIndicator
                                size="small"
                                color={colors.primaryDark}
                              />
                            ) : (
                              <>
                                <Eye
                                  size={14}
                                  color={colors.primaryDark}
                                />
                                <Text style={styles.docActionText}>View</Text>
                              </>
                            )}
                          </TouchableOpacity>

                          <TouchableOpacity
                            onPress={() => handleDownloadAndShare(docItem)}
                            disabled={isItemBusy}
                            style={styles.docActionPill}
                            accessibilityLabel={`Download or share ${docItem.name}`}
                          >
                            {isItemBusy && actionType === 'download' ? (
                              <ActivityIndicator
                                size="small"
                                color={colors.primaryDark}
                              />
                            ) : (
                              <>
                                <Share2
                                  size={14}
                                  color={colors.textPrimary}
                                />
                                <Text style={styles.docActionTextMuted}>
                                  Share
                                </Text>
                              </>
                            )}
                          </TouchableOpacity>

                          <TouchableOpacity
                            onPress={() => setDocToDelete(docItem)}
                            disabled={isItemBusy}
                            style={styles.docDeletePill}
                            accessibilityLabel={`Delete ${docItem.name}`}
                          >
                            <Trash2
                              size={14}
                              color={colors.danger}
                            />
                          </TouchableOpacity>
                        </View>
                      </View>
                    );
                  })}
                </View>
              )}
            </View>
          )}
        </ScrollView>

        {/* Sticky Floating Bottom Action Bar */}
        <View
          style={[
            styles.stickyDock,
            { paddingBottom: dockBottomPad },
          ]}
        >
          <TouchableOpacity
            activeOpacity={0.78}
            disabled={updateStatusMutation.isPending}
            onPress={() =>
              updateStatusMutation.mutate(isDisposed ? 'active' : 'disposed')
            }
            style={[
              styles.dockSecondaryBtn,
              updateStatusMutation.isPending && styles.btnDisabled,
            ]}
            accessibilityRole="button"
          >
            {updateStatusMutation.isPending ? (
              <ActivityIndicator size="small" color={colors.primaryDark} />
            ) : (
              <>
                {isDisposed ? (
                  <RotateCcw
                    size={16}
                    color={colors.primaryDark}
                  />
                ) : (
                  <CheckCheck
                    size={16}
                    color={colors.primaryDark}
                  />
                )}
                <Text style={styles.dockSecondaryText} numberOfLines={1}>
                  {isDisposed ? 'Reopen Case' : 'Mark Disposed'}
                </Text>
              </>
            )}
          </TouchableOpacity>

          <TouchableOpacity
            activeOpacity={0.85}
            onPress={openRescheduleModal}
            style={styles.dockPrimaryBtn}
            accessibilityRole="button"
          >
            <Calendar size={16} color="#FFFFFF" />
            <Text style={styles.dockPrimaryText} numberOfLines={1}>
              {hasHearing ? 'Reschedule' : 'Schedule'}
            </Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Confirm Delete Case */}
      <ConfirmDialog
        visible={deleteVisible}
        title="Delete Case Proceeding"
        message={`Are you sure you want to delete ${caseItem.number}? All linked hearings and notes will be unindexed.`}
        confirmText={deleteMutation.isPending ? 'Deleting...' : 'Delete Case'}
        cancelText="Cancel"
        isDestructive
        onConfirm={() => deleteMutation.mutate()}
        onCancel={() => {
          if (!deleteMutation.isPending) setDeleteVisible(false);
        }}
      />

      {/* Confirm Delete Document */}
      <ConfirmDialog
        visible={Boolean(docToDelete)}
        title="Delete Case Document"
        message={`Are you sure you want to delete "${docToDelete?.name}"? It will be removed from ${caseItem.number} and cannot be recovered.`}
        confirmText={
          deleteDocMutation.isPending ? 'Deleting...' : 'Delete Document'
        }
        cancelText="Cancel"
        isDestructive
        onConfirm={() => {
          if (docToDelete) {
            deleteDocMutation.mutate(docToDelete.id);
          }
        }}
        onCancel={() => {
          if (!deleteDocMutation.isPending) setDocToDelete(null);
        }}
      />

      {/* Document Verification Status Sheet */}
      <Modal
        visible={Boolean(docToVerify)}
        transparent
        animationType="fade"
        onRequestClose={() => setDocToVerify(null)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setDocToVerify(null)}
          />
          <View
            style={[
              styles.sheetCard,
              { paddingBottom: Math.max(insets.bottom, spacing.lg) },
            ]}
          >
            <View style={styles.sheetHandle} />

            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Document Verification</Text>
              <TouchableOpacity
                onPress={() => setDocToVerify(null)}
                style={styles.modalCloseCircle}
                accessibilityLabel="Close verification modal"
              >
                <X size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <Text
              style={styles.modalDocName}
              numberOfLines={1}
              ellipsizeMode="middle"
            >
              {docToVerify?.name}
            </Text>
            <Text style={styles.modalSubtitle}>
              Select the compliance status for this court filing:
            </Text>

            <TouchableOpacity
              style={[
                styles.statusOption,
                docToVerify?.verificationStatus === 'Verified' &&
                  styles.statusOptionVerified,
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
              <View style={styles.optionIconVerified}>
                <CheckCircle2
                  size={20}
                  color={colors.successForeground}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.statusOptionTitle}>Verified</Text>
                <Text style={styles.statusOptionDesc}>
                  Legally valid and ready for court presentation.
                </Text>
              </View>
              <View
                style={[
                  styles.radioRing,
                  docToVerify?.verificationStatus === 'Verified' &&
                    styles.radioRingActive,
                ]}
              >
                {docToVerify?.verificationStatus === 'Verified' && (
                  <View style={styles.radioDot} />
                )}
              </View>
            </TouchableOpacity>

            <TouchableOpacity
              style={[
                styles.statusOption,
                docToVerify?.verificationStatus === 'Needs rectification' &&
                  styles.statusOptionRectify,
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
              <View style={styles.optionIconRectify}>
                <AlertCircle
                  size={20}
                  color={colors.warningForeground}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.statusOptionTitle}>
                  Needs rectification
                </Text>
                <Text style={styles.statusOptionDesc}>
                  Defect detected — requires amendment or re-signing.
                </Text>
              </View>
              <View
                style={[
                  styles.radioRing,
                  docToVerify?.verificationStatus === 'Needs rectification' &&
                    styles.radioRingActiveWarn,
                ]}
              >
                {docToVerify?.verificationStatus === 'Needs rectification' && (
                  <View style={styles.radioDotWarn} />
                )}
              </View>
            </TouchableOpacity>

            {updateDocStatusMutation.isPending && (
              <View style={styles.modalSavingRow}>
                <ActivityIndicator size="small" color={colors.primaryDark} />
                <Text style={styles.modalSavingText}>
                  Saving verification status...
                </Text>
              </View>
            )}
          </View>
        </View>
      </Modal>

      {/* Reschedule / Edit Hearing Sheet */}
      <Modal
        visible={rescheduleModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setRescheduleModalVisible(false)}
      >
        <KeyboardAvoidingView
          behavior={Platform.OS === 'ios' ? 'padding' : undefined}
          style={styles.sheetOverlay}
        >
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setRescheduleModalVisible(false)}
          />
          <View
            style={[
              styles.rescheduleSheet,
              {
                maxHeight: Math.max(420, Math.round(windowHeight * 0.88)),
                paddingBottom: Math.max(insets.bottom, spacing.md),
              },
            ]}
          >
            <View style={styles.sheetHandle} />

            <View style={styles.modalHeader}>
              <View style={{ flex: 1, paddingRight: spacing.sm }}>
                <Text style={styles.modalTitle}>Reschedule Hearing</Text>
                <Text style={styles.rescheduleCaseName} numberOfLines={1}>
                  {caseItem.number} · {caseItem.title}
                </Text>
              </View>
              <TouchableOpacity
                onPress={() => setRescheduleModalVisible(false)}
                style={styles.modalCloseCircle}
                accessibilityLabel="Close reschedule modal"
              >
                <X size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>

            <ScrollView
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.rescheduleScrollContent}
              keyboardShouldPersistTaps="handled"
            >
              <DatePickerField
                label="Hearing Date"
                value={editHearingDate}
                onChange={(newIso) => {
                  setEditHearingDate(newIso);
                  setDateError('');
                }}
                error={dateError}
              />

              <View style={styles.quickDateRow}>
                {QUICK_DATE_PRESETS.map((preset) => {
                  const presetIso = toIsoWithOffset(preset.daysOffset);
                  const active = editHearingDate === presetIso;
                  return (
                    <TouchableOpacity
                      key={preset.label}
                      activeOpacity={0.78}
                      style={[
                        styles.quickDateChip,
                        active && styles.quickDateChipActive,
                      ]}
                      onPress={() => {
                        setEditHearingDate(presetIso);
                        setDateError('');
                      }}
                    >
                      <Text
                        style={[
                          styles.quickDateText,
                          active && styles.quickDateTextActive,
                        ]}
                      >
                        +{preset.label}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>

              <View style={{ marginTop: spacing.xs }}>
                <IPhoneTimeWheelPicker
                  label="Hearing Time"
                  value={editHearingTime}
                  onChange={setEditHearingTime}
                  showPresets
                />
              </View>

              <View style={styles.notesSection}>
                <View style={styles.notesHeaderRow}>
                  <View style={styles.notesTitleWithIcon}>
                    <Lock
                      size={12}
                      color={colors.primaryDark}
                    />
                    <Text style={styles.notesLabel}>Personal Notes</Text>
                  </View>
                  <View style={styles.confidentialBadge}>
                    <Text style={styles.confidentialBadgeText}>
                      Advocate Only
                    </Text>
                  </View>
                </View>

                <TextInput
                  style={[
                    styles.notesInput,
                    { minHeight: 84, height: notesInputHeight },
                  ]}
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
                    Strictly confidential advocate notes. Never dispatched via
                    WhatsApp or notifications.
                  </Text>
                  <Text style={styles.characterCountText}>
                    {editPersonalNotes.length} / 500
                  </Text>
                </View>
              </View>

              {/* Urgent Toggle Row */}
              <TouchableOpacity
                style={[
                  styles.urgentToggleRow,
                  editUrgent && styles.urgentToggleRowActive,
                ]}
                onPress={() => setEditUrgent((prev) => !prev)}
                activeOpacity={0.8}
              >
                <View
                  style={[
                    styles.checkbox,
                    editUrgent && styles.checkboxActive,
                  ]}
                >
                  {editUrgent && (
                    <Check size={14} color="#FFFFFF" />
                  )}
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.checkboxLabel}>
                    Urgent / Priority Hearing
                  </Text>
                  <Text style={styles.checkboxSub}>
                    Highlights this date across your dashboard and docket
                  </Text>
                </View>
              </TouchableOpacity>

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
                  title={
                    updateHearingMutation.isPending
                      ? 'Saving...'
                      : 'Save Changes'
                  }
                  variant="primary"
                  size="md"
                  isLoading={updateHearingMutation.isPending}
                  disabled={updateHearingMutation.isPending}
                  onPress={handleSaveSchedule}
                  style={{ flex: 1 }}
                />
              </View>

              {hasHearing && (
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
                  <Text style={styles.clearHearingBtnText}>
                    Clear Scheduled Hearing
                  </Text>
                </TouchableOpacity>
              )}
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </Modal>

      <Modal
        visible={diaryModalVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setDiaryModalVisible(false)}
      >
        <View style={styles.sheetOverlay}>
          <TouchableOpacity
            style={styles.modalBackdrop}
            activeOpacity={1}
            onPress={() => setDiaryModalVisible(false)}
          />
          <View
            style={[
              styles.sheetCard,
              { paddingBottom: Math.max(insets.bottom, spacing.lg) },
            ]}
          >
            <View style={styles.sheetHandle} />
            <View style={styles.modalHeader}>
              <Text style={styles.modalTitle}>Log Case Proceeding</Text>
              <TouchableOpacity
                onPress={() => setDiaryModalVisible(false)}
                style={styles.modalCloseCircle}
              >
                <X size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <TextInput
              style={[styles.notesInput, { marginBottom: spacing.sm }]}
              placeholder="Stage (e.g. Arguments, Cross-Examination)"
              placeholderTextColor={colors.textTertiary}
              value={diaryStage}
              onChangeText={setDiaryStage}
            />
            <TextInput
              style={[styles.notesInput, { minHeight: 84, marginBottom: spacing.sm }]}
              placeholder="Court business / order summary..."
              placeholderTextColor={colors.textTertiary}
              multiline
              value={diaryBusiness}
              onChangeText={setDiaryBusiness}
              textAlignVertical="top"
            />
            <TouchableOpacity
              style={[
                styles.urgentToggleRow,
                diaryAdjourned && styles.urgentToggleRowActive,
              ]}
              onPress={() => setDiaryAdjourned((p) => !p)}
            >
              <View
                style={[styles.checkbox, diaryAdjourned && styles.checkboxActive]}
              >
                {diaryAdjourned && <Check size={14} color="#FFFFFF" />}
              </View>
              <Text style={styles.checkboxLabel}>Matter Adjourned</Text>
            </TouchableOpacity>
            <View style={styles.modalActionButtons}>
              <Button
                title="Cancel"
                variant="outline"
                onPress={() => setDiaryModalVisible(false)}
                style={{ flex: 1 }}
              />
              <Button
                title={addDiaryMutation.isPending ? 'Saving...' : 'Save Entry'}
                isLoading={addDiaryMutation.isPending}
                onPress={() => {
                  if (!diaryBusiness.trim()) {
                    Alert.alert('Required', 'Please enter proceeding summary.');
                    return;
                  }
                  addDiaryMutation.mutate();
                }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      <ClientSelector
        selectedClient={linkedClient || null}
        inlineField={false}
        modalVisible={clientPickerVisible}
        onCloseModal={() => setClientPickerVisible(false)}
        modalTitle={
          caseItem.clientId
            ? 'Change Associated Client'
            : 'Assign Client to Case'
        }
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
        confirmText={
          updateCaseClientMutation.isPending ? 'Updating...' : 'Change Client'
        }
        cancelText="Cancel"
        onConfirm={() => {
          if (pendingClientChange) {
            updateCaseClientMutation.mutate(pendingClientChange.id);
          }
        }}
        onCancel={() => {
          if (!updateCaseClientMutation.isPending) setPendingClientChange(null);
        }}
      />

      <ConfirmDialog
        visible={confirmRemoveClient}
        title="Remove Client Association?"
        message="This will unlink the client from this case without deleting the client record or this case."
        confirmText={
          updateCaseClientMutation.isPending ? 'Removing...' : 'Remove Client'
        }
        cancelText="Keep Client"
        isDestructive
        onConfirm={() => updateCaseClientMutation.mutate(null)}
        onCancel={() => {
          if (!updateCaseClientMutation.isPending) {
            setConfirmRemoveClient(false);
          }
        }}
      />
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    width: '100%',
  },
  tabletShell: {
    maxWidth: 820,
    alignSelf: 'center',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingTop: spacing.xs,
  },

  /* Minimal Editorial Top Bar */
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    gap: spacing.sm,
  },
  navCircleBtn: {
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
  navDeleteBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  topTitleCol: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
  },
  topKicker: {
    fontSize: 9.5,
    lineHeight: 12,
    fontFamily: typography.fontBold,
    color: colors.textTertiary,
    letterSpacing: 1.1,
  },
  topCaseNo: {
    fontSize: 14.5,
    lineHeight: 20,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },

  /* Hero Dossier Card */
  heroCard: {
    backgroundColor: colors.primaryDark,
    borderRadius: 26,
    padding: spacing.lg,
    marginBottom: spacing.md,
    overflow: 'hidden',
    position: 'relative',
    ...shadows.hover,
  },
  heroCardCompact: {
    padding: spacing.md,
    borderRadius: 22,
  },
  heroGlowTop: {
    position: 'absolute',
    top: -45,
    right: -32,
    width: 150,
    height: 150,
    borderRadius: 75,
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
  },
  heroGlowBottom: {
    position: 'absolute',
    bottom: -52,
    left: -32,
    width: 130,
    height: 130,
    borderRadius: 65,
    backgroundColor: 'rgba(226, 221, 231, 0.05)',
  },
  heroMetaTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  heroStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.full,
    borderWidth: 1,
  },
  heroStatusUrgent: {
    backgroundColor: 'rgba(239, 68, 68, 0.22)',
    borderColor: 'rgba(252, 165, 165, 0.35)',
  },
  heroStatusActive: {
    backgroundColor: 'rgba(16, 185, 129, 0.20)',
    borderColor: 'rgba(110, 231, 183, 0.30)',
  },
  heroStatusMuted: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    borderColor: 'rgba(255, 255, 255, 0.18)',
  },
  heroStatusDot: {
    width: 6,
    height: 6,
    borderRadius: 3,
  },
  dotUrgent: {
    backgroundColor: '#FCA5A5',
  },
  dotActive: {
    backgroundColor: '#34D399',
  },
  dotMuted: {
    backgroundColor: '#D4D4D8',
  },
  heroStatusText: {
    fontSize: 10,
    fontFamily: typography.fontBold,
    color: '#FFFFFF',
    letterSpacing: 0.8,
  },
  heroTypeChip: {
    backgroundColor: 'rgba(255, 255, 255, 0.12)',
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.full,
    maxWidth: '58%',
  },
  heroTypeText: {
    fontSize: 10.5,
    fontFamily: typography.fontMedium,
    color: colors.lavenderSoft,
  },
  heroTitle: {
    fontSize: 20,
    lineHeight: 27,
    fontFamily: typography.fontBold,
    color: colors.textInverse,
    letterSpacing: -0.35,
    marginBottom: 6,
  },
  heroTitleCompact: {
    fontSize: 18,
    lineHeight: 24,
  },
  heroCourtRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: spacing.md + 2,
  },
  heroCourtText: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: typography.fontRegular,
    color: colors.lavenderSoft,
  },
  heroStatsBar: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.08)',
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: 'rgba(255, 255, 255, 0.12)',
    paddingVertical: spacing.sm + 2,
  },
  heroStatCell: {
    flex: 1,
    minWidth: 0,
    alignItems: 'center',
    paddingHorizontal: 6,
  },
  heroStatDivider: {
    width: 1,
    height: 24,
    backgroundColor: 'rgba(255, 255, 255, 0.14)',
  },
  heroStatLabel: {
    fontSize: 9,
    fontFamily: typography.fontBold,
    color: colors.lavenderMuted,
    letterSpacing: 0.7,
    marginBottom: 2,
  },
  heroStatValue: {
    fontSize: 12.5,
    fontFamily: typography.fontBold,
    color: '#FFFFFF',
    fontVariant: ['tabular-nums'],
  },

  /* Segmented Control */
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 4,
    marginBottom: spacing.md + 2,
  },
  segmentItem: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 38,
    borderRadius: radii.full,
  },
  segmentItemActive: {
    backgroundColor: colors.card,
    ...Platform.select({
      ios: {
        shadowColor: '#0F172A',
        shadowOffset: { width: 0, height: 2 },
        shadowOpacity: 0.08,
        shadowRadius: 5,
      },
      android: { elevation: 2 },
      default: {},
    }),
  },
  segmentText: {
    fontSize: 13,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  segmentTextActive: {
    color: colors.primaryDark,
    fontFamily: typography.fontBold,
  },
  segmentBadge: {
    minWidth: 20,
    height: 18,
    paddingHorizontal: 6,
    borderRadius: 9,
    backgroundColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segmentBadgeActive: {
    backgroundColor: colors.primaryDark,
  },
  segmentBadgeText: {
    fontSize: 10.5,
    fontFamily: typography.fontBold,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  segmentBadgeTextActive: {
    color: '#FFFFFF',
  },

  /* Section Headers & Body */
  tabBody: {
    gap: spacing.xs,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.xs + 2,
    marginBottom: 6,
    paddingHorizontal: 4,
  },
  sectionTitleWithIcon: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  sectionLabel: {
    fontSize: 10.5,
    fontFamily: typography.fontBold,
    color: colors.textTertiary,
    letterSpacing: 1,
  },
  sectionActionText: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
  },

  /* Ticket-Style Next Hearing Card */
  hearingTicket: {
    flexDirection: 'row',
    alignItems: 'stretch',
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    marginBottom: spacing.sm + 2,
    overflow: 'hidden',
    ...shadows.sm,
  },
  hearingTicketUrgent: {
    borderColor: 'rgba(220, 38, 38, 0.28)',
  },
  ticketStub: {
    width: 78,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: spacing.md,
    paddingHorizontal: 6,
    flexShrink: 0,
  },
  ticketStubDefault: {
    backgroundColor: 'rgba(67, 41, 102, 0.05)',
  },
  ticketStubUrgent: {
    backgroundColor: '#FEF2F2',
  },
  ticketStubEmpty: {
    backgroundColor: colors.surfaceSecondary,
  },
  stubMonth: {
    fontSize: 10,
    fontFamily: typography.fontBold,
    letterSpacing: 0.8,
  },
  stubDay: {
    fontSize: 24,
    lineHeight: 28,
    fontFamily: typography.fontBold,
    fontVariant: ['tabular-nums'],
    letterSpacing: -0.6,
  },
  stubTagPill: {
    paddingHorizontal: 6,
    paddingVertical: 1.5,
    borderRadius: radii.full,
    marginTop: 3,
  },
  stubTagDefault: {
    backgroundColor: colors.lavenderSoft,
  },
  stubTagUrgent: {
    backgroundColor: 'rgba(220, 38, 38, 0.12)',
  },
  stubTagText: {
    fontSize: 8.5,
    fontFamily: typography.fontBold,
    letterSpacing: 0.4,
    fontVariant: ['tabular-nums'],
  },
  stubEmptyText: {
    fontSize: 9,
    fontFamily: typography.fontBold,
    color: colors.textTertiary,
    marginTop: 4,
    letterSpacing: 0.5,
  },
  textUrgent: {
    color: colors.danger,
  },
  textPlum: {
    color: colors.primaryDark,
  },
  textDark: {
    color: colors.textPrimary,
  },
  ticketDivider: {
    width: 1,
    backgroundColor: colors.border,
  },
  ticketRight: {
    flex: 1,
    minWidth: 0,
    justifyContent: 'center',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
  },
  ticketRightTop: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  ticketHeading: {
    fontSize: 15,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    marginBottom: 3,
  },
  ticketTimeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
  },
  ticketTimeText: {
    fontSize: 12.5,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
    flexShrink: 1,
  },
  ticketEditPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 10,
    height: 30,
    borderRadius: radii.full,
    backgroundColor: colors.lavenderSoft,
    borderWidth: 1,
    borderColor: 'rgba(67, 41, 102, 0.14)',
    flexShrink: 0,
  },
  ticketEditText: {
    fontSize: 11.5,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
  },
  priorityNoteRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 8,
    paddingTop: 8,
    borderTopWidth: 1,
    borderTopColor: 'rgba(220, 38, 38, 0.12)',
  },
  priorityNoteText: {
    fontSize: 11,
    fontFamily: typography.fontSemiBold,
    color: colors.danger,
  },

  /* Grouped White Surface Card */
  surfaceCard: {
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.base,
    paddingVertical: spacing.sm + 2,
    marginBottom: spacing.sm + 2,
    ...shadows.sm,
  },
  detailRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    paddingVertical: spacing.xs + 2,
  },
  detailIconBox: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.lavenderSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  judgeMonogramBox: {
    width: 34,
    height: 34,
    borderRadius: 11,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  judgeMonogramText: {
    fontSize: 13,
    fontFamily: typography.fontBold,
    color: colors.primaryDark,
  },
  detailContent: {
    flex: 1,
    minWidth: 0,
  },
  detailLabel: {
    fontSize: 11,
    fontFamily: typography.fontMedium,
    color: colors.textTertiary,
    marginBottom: 1,
  },
  detailValue: {
    fontSize: 14,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  hairlineDivider: {
    height: 1,
    backgroundColor: colors.divider,
    marginVertical: 4,
    marginLeft: 46,
  },

  /* Private Advocate Notes Card */
  notesCard: {
    backgroundColor: '#F8F6FB',
    borderRadius: 20,
    borderWidth: 1,
    borderColor: 'rgba(67, 41, 102, 0.14)',
    padding: spacing.base,
    marginBottom: spacing.sm + 2,
  },
  notesCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: spacing.xs + 2,
  },
  privateBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: 'rgba(67, 41, 102, 0.12)',
    paddingHorizontal: 8,
    paddingVertical: 3,
    borderRadius: radii.full,
  },
  privateBadgeText: {
    fontSize: 10,
    fontFamily: typography.fontBold,
    color: colors.primaryDark,
    letterSpacing: 0.25,
  },
  notesBodyText: {
    fontSize: 13.5,
    lineHeight: 20,
    fontFamily: typography.fontRegular,
    color: colors.textPrimary,
  },
  notesPlaceholder: {
    fontSize: 13,
    lineHeight: 19,
    fontFamily: typography.fontRegular,
    color: colors.textTertiary,
    fontStyle: 'italic',
  },

  /* Client Record Card */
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
  clientHeaderRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingVertical: 4,
  },
  clientAvatar: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  clientAvatarText: {
    fontSize: 15,
    fontFamily: typography.fontBold,
  },
  clientHeaderInfo: {
    flex: 1,
    minWidth: 0,
  },
  clientNameText: {
    fontSize: 15.5,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  clientMetaLine: {
    fontSize: 12,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  unlinkCircleBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  missingClientBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.warningLight,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    borderRadius: radii.md,
    padding: spacing.sm,
    marginTop: spacing.sm,
  },
  missingClientText: {
    flex: 1,
    fontSize: 11.5,
    lineHeight: 16,
    fontFamily: typography.fontMedium,
    color: colors.warningForeground,
  },
  clientPillRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs + 2,
    marginTop: spacing.md,
    paddingTop: spacing.sm + 2,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  clientPillBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 32,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radii.full,
    backgroundColor: colors.lavenderSoft,
    borderWidth: 1,
    borderColor: 'rgba(67, 41, 102, 0.14)',
  },
  clientPillText: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
  },
  clientPillMuted: {
    backgroundColor: colors.surfaceSecondary,
    borderColor: colors.border,
  },
  clientPillMutedText: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  unassignedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    paddingVertical: 4,
  },
  unassignedLeft: {
    flex: 1,
    minWidth: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
  },
  unassignedIconBox: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  unassignedTitle: {
    fontSize: 14,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  unassignedSub: {
    fontSize: 11.5,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
  },
  assignClientBtn: {
    height: 34,
    paddingHorizontal: spacing.md,
    borderRadius: radii.full,
    backgroundColor: colors.primaryDark,
    alignItems: 'center',
    justifyContent: 'center',
  },
  assignClientBtnText: {
    fontSize: 12.5,
    fontFamily: typography.fontSemiBold,
    color: '#FFFFFF',
  },

  /* Opposing Parties Card */
  partyRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    paddingVertical: 4,
  },
  partyBadge: {
    width: 32,
    height: 32,
    borderRadius: 10,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  partyBadgePetitioner: {
    backgroundColor: colors.lavenderSoft,
  },
  partyBadgeRespondent: {
    backgroundColor: '#F4F4F5',
    borderWidth: 1,
    borderColor: colors.border,
  },
  partyBadgeTextPet: {
    fontSize: 12,
    fontFamily: typography.fontBold,
    color: colors.primaryDark,
  },
  partyBadgeTextRes: {
    fontSize: 12,
    fontFamily: typography.fontBold,
    color: colors.textSecondary,
  },
  partyContent: {
    flex: 1,
    minWidth: 0,
  },
  partyRole: {
    fontSize: 11,
    fontFamily: typography.fontMedium,
    color: colors.textTertiary,
    marginBottom: 1,
  },
  partyName: {
    fontSize: 14,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  vsDividerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    marginVertical: spacing.xs + 2,
  },
  vsLine: {
    flex: 1,
    height: 1,
    backgroundColor: colors.divider,
  },
  vsPill: {
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  vsText: {
    fontSize: 9.5,
    fontFamily: typography.fontBold,
    color: colors.textTertiary,
    letterSpacing: 0.8,
  },

  /* Documents Tab */
  docStatsCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.sm + 4,
    marginBottom: spacing.md,
    ...shadows.sm,
  },
  docStatCell: {
    flex: 1,
    alignItems: 'center',
  },
  docStatDivider: {
    width: 1,
    height: 24,
    backgroundColor: colors.border,
  },
  docStatVal: {
    fontSize: 18,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    fontVariant: ['tabular-nums'],
  },
  docStatLbl: {
    fontSize: 10.5,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
    marginTop: 1,
  },
  uploadZone: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    backgroundColor: '#F8F6FB',
    borderRadius: 18,
    borderWidth: 1.5,
    borderStyle: 'dashed',
    borderColor: 'rgba(67, 41, 102, 0.28)',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    marginBottom: spacing.sm + 2,
  },
  uploadIconCircle: {
    width: 42,
    height: 42,
    borderRadius: 14,
    backgroundColor: colors.lavenderSoft,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  uploadTextCol: {
    flex: 1,
    minWidth: 0,
  },
  uploadTitle: {
    fontSize: 14,
    fontFamily: typography.fontBold,
    color: colors.primaryDark,
  },
  uploadSub: {
    fontSize: 11.5,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginTop: 1,
  },
  docsStateCard: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.xl,
  },
  docsLoadingText: {
    fontSize: 13,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  docsEmptyCard: {
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.card,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: colors.border,
    paddingVertical: spacing.xl,
    paddingHorizontal: spacing.lg,
  },
  emptyDocCircle: {
    width: 52,
    height: 52,
    borderRadius: 26,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
  docsEmptyTitle: {
    fontSize: 15,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    marginBottom: 4,
  },
  docsEmptySubtitle: {
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    textAlign: 'center',
    maxWidth: 270,
  },
  docsList: {
    gap: spacing.sm + 2,
  },
  docCard: {
    backgroundColor: colors.card,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    ...shadows.sm,
  },
  docTopRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm + 2,
  },
  docBadgeBox: {
    width: 46,
    height: 52,
    borderRadius: 13,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 1,
    flexShrink: 0,
  },
  docBadgeExt: {
    fontSize: 8.5,
    fontFamily: typography.fontBold,
    letterSpacing: 0.4,
  },
  docInfoCol: {
    flex: 1,
    minWidth: 0,
  },
  docName: {
    fontSize: 14,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  docMeta: {
    fontSize: 11.5,
    fontFamily: typography.fontRegular,
    color: colors.textTertiary,
    fontVariant: ['tabular-nums'],
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: 7,
    paddingVertical: 3,
    paddingHorizontal: 9,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSecondary,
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
    fontSize: 10.5,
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
  docActionBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs + 2,
    marginTop: spacing.md,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  docActionPill: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 5,
    height: 34,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  docActionText: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
  },
  docActionTextMuted: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  docDeletePill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#FEF2F2',
    borderWidth: 1,
    borderColor: '#FECACA',
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },

  /* Sticky Bottom Dock */
  stickyDock: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    paddingTop: spacing.sm + 2,
    paddingHorizontal: 2,
    backgroundColor: colors.background,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  dockSecondaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...shadows.sm,
  },
  dockSecondaryText: {
    fontSize: 13.5,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
  },
  dockPrimaryBtn: {
    flex: 1,
    height: 46,
    borderRadius: 23,
    backgroundColor: colors.primaryDark,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    ...shadows.hover,
  },
  dockPrimaryText: {
    fontSize: 13.5,
    fontFamily: typography.fontSemiBold,
    color: '#FFFFFF',
  },
  btnDisabled: {
    opacity: 0.6,
  },

  /* Sheet Modals */
  sheetOverlay: {
    flex: 1,
    justifyContent: 'flex-end',
    alignItems: 'center',
  },
  modalBackdrop: {
    position: 'absolute',
    top: 0,
    right: 0,
    bottom: 0,
    left: 0,
    backgroundColor: 'rgba(18, 9, 28, 0.48)',
  },
  sheetHandle: {
    width: 38,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
    alignSelf: 'center',
    marginBottom: spacing.md,
  },
  sheetCard: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm + 4,
    ...shadows.modal,
  },
  rescheduleSheet: {
    width: '100%',
    maxWidth: 480,
    backgroundColor: colors.surface,
    borderTopLeftRadius: 26,
    borderTopRightRadius: 26,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm + 4,
    ...shadows.modal,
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
    letterSpacing: -0.25,
  },
  modalCloseCircle: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalDocName: {
    fontSize: 13,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
    marginBottom: 4,
  },
  modalSubtitle: {
    fontSize: 12.5,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginBottom: spacing.md,
  },
  statusOption: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    padding: spacing.md,
    borderRadius: 16,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.background,
    marginBottom: spacing.sm,
  },
  statusOptionVerified: {
    borderColor: colors.successBorder,
    backgroundColor: colors.successLight,
  },
  statusOptionRectify: {
    borderColor: colors.warningBorder,
    backgroundColor: colors.warningLight,
  },
  optionIconVerified: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.successLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  optionIconRectify: {
    width: 38,
    height: 38,
    borderRadius: 12,
    backgroundColor: colors.warningLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusOptionTitle: {
    fontSize: 14,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    marginBottom: 2,
  },
  statusOptionDesc: {
    fontSize: 11.5,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    lineHeight: 15,
  },
  radioRing: {
    width: 20,
    height: 20,
    borderRadius: 10,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioRingActive: {
    borderColor: colors.successForeground,
  },
  radioRingActiveWarn: {
    borderColor: colors.warningForeground,
  },
  radioDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.successForeground,
  },
  radioDotWarn: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.warningForeground,
  },
  modalSavingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.xs,
  },
  modalSavingText: {
    fontSize: 12,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },

  /* Reschedule Form */
  rescheduleScrollContent: {
    gap: spacing.xs,
    paddingTop: spacing.xs,
    paddingBottom: spacing.sm,
  },
  rescheduleCaseName: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.textSecondary,
    marginTop: 2,
  },
  quickDateRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.xs,
    marginTop: 4,
    marginBottom: spacing.xxs,
  },
  quickDateChip: {
    paddingVertical: 6,
    paddingHorizontal: 12,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.full,
    borderWidth: 1,
    borderColor: colors.border,
  },
  quickDateChipActive: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
  },
  quickDateText: {
    fontSize: 11.5,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
  },
  quickDateTextActive: {
    color: '#FFFFFF',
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
    gap: 5,
  },
  notesLabel: {
    fontSize: 11,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
    textTransform: 'uppercase',
    letterSpacing: 0.6,
  },
  confidentialBadge: {
    backgroundColor: colors.lavenderSoft,
    paddingHorizontal: 8,
    paddingVertical: 2.5,
    borderRadius: radii.full,
  },
  confidentialBadgeText: {
    fontSize: 10,
    fontFamily: typography.fontBold,
    color: colors.primaryDark,
  },
  notesInput: {
    backgroundColor: colors.inputBackground,
    borderWidth: 1,
    borderColor: colors.inputBorder,
    borderRadius: 14,
    padding: spacing.sm + 4,
    fontSize: 13.5,
    color: colors.textPrimary,
    fontFamily: typography.fontRegular,
    lineHeight: 19,
  },
  notesFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginTop: 5,
    gap: spacing.sm,
  },
  notesDisclaimerText: {
    fontSize: 10.5,
    fontFamily: typography.fontRegular,
    color: colors.textTertiary,
    flex: 1,
    lineHeight: 14,
  },
  characterCountText: {
    fontSize: 11,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
    fontVariant: ['tabular-nums'],
  },
  urgentToggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 2,
    padding: spacing.sm + 3,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    marginTop: spacing.xs,
  },
  urgentToggleRowActive: {
    borderColor: 'rgba(220, 38, 38, 0.30)',
    backgroundColor: '#FEF2F2',
  },
  checkbox: {
    width: 22,
    height: 22,
    borderRadius: 7,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.card,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  checkboxActive: {
    backgroundColor: colors.danger,
    borderColor: colors.danger,
  },
  checkboxLabel: {
    fontSize: 13,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  checkboxSub: {
    fontSize: 11,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginTop: 1,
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
    fontFamily: typography.fontSemiBold,
    color: colors.danger,
    textDecorationLine: 'underline',
  },
});
