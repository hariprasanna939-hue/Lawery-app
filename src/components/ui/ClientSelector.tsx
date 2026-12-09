import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  TextInput,
  FlatList,
  ActivityIndicator,
  Platform,
} from 'react-native';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import {
  User,
  Search,
  Plus,
  Check,
  X,
  Phone,
  Mail,
  ChevronRight,
  AlertTriangle,
} from 'lucide-react-native';
import { clientsService, normalizePhoneDigits } from '@/services/clients.service';
import { ClientRecord } from '@/types';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { BottomSheet } from '@/components/ui/BottomSheet';
import { colors, spacing, typography, radii } from '@/theme';

interface ClientSelectorProps {
  /** Currently selected client object (if resolved) */
  selectedClient?: ClientRecord | null;
  /** Called when user selects a client or clears selection */
  onSelectClient: (client: ClientRecord | null) => void;
  /** Render the compact field + selected preview card inline (true in Add Case) */
  inlineField?: boolean;
  /** Optional external modal visibility control (used in Case Details Edit Client) */
  modalVisible?: boolean;
  onCloseModal?: () => void;
  /** Optional title override for the selector modal */
  modalTitle?: string;
}

export const ClientSelector: React.FC<ClientSelectorProps> = ({
  selectedClient,
  onSelectClient,
  inlineField = true,
  modalVisible: controlledVisible,
  onCloseModal,
  modalTitle = 'Select Client',
}) => {
  const queryClient = useQueryClient();
  const [internalPickerOpen, setInternalPickerOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Inline Add New Client modal state
  const [addClientOpen, setAddClientOpen] = useState(false);
  const [firstName, setFirstName] = useState('');
  const [lastName, setLastName] = useState('');
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [clientType, setClientType] = useState<'individual' | 'corporate' | 'government'>('individual');
  const [duplicateMatch, setDuplicateMatch] = useState<ClientRecord | null>(null);
  const [formError, setFormError] = useState('');
  const [justLinkedMessage, setJustLinkedMessage] = useState('');

  const isPickerOpen = controlledVisible !== undefined ? controlledVisible : internalPickerOpen;

  const closePicker = () => {
    setSearchQuery('');
    if (onCloseModal) {
      onCloseModal();
    } else {
      setInternalPickerOpen(false);
    }
  };

  const openPicker = () => {
    setSearchQuery('');
    setInternalPickerOpen(true);
  };

  const { data: clients = [], isLoading } = useQuery({
    queryKey: ['clients'],
    queryFn: () => clientsService.getClients(),
  });

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return clients;
    const qDigits = normalizePhoneDigits(searchQuery);
    return clients.filter((c) => {
      const nameMatch = (c.name || '').toLowerCase().includes(q);
      const emailMatch = (c.email || '').toLowerCase().includes(q);
      const phoneMatch = (c.phone || '').toLowerCase().includes(q);
      const digitsMatch = qDigits.length >= 3 && normalizePhoneDigits(c.phone || '').includes(qDigits);
      return nameMatch || emailMatch || phoneMatch || digitsMatch;
    });
  }, [clients, searchQuery]);

  const resetAddClientForm = () => {
    setFirstName('');
    setLastName('');
    setEmail('');
    setPhone('');
    setClientType('individual');
    setDuplicateMatch(null);
    setFormError('');
  };

  const createClientMutation = useMutation({
    mutationFn: async () => {
      return clientsService.createClient({
        firstName: firstName.trim(),
        lastName: lastName.trim(),
        email: email.trim(),
        phone: phone.trim(),
        clientType,
        status: 'Active',
      });
    },
    onSuccess: (newClient) => {
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      onSelectClient(newClient);
      setJustLinkedMessage('Client added successfully and linked to this case.');
      setAddClientOpen(false);
      resetAddClientForm();
      closePicker();
    },
    onError: (err: unknown) => {
      const msg = err instanceof Error ? err.message : 'Unable to save new client.';
      setFormError(msg);
    },
  });

  const handleAttemptCreateClient = async () => {
    if (!firstName.trim() || !lastName.trim() || !email.trim() || !phone.trim()) {
      setFormError('Please fill in first name, last name, email, and phone number.');
      return;
    }

    setFormError('');
    try {
      const existing = await clientsService.findDuplicateClient(email.trim(), phone.trim());
      if (existing) {
        setDuplicateMatch(existing);
        return;
      }
    } catch {
      // Non-blocking lookup fallback
    }

    createClientMutation.mutate();
  };

  const handleUseExistingDuplicate = () => {
    if (!duplicateMatch) return;
    onSelectClient(duplicateMatch);
    setAddClientOpen(false);
    resetAddClientForm();
    closePicker();
  };

  const handleOpenAddClient = () => {
    resetAddClientForm();
    setAddClientOpen(true);
  };

  return (
    <View>
      {inlineField && (
        <View style={styles.sectionContainer}>
          <Text style={styles.sectionHeading}>Client Information</Text>
          <Text style={styles.fieldLabel}>Select Client</Text>

          <TouchableOpacity
            testID="client-selector-trigger"
            style={styles.selectorField}
            onPress={openPicker}
            activeOpacity={0.75}
            accessibilityRole="button"
            accessibilityLabel="Select Client"
          >
            <View style={styles.selectorIconBadge}>
              <User size={16} color={colors.primary} />
            </View>
            <View style={styles.selectorTextWrap}>
              {selectedClient ? (
                <Text style={styles.selectorValue} numberOfLines={1}>
                  {`${selectedClient.name}${selectedClient.phone ? ` — ${selectedClient.phone}` : ''}`}
                </Text>
              ) : (
                <Text style={styles.selectorPlaceholder} numberOfLines={1}>
                  Search or select a client
                </Text>
              )}
            </View>
            <ChevronRight size={18} color={colors.textTertiary} />
          </TouchableOpacity>

          {/* Two clear options: Select Existing Client & Add New Client */}
          <View style={styles.optionPillsRow}>
            <TouchableOpacity
              testID="option-select-existing-client"
              style={styles.optionPillBtn}
              onPress={openPicker}
              activeOpacity={0.75}
            >
              <Search size={14} color={colors.primary} />
              <Text style={styles.optionPillText}>Select Existing Client</Text>
            </TouchableOpacity>
            <TouchableOpacity
              testID="inline-add-new-client-btn"
              style={[styles.optionPillBtn, styles.optionPillBtnPrimary]}
              onPress={handleOpenAddClient}
              activeOpacity={0.75}
            >
              <Plus size={14} color={colors.primaryForeground} />
              <Text style={styles.optionPillTextPrimary}>Add New Client</Text>
            </TouchableOpacity>
          </View>

          {justLinkedMessage && selectedClient ? (
            <View style={styles.successBanner} testID="client-linked-success-banner">
              <Check size={14} color={colors.success} />
              <Text style={styles.successBannerText}>{justLinkedMessage}</Text>
            </View>
          ) : null}

          {/* Compact Selected Client Preview */}
          {selectedClient ? (
            <View style={styles.selectedPreviewCard} testID="selected-client-preview">
              <View style={styles.previewHeader}>
                <Text style={styles.previewEyebrow}>Selected Client</Text>
                <View style={styles.previewActions}>
                  <TouchableOpacity onPress={openPicker} style={styles.previewActionBtn}>
                    <Text style={styles.previewChangeText}>Change</Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    onPress={() => {
                      setJustLinkedMessage('');
                      onSelectClient(null);
                    }}
                    style={styles.previewActionBtn}
                  >
                    <Text style={styles.previewClearText}>Clear</Text>
                  </TouchableOpacity>
                </View>
              </View>
              <Text style={styles.previewName}>{selectedClient.name}</Text>
              {selectedClient.phone ? (
                <View style={styles.previewMetaRow}>
                  <Phone size={12} color={colors.textSecondary} />
                  <Text style={styles.previewMetaText}>{selectedClient.phone}</Text>
                </View>
              ) : null}
              {selectedClient.email ? (
                <View style={styles.previewMetaRow}>
                  <Mail size={12} color={colors.textSecondary} />
                  <Text style={styles.previewMetaText}>{selectedClient.email}</Text>
                </View>
              ) : null}
            </View>
          ) : null}
        </View>
      )}

      {/* Searchable Client Picker Bottom Sheet */}
      <BottomSheet
        visible={isPickerOpen && !addClientOpen}
        onClose={closePicker}
        title={modalTitle}
        maxHeightRatio={0.86}
        pinnedHeader={
          <View>
            <View style={styles.searchBox}>
              <Search size={16} color={colors.textTertiary} />
              <TextInput
                testID="client-search-input"
                style={styles.searchInput}
                placeholder="Search by name, phone, or email..."
                placeholderTextColor={colors.textTertiary}
                value={searchQuery}
                onChangeText={setSearchQuery}
                autoCapitalize="none"
                autoCorrect={false}
              />
              {searchQuery.length > 0 && (
                <TouchableOpacity
                  onPress={() => setSearchQuery('')}
                  hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }}
                >
                  <X size={15} color={colors.textTertiary} />
                </TouchableOpacity>
              )}
            </View>

            <TouchableOpacity
              testID="modal-add-new-client-btn"
              style={styles.addNewRow}
              onPress={handleOpenAddClient}
              activeOpacity={0.75}
            >
              <View style={styles.addNewIcon}>
                <Plus size={15} color={colors.primary} />
              </View>
              <View style={styles.addNewTextWrap}>
                <Text style={styles.addNewTitle}>Add New Client</Text>
                <Text style={styles.addNewSub} numberOfLines={1}>
                  Create and link a new client without losing case details
                </Text>
              </View>
              <ChevronRight size={16} color={colors.textTertiary} />
            </TouchableOpacity>
          </View>
        }
      >
        {isLoading ? (
          <View style={styles.loadingBox}>
            <ActivityIndicator size="small" color={colors.primary} />
            <Text style={styles.loadingText}>Loading your clients...</Text>
          </View>
        ) : (
          <FlatList
            data={filteredClients}
            keyExtractor={(item) => item.id}
            style={styles.clientList}
            contentContainerStyle={styles.clientListContent}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={true}
            ListEmptyComponent={
              <View style={styles.emptyBox}>
                <Text style={styles.emptyTitle}>No matching clients found</Text>
                <Text style={styles.emptyDesc}>
                  Try a different name, phone, or email, or tap "Add New Client" above.
                </Text>
              </View>
            }
            renderItem={({ item }) => {
              const isSelected = selectedClient?.id === item.id;
              return (
                <TouchableOpacity
                  testID={`client-option-${item.id}`}
                  style={[styles.clientRow, isSelected && styles.clientRowSelected]}
                  onPress={() => {
                    onSelectClient(item);
                    closePicker();
                  }}
                  activeOpacity={0.75}
                >
                  <View style={styles.clientRowContent}>
                    <Text style={styles.clientRowName} numberOfLines={1}>
                      {`${item.name}${item.phone ? ` — ${item.phone}` : ''}`}
                    </Text>
                    {item.email ? (
                      <Text style={styles.clientRowEmail} numberOfLines={1}>
                        {item.email}
                      </Text>
                    ) : null}
                  </View>
                  {isSelected && <Check size={18} color={colors.primary} />}
                </TouchableOpacity>
              );
            }}
          />
        )}
      </BottomSheet>

      {/* Inline Add New Client Bottom Sheet */}
      <BottomSheet
        visible={addClientOpen}
        onClose={() => {
          setAddClientOpen(false);
          resetAddClientForm();
        }}
        title="Add New Client"
        scrollable
        maxHeightRatio={0.88}
        footer={
          <View style={styles.modalFooter}>
            <Button
              title="Cancel"
              variant="outline"
              style={{ flex: 1, marginRight: spacing.sm }}
              onPress={() => {
                setAddClientOpen(false);
                resetAddClientForm();
              }}
            />
            <Button
              title={createClientMutation.isPending ? 'Saving...' : 'Save & Select'}
              style={{ flex: 1 }}
              isLoading={createClientMutation.isPending}
              disabled={createClientMutation.isPending}
              onPress={handleAttemptCreateClient}
            />
          </View>
        }
      >
        {duplicateMatch ? (
          <View style={styles.duplicateBox} testID="duplicate-client-warning">
            <View style={styles.duplicateHeader}>
              <AlertTriangle size={16} color={colors.warning} />
              <Text style={styles.duplicateTitle}>Matching Client Found</Text>
            </View>
            <Text style={styles.duplicateDesc}>
              A client with this phone number or email already exists in your directory:
            </Text>
            <View style={styles.duplicateInfo}>
              <Text style={styles.duplicateName}>{duplicateMatch.name}</Text>
              <Text style={styles.duplicateMeta}>
                {duplicateMatch.phone} · {duplicateMatch.email}
              </Text>
            </View>
            <View style={styles.duplicateActions}>
              <Button
                title="Select Existing Client"
                size="sm"
                onPress={handleUseExistingDuplicate}
                style={{ flex: 1, marginRight: spacing.xs }}
              />
              <Button
                title="Edit Input"
                variant="outline"
                size="sm"
                onPress={() => setDuplicateMatch(null)}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        ) : null}

        {formError ? (
          <Text style={styles.formErrorText}>{formError}</Text>
        ) : null}

        <Input
          label="First Name *"
          placeholder="e.g. Arun"
          value={firstName}
          onChangeText={(v) => {
            setFirstName(v);
            setDuplicateMatch(null);
          }}
        />
        <Input
          label="Last Name *"
          placeholder="e.g. Kumar"
          value={lastName}
          onChangeText={(v) => {
            setLastName(v);
            setDuplicateMatch(null);
          }}
        />
        <Input
          label="Email Address *"
          placeholder="arun@example.com"
          keyboardType="email-address"
          autoCapitalize="none"
          value={email}
          onChangeText={(v) => {
            setEmail(v);
            setDuplicateMatch(null);
          }}
        />
        <Input
          label="Phone Number *"
          placeholder="+91 98765 43210"
          keyboardType="phone-pad"
          value={phone}
          onChangeText={(v) => {
            setPhone(v);
            setDuplicateMatch(null);
          }}
        />

        <Text style={styles.fieldLabel}>Client Classification</Text>
        <View style={styles.typeRow}>
          {(['individual', 'corporate', 'government'] as const).map((t) => {
            const active = clientType === t;
            return (
              <TouchableOpacity
                key={t}
                style={[styles.typeChip, active && styles.typeChipActive]}
                onPress={() => setClientType(t)}
              >
                <Text style={[styles.typeChipText, active && styles.typeChipTextActive]}>
                  {t.charAt(0).toUpperCase() + t.slice(1)}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>
      </BottomSheet>
    </View>
  );
};

const styles = StyleSheet.create({
  sectionContainer: {
    marginBottom: spacing.md,
  },
  sectionHeading: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    marginBottom: spacing.sm,
  },
  fieldLabel: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.semibold,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  selectorField: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    paddingVertical: 12,
  },
  selectorIconBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  selectorTextWrap: {
    flex: 1,
  },
  selectorValue: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
  },
  selectorPlaceholder: {
    fontSize: typography.sizes.body,
    color: colors.textTertiary,
  },
  selectedPreviewCard: {
    marginTop: spacing.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  previewHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 6,
  },
  previewEyebrow: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.bold,
    color: colors.textTertiary,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  previewActions: {
    flexDirection: 'row',
    gap: spacing.md,
  },
  previewActionBtn: {
    paddingVertical: 2,
  },
  previewChangeText: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.semibold,
    color: colors.primary,
  },
  previewClearText: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.semibold,
    color: colors.danger,
  },
  previewName: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
    marginBottom: 4,
  },
  previewMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 2,
  },
  previewMetaText: {
    fontSize: typography.sizes.bodySm,
    color: colors.textSecondary,
  },
  inlineAddBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    marginTop: spacing.xs,
    paddingVertical: 6,
    paddingHorizontal: 2,
    gap: 4,
  },
  inlineAddBtnText: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.semibold,
    color: colors.primary,
  },
  optionPillsRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginTop: spacing.xs,
  },
  optionPillBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingVertical: 9,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  optionPillBtnPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  optionPillText: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.semibold,
    color: colors.primary,
  },
  optionPillTextPrimary: {
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.semibold,
    color: colors.primaryForeground,
  },
  successBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: spacing.sm,
    paddingHorizontal: spacing.sm,
    paddingVertical: 8,
    borderRadius: radii.sm,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.success,
  },
  successBannerText: {
    flex: 1,
    fontSize: typography.sizes.caption,
    fontWeight: typography.weights.semibold,
    color: colors.success,
  },
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radii.md,
    paddingHorizontal: spacing.md,
    minHeight: 44,
    marginBottom: spacing.xs,
    gap: spacing.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: typography.sizes.body,
    color: colors.textPrimary,
    paddingVertical: Platform.OS === 'ios' ? 10 : 8,
  },
  addNewRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    paddingHorizontal: spacing.sm,
    borderRadius: radii.md,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
  },
  addNewIcon: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: spacing.sm,
  },
  addNewTextWrap: {
    flex: 1,
    minWidth: 0,
    marginRight: spacing.xs,
  },
  addNewTitle: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.bold,
    color: colors.primary,
  },
  addNewSub: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    marginTop: 1,
  },
  clientList: {
    flexGrow: 0,
    flexShrink: 1,
  },
  clientListContent: {
    paddingBottom: spacing.xs,
  },
  clientRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    paddingHorizontal: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    borderRadius: radii.sm,
  },
  clientRowSelected: {
    backgroundColor: colors.surfaceSecondary,
  },
  clientRowContent: {
    flex: 1,
    marginRight: spacing.sm,
  },
  clientRowName: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
  },
  clientRowEmail: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    marginTop: 2,
  },
  loadingBox: {
    paddingVertical: spacing.xl,
    alignItems: 'center',
    gap: spacing.xs,
  },
  loadingText: {
    fontSize: typography.sizes.bodySm,
    color: colors.textSecondary,
  },
  emptyBox: {
    paddingVertical: spacing.lg,
    alignItems: 'center',
  },
  emptyTitle: {
    fontSize: typography.sizes.body,
    fontWeight: typography.weights.semibold,
    color: colors.textPrimary,
    marginBottom: 4,
  },
  emptyDesc: {
    fontSize: typography.sizes.bodySm,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  duplicateBox: {
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.warning,
    borderRadius: radii.md,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  duplicateHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginBottom: 4,
  },
  duplicateTitle: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
  },
  duplicateDesc: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
  duplicateInfo: {
    backgroundColor: colors.surface,
    borderRadius: radii.sm,
    padding: spacing.sm,
    marginBottom: spacing.sm,
  },
  duplicateName: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.bold,
    color: colors.textPrimary,
  },
  duplicateMeta: {
    fontSize: typography.sizes.caption,
    color: colors.textSecondary,
  },
  duplicateActions: {
    flexDirection: 'row',
    alignItems: 'center',
  },
  formErrorText: {
    fontSize: typography.sizes.bodySm,
    color: colors.danger,
    marginBottom: spacing.sm,
  },
  typeRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    marginBottom: spacing.md,
  },
  typeChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
  },
  typeChipActive: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  typeChipText: {
    fontSize: typography.sizes.bodySm,
    fontWeight: typography.weights.semibold,
    color: colors.textSecondary,
  },
  typeChipTextActive: {
    color: colors.primaryForeground,
  },
  modalFooter: {
    flexDirection: 'row',
    marginTop: spacing.sm,
    marginBottom: spacing.md,
  },
});
