import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  FlatList,
  Modal,
  Alert,
  RefreshControl,
  ActivityIndicator,
  Platform,
  Image,
} from 'react-native';
import * as DocumentPicker from 'expo-document-picker';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  FileText,
  Upload,
  Search,
  Download,
  Trash2,
  Eye,
  X,
  File,
  Image as ImageIcon,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Clock,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { AppHeader } from '@/components/layout/AppHeader';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { ConfirmDialog } from '@/components/ui/ConfirmDialog';
import { EmptyState } from '@/components/ui/EmptyState';
import { LoadingState } from '@/components/ui/LoadingState';
import { ErrorState } from '@/components/ui/ErrorState';
import { documentsService } from '@/services/documents.service';
import { DocumentRecord, DocumentVerificationStatus } from '@/types';
import { colors, spacing, typography, radii, shadows } from '@/theme';

export default function DocumentsScreen() {
  const queryClient = useQueryClient();
  const [activeFilter, setActiveFilter] = useState('All Files');
  const [searchQuery, setSearchQuery] = useState('');
  const [docToDelete, setDocToDelete] = useState<DocumentRecord | null>(null);
  const [docToVerify, setDocToVerify] = useState<DocumentRecord | null>(null);
  const [previewDoc, setPreviewDoc] = useState<DocumentRecord | null>(null);

  // Granular action loading tracking per document card
  const [actionLoadingId, setActionLoadingId] = useState<string | null>(null);
  const [actionType, setActionType] = useState<'view' | 'download' | 'delete' | null>(null);

  const filters = ['All Files', 'PDFs', 'Documents', 'Images'];

  const {
    data: documents = [],
    isLoading,
    isError,
    error,
    refetch,
    isRefetching,
  } = useQuery({
    queryKey: ['documents', activeFilter, searchQuery],
    queryFn: () => documentsService.getDocuments(activeFilter, searchQuery),
  });

  const uploadMutation = useMutation({
    mutationFn: (params: {
      name: string;
      caseNumber: string;
      clientName?: string;
      category: string;
      fileUri: string;
      fileSize?: number;
      mimeType?: string;
    }) => documentsService.uploadDocument(params),
    onSuccess: (newDoc) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      Alert.alert('Upload Successful', `${newDoc.name} securely added to vault.`);
    },
    onError: (err: Error) => {
      Alert.alert('Upload Failed', err.message);
    },
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => documentsService.deleteDocument(id),
    onSuccess: (deletedDoc) => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      setDocToDelete(null);
      Alert.alert('Document Deleted', `"${deletedDoc.name}" has been permanently purged from your vault.`);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Failed to delete document from legal vault.';
      Alert.alert('Delete Failed', msg);
    },
  });

  const updateVerificationMutation = useMutation({
    mutationFn: (params: { id: string; status: DocumentVerificationStatus }) =>
      documentsService.updateVerificationStatus(params.id, params.status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['documents'] });
      setDocToVerify(null);
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Failed to update verification status.';
      Alert.alert('Update Failed', msg);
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
        uploadMutation.mutate({
          name: file.name,
          caseNumber: 'General Proceeding',
          clientName: 'General Repository',
          category: 'Legal Filing',
          fileUri: file.uri,
          fileSize: file.size,
          mimeType: file.mimeType,
        });
      }
    } catch {
      Alert.alert('Picker Error', 'Unable to access document from device storage.');
    }
  };

  /**
   * Action 1: View Document (Eye button)
   */
  const handleView = async (docItem: DocumentRecord) => {
    if (actionLoadingId) return;
    setActionLoadingId(docItem.id);
    setActionType('view');
    try {
      const isImg = ['JPG', 'JPEG', 'PNG'].includes(docItem.type.toUpperCase());
      if (isImg) {
        // Render in in-app modal with full image preview
        setPreviewDoc(docItem);
      } else {
        const res = await documentsService.viewDocument(docItem);
        if (Platform.OS !== 'web') {
          // If native viewer didn't open external intent, open preview modal as fallback
          if (!res.success) {
            setPreviewDoc(docItem);
          }
        }
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not open document viewer.';
      Alert.alert('Unable to Open Document', msg);
    } finally {
      setActionLoadingId(null);
      setActionType(null);
    }
  };

  /**
   * Action 2: Download & Share Document (Download/Share button)
   */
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

  const getFileIcon = (type: string) => {
    const t = type.toUpperCase();
    if (t === 'JPG' || t === 'JPEG' || t === 'PNG') {
      return <ImageIcon size={20} color={colors.warning} />;
    }
    if (t === 'PDF') {
      return <FileText size={20} color={colors.danger} />;
    }
    return <File size={20} color={colors.primary} />;
  };

  return (
    <ScreenContainer>
      <AppHeader
        title="Documents"
        subtitle="Secure legal repository & filings"
        showBack
        rightAction={
          <Button
            title="Upload"
            size="sm"
            isLoading={uploadMutation.isPending}
            leftIcon={<Upload size={14} color={colors.primaryForeground} />}
            onPress={handlePickDocument}
          />
        }
      />

      {/* Search Input */}
      <Input
        placeholder="Search documents by name, case, or client..."
        value={searchQuery}
        onChangeText={setSearchQuery}
        leftIcon={<Search size={16} color={colors.textSecondary} />}
        containerStyle={{ marginBottom: spacing.xs }}
      />

      {/* Filter Tabs */}
      <View style={styles.filterRow}>
        {filters.map((f) => (
          <TouchableOpacity
            key={f}
            activeOpacity={0.7}
            style={[styles.filterPill, activeFilter === f && styles.filterPillActive]}
            onPress={() => setActiveFilter(f)}
          >
            <Text
              style={[
                styles.filterPillText,
                activeFilter === f && styles.filterPillTextActive,
              ]}
            >
              {f}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      {isLoading ? (
        <LoadingState message="Loading documents vault..." />
      ) : isError ? (
        <ErrorState
          title="Documents Unavailable"
          message={error?.message || 'Failed to retrieve documents.'}
          onRetry={() => refetch()}
        />
      ) : (
        /* Documents List */
        <FlatList
          data={documents}
          keyExtractor={(item) => item.id}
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
          contentContainerStyle={styles.listContent}
          ListEmptyComponent={
            <EmptyState
              title="No Documents Found"
              description={
                searchQuery
                  ? `No filing matching "${searchQuery}" was found.`
                  : 'Your legal repository is empty. Upload court filings or exhibits above.'
              }
              actionTitle="Upload Document"
              onAction={handlePickDocument}
            />
          }
          renderItem={({ item }) => (
            <View style={styles.docCard}>
              <View style={styles.iconCircle}>{getFileIcon(item.type)}</View>

              <View style={styles.docInfo}>
                <Text style={styles.docName} numberOfLines={1}>
                  {item.name}
                </Text>
                <Text style={styles.docMeta} numberOfLines={1}>
                  {item.case} • {item.client}
                </Text>
                <Text style={styles.docSub}>
                  {item.size} • {item.date} • {item.category}
                </Text>

                {/* Verification Status Control */}
                <TouchableOpacity
                  activeOpacity={0.7}
                  onPress={() => setDocToVerify(item)}
                  style={[
                    styles.statusPill,
                    item.verificationStatus === 'Verified' && styles.statusPillVerified,
                    item.verificationStatus === 'Needs rectification' && styles.statusPillRectify,
                  ]}
                  accessibilityRole="button"
                  accessibilityLabel={`Verification status: ${item.verificationStatus || 'Not reviewed'}. Tap to change.`}
                >
                  {item.verificationStatus === 'Verified' ? (
                    <CheckCircle2 size={12} color={colors.success} />
                  ) : item.verificationStatus === 'Needs rectification' ? (
                    <AlertCircle size={12} color={colors.warning} />
                  ) : (
                    <Clock size={12} color={colors.textTertiary} />
                  )}
                  <Text
                    style={[
                      styles.statusPillText,
                      item.verificationStatus === 'Verified' && styles.statusTextVerified,
                      item.verificationStatus === 'Needs rectification' && styles.statusTextRectify,
                    ]}
                  >
                    {item.verificationStatus || 'Not reviewed'}
                  </Text>
                </TouchableOpacity>
              </View>

              <View style={styles.actions}>
                {/* 1. Eye (View) Action */}
                <TouchableOpacity
                  onPress={() => handleView(item)}
                  style={styles.actionBtn}
                  accessibilityLabel={`View ${item.name}`}
                  disabled={actionLoadingId !== null}
                >
                  {actionLoadingId === item.id && actionType === 'view' ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Eye size={18} color={colors.textSecondary} />
                  )}
                </TouchableOpacity>

                {/* 2. Download / Share Action */}
                <TouchableOpacity
                  onPress={() => handleDownloadAndShare(item)}
                  style={styles.actionBtn}
                  accessibilityLabel={`Download or share ${item.name}`}
                  disabled={actionLoadingId !== null}
                >
                  {actionLoadingId === item.id && actionType === 'download' ? (
                    <ActivityIndicator size="small" color={colors.primary} />
                  ) : (
                    <Download size={18} color={colors.textSecondary} />
                  )}
                </TouchableOpacity>

                {/* 3. Delete Action */}
                <TouchableOpacity
                  onPress={() => setDocToDelete(item)}
                  style={styles.actionBtn}
                  accessibilityLabel={`Delete ${item.name}`}
                  disabled={actionLoadingId !== null || deleteMutation.isPending}
                >
                  {deleteMutation.isPending && docToDelete?.id === item.id ? (
                    <ActivityIndicator size="small" color={colors.danger} />
                  ) : (
                    <Trash2 size={18} color={colors.textTertiary} />
                  )}
                </TouchableOpacity>
              </View>
            </View>
          )}
        />
      )}

      {/* Delete Confirmation */}
      <ConfirmDialog
        visible={!!docToDelete}
        title="Delete Document"
        message={`Are you sure you want to delete "${docToDelete?.name}"? This file and its metadata will be permanently purged from your legal vault.`}
        confirmText={deleteMutation.isPending ? 'Deleting...' : 'Delete Document'}
        cancelText="Cancel"
        isDestructive
        onConfirm={() => {
          if (docToDelete) deleteMutation.mutate(docToDelete.id);
        }}
        onCancel={() => {
          if (!deleteMutation.isPending) {
            setDocToDelete(null);
          }
        }}
      />

      {/* Document Verification Status Selector Modal */}
      <Modal
        visible={Boolean(docToVerify)}
        transparent
        animationType="fade"
        onRequestClose={() => setDocToVerify(null)}
      >
        <TouchableOpacity
          style={styles.verifyModalOverlay}
          activeOpacity={1}
          onPress={() => setDocToVerify(null)}
        >
          <View
            style={styles.verifyModalContent}
            onStartShouldSetResponder={() => true}
          >
            <View style={styles.verifyModalHeader}>
              <Text style={styles.verifyModalTitle}>Document Verification</Text>
              <TouchableOpacity
                onPress={() => setDocToVerify(null)}
                style={{ padding: spacing.xs }}
                accessibilityLabel="Close verification modal"
              >
                <X size={18} color={colors.textSecondary} />
              </TouchableOpacity>
            </View>
            <Text style={styles.verifyDocName} numberOfLines={1} ellipsizeMode="middle">
              {docToVerify?.name}
            </Text>
            <Text style={styles.verifySubtitle}>
              Select the legal compliance status for this document:
            </Text>

            <TouchableOpacity
              style={[
                styles.statusOption,
                docToVerify?.verificationStatus === 'Verified' && styles.statusOptionSelected,
              ]}
              disabled={updateVerificationMutation.isPending}
              onPress={() => {
                if (docToVerify) {
                  updateVerificationMutation.mutate({
                    id: docToVerify.id,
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
              disabled={updateVerificationMutation.isPending}
              onPress={() => {
                if (docToVerify) {
                  updateVerificationMutation.mutate({
                    id: docToVerify.id,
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

            {updateVerificationMutation.isPending && (
              <View style={styles.verifySavingRow}>
                <ActivityIndicator size="small" color={colors.primary} />
                <Text style={styles.verifySavingText}>Saving status to Cloud Firestore...</Text>
              </View>
            )}
          </View>
        </TouchableOpacity>
      </Modal>

      {/* Document Quick Preview Bottom Sheet */}
      <BottomSheet
        visible={!!previewDoc}
        onClose={() => setPreviewDoc(null)}
        title={previewDoc?.name || 'Document Preview'}
        scrollable
        footer={
          previewDoc ? (
            <View style={styles.previewActions}>
              <Button
                title="External View"
                variant="outline"
                leftIcon={<ExternalLink size={14} color={colors.primary} />}
                style={{ flex: 1, marginRight: spacing.sm }}
                onPress={() => {
                  const doc = previewDoc;
                  setPreviewDoc(null);
                  handleView(doc);
                }}
              />
              <Button
                title="Download / Share"
                leftIcon={<Download size={14} color={colors.primaryForeground} />}
                style={{ flex: 1 }}
                onPress={() => {
                  const doc = previewDoc;
                  setPreviewDoc(null);
                  handleDownloadAndShare(doc);
                }}
              />
            </View>
          ) : undefined
        }
      >
        {previewDoc && (
          <View style={styles.previewBody}>
            {/* Image rendering if preview is an image */}
            {['JPG', 'JPEG', 'PNG'].includes(previewDoc.type.toUpperCase()) && previewDoc.fileUri ? (
              <View style={styles.imagePreviewContainer}>
                <Image
                  source={{ uri: previewDoc.fileUri }}
                  style={styles.previewImage}
                  resizeMode="contain"
                />
              </View>
            ) : (
              <View style={styles.previewIconBox}>
                {getFileIcon(previewDoc.type)}
                <Text style={styles.previewTypeName}>{previewDoc.type} Document</Text>
                <Text style={styles.previewMeta}>
                  {previewDoc.size} • Uploaded {previewDoc.date}
                </Text>
              </View>
            )}

            <View style={styles.previewDetailRow}>
              <Text style={styles.previewLabel}>Associated Case</Text>
              <Text style={styles.previewValue}>{previewDoc.case}</Text>
            </View>
            <View style={styles.previewDetailRow}>
              <Text style={styles.previewLabel}>Client</Text>
              <Text style={styles.previewValue}>{previewDoc.client}</Text>
            </View>
            <View style={styles.previewDetailRow}>
              <Text style={styles.previewLabel}>Category</Text>
              <Text style={styles.previewValue}>{previewDoc.category}</Text>
            </View>
          </View>
        )}
      </BottomSheet>
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  filterRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginBottom: spacing.md,
  },
  filterPill: {
    paddingVertical: spacing.xs + 2,
    paddingHorizontal: spacing.sm + 4,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSecondary,
  },
  filterPillActive: {
    backgroundColor: colors.primary,
  },
  filterPillText: {
    fontSize: 11,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  filterPillTextActive: {
    color: colors.white,
    fontFamily: typography.fontBold,
  },
  listContent: {
    paddingBottom: spacing.xxl,
  },
  docCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    padding: spacing.sm + 4,
    borderRadius: radii.md,
    marginBottom: spacing.sm,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadows.sm,
    minWidth: 0,
  },
  iconCircle: {
    width: 40,
    height: 40,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  docInfo: {
    flex: 1,
    minWidth: 0,
    marginRight: spacing.xs,
  },
  docName: {
    fontSize: 13,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  docMeta: {
    fontSize: 11,
    color: colors.primary,
    fontFamily: typography.fontMedium,
    marginTop: 2,
  },
  docSub: {
    fontSize: 10,
    color: colors.textSecondary,
    marginTop: 2,
  },
  actions: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    flexShrink: 0,
  },
  actionBtn: {
    padding: 6,
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'flex-end',
  },
  modalContent: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radii.xl,
    borderTopRightRadius: radii.xl,
    padding: spacing.lg,
    maxHeight: '80%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.md,
  },
  modalTitle: {
    fontSize: 16,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    flex: 1,
    marginRight: spacing.sm,
  },
  modalCloseBtn: {
    padding: spacing.xs,
  },
  previewBody: {
    gap: spacing.md,
  },
  previewIconBox: {
    alignItems: 'center',
    paddingVertical: spacing.lg,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.lg,
  },
  previewTypeName: {
    fontSize: 14,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
    marginTop: spacing.xs,
  },
  previewMeta: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  previewDetailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    gap: spacing.sm,
  },
  previewLabel: {
    fontSize: 12,
    color: colors.textSecondary,
  },
  previewValue: {
    flex: 1,
    textAlign: 'right',
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  previewActions: {
    flexDirection: 'row',
    marginTop: spacing.md,
  },
  imagePreviewContainer: {
    width: '100%',
    height: 200,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.lg,
    overflow: 'hidden',
    alignItems: 'center',
    justifyContent: 'center',
  },
  previewImage: {
    width: '100%',
    height: '100%',
  },
  statusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    alignSelf: 'flex-start',
    marginTop: 6,
    paddingVertical: 2,
    paddingHorizontal: 8,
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
  verifyModalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: spacing.lg,
  },
  verifyModalContent: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: colors.surface,
    borderRadius: radii.lg,
    padding: spacing.lg,
    ...shadows.modal,
  },
  verifyModalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: spacing.xs,
  },
  verifyModalTitle: {
    fontSize: 16,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  verifyDocName: {
    fontSize: 13,
    fontFamily: typography.fontSemiBold,
    color: colors.primary,
    marginBottom: spacing.xs,
  },
  verifySubtitle: {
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
  verifySavingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    marginTop: spacing.sm,
  },
  verifySavingText: {
    fontSize: 12,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
});
