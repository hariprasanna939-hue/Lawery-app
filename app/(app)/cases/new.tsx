import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  Platform,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { X, Check, Bell, FileText, Hash, Search, UploadCloud } from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { ClientSelector } from '@/components/ui/ClientSelector';
import { CnrImportPanel } from '@/features/caseImport/components/CnrImportPanel';
import { CaseNumberImportPanel } from '@/features/caseImport/components/CaseNumberImportPanel';
import { casesService } from '@/services/cases.service';
import { hearingRemindersService } from '@/services/hearingReminders.service';
import { auth } from '@/services/firebase';
import { useAuth } from '@/store/AuthContext';
import { ClientRecord } from '@/types';
import { colors, spacing, typography, radii } from '@/theme';

export default function NewCaseModal() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { session } = useAuth();
  const [entryMode, setEntryMode] = useState<'manual' | 'cnr' | 'case_number'>('manual');
  const [step, setStep] = useState(1);

  // Form states
  const [caseTitle, setCaseTitle] = useState('');
  const [caseNumber, setCaseNumber] = useState('');
  const [caseType, setCaseType] = useState('Civil Litigation');
  const [court, setCourt] = useState('');
  const [judge, setJudge] = useState('');
  const [hearing, setHearing] = useState('');
  const [hearingTime, setHearingTime] = useState('10:00 AM');
  const [petitioner, setPetitioner] = useState('');
  const [respondent, setRespondent] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [selectedClient, setSelectedClient] = useState<ClientRecord | null>(null);

  const steps = [
    { num: 1, label: 'Details' },
    { num: 2, label: 'Court' },
    { num: 3, label: 'Client' },
  ];

  const createMutation = useMutation({
    mutationFn: () =>
      casesService.createCase({
        title: caseTitle.trim(),
        number: caseNumber.trim(),
        type: caseType.trim(),
        court: court.trim(),
        judge: judge.trim(),
        hearing: hearing.trim(),
        hearingTime: hearing.trim() ? (hearingTime.trim() || '10:00 AM') : '',
        urgent,
        clientId: selectedClient?.id,
        clientName: selectedClient?.name,
        clientPhone: selectedClient?.phone,
        parties: {
          petitioner: petitioner.trim() || selectedClient?.name || 'General Petitioner',
          respondent: respondent.trim() || 'Opposing Party',
        },
      }),
    onSuccess: (newCase) => {
      queryClient.invalidateQueries({ queryKey: ['cases'] });
      queryClient.invalidateQueries({ queryKey: ['clients'] });
      if (selectedClient?.id) {
        queryClient.invalidateQueries({ queryKey: ['client-cases', selectedClient.id] });
      }
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-events'] });
      queryClient.invalidateQueries({ queryKey: ['calendar-agenda'] });
      queryClient.refetchQueries({ queryKey: ['cases'] });
      if (Platform.OS === 'web') {
        router.back();
      } else {
        Alert.alert(
          'Case Registered',
          `Case ${newCase.number} has been created and indexed in your firm portfolio.`,
          [{ text: 'View Matters', onPress: () => router.back() }]
        );
      }
    },
    onError: (err: unknown) => {
      const errorObj = err as { code?: string; message?: string };
      const code = errorObj.code || '';
      const message = errorObj.message || 'An unexpected error occurred while saving the case.';

      if (code === 'permission-denied' || message.toLowerCase().includes('permission')) {
        Alert.alert(
          'Permission Denied',
          'Cloud Firestore rejected saving this case due to insufficient permissions.\n\nPlease ensure your Firestore Security Rules are published in the Firebase Console (project: advocatecase-614f9).',
          [{ text: 'OK' }]
        );
      } else if (code === 'auth/unauthenticated' || message.toLowerCase().includes('signed in')) {
        Alert.alert(
          'Authentication Required',
          'Your session appears to have expired or is not authenticated. Please log in again.',
          [{ text: 'OK' }]
        );
      } else if (code === 'validation/duplicate-number' || message.toLowerCase().includes('already exists')) {
        Alert.alert(
          'Duplicate Case Number',
          message,
          [{ text: 'Review Number' }]
        );
      } else {
        Alert.alert('Unable to Create Case', message);
      }
    },
  });

  const handleNext = () => {
    if (createMutation.isPending) {
      return;
    }

    if (step === 1) {
      if (!caseTitle.trim() || !caseNumber.trim()) {
        Alert.alert('Required Fields', 'Please enter a case title and unique case number.');
        return;
      }
      setStep(2);
      return;
    }

    if (step === 2) {
      if (!court.trim() || !judge.trim()) {
        Alert.alert(
          'Required Fields',
          'Please provide court name and presiding judge.'
        );
        return;
      }
      if (hearing.trim()) {
        hearingRemindersService.getPermissionStatus().then((status) => {
          if (status === 'undetermined') {
            hearingRemindersService.requestPermissions().catch(() => {});
          }
        }).catch(() => {});
      }
      setStep(3);
      return;
    }

    if (step === 3) {
      // Check authentication state before network dispatch
      const currentUid = auth.currentUser?.uid || session?.user?.id;
      if (!currentUid) {
        Alert.alert(
          'Authentication Required',
          'You must be signed in to create and index legal proceedings. Please sign in and try again.'
        );
        return;
      }

      createMutation.mutate();
    }
  };

  return (
    <ScreenContainer scrollable withTopInset={true}>
      <View style={styles.header}>
        <Text style={styles.title}>Add New Case</Text>
        <TouchableOpacity
          onPress={() => router.back()}
          style={styles.closeButton}
          accessibilityLabel="Close modal"
        >
          <X size={20} color={colors.textPrimary} />
        </TouchableOpacity>
      </View>

      {/* 4-Option Case Entry Mode Selector */}
      <View style={styles.modeGrid}>
        <TouchableOpacity
          onPress={() => setEntryMode('manual')}
          style={[styles.modeBtn, entryMode === 'manual' && styles.modeBtnActive]}
        >
          <FileText size={15} color={entryMode === 'manual' ? '#FFFFFF' : colors.primaryDark} />
          <Text style={[styles.modeTxt, entryMode === 'manual' && styles.modeTxtActive]}>
            Enter Manually
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setEntryMode('cnr')}
          style={[styles.modeBtn, entryMode === 'cnr' && styles.modeBtnActive]}
        >
          <Hash size={15} color={entryMode === 'cnr' ? '#FFFFFF' : colors.primaryDark} />
          <Text style={[styles.modeTxt, entryMode === 'cnr' && styles.modeTxtActive]}>
            Import by CNR
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => setEntryMode('case_number')}
          style={[styles.modeBtn, entryMode === 'case_number' && styles.modeBtnActive]}
        >
          <Search size={15} color={entryMode === 'case_number' ? '#FFFFFF' : colors.primaryDark} />
          <Text style={[styles.modeTxt, entryMode === 'case_number' && styles.modeTxtActive]}>
            Case Number
          </Text>
        </TouchableOpacity>

        <TouchableOpacity
          onPress={() => router.push('/(app)/import-cases')}
          style={styles.modeBtn}
        >
          <UploadCloud size={15} color={colors.primaryDark} />
          <Text style={styles.modeTxt}>Bulk Import</Text>
        </TouchableOpacity>
      </View>

      {entryMode === 'cnr' && (
        <CnrImportPanel onCancel={() => setEntryMode('manual')} />
      )}

      {entryMode === 'case_number' && (
        <CaseNumberImportPanel onCancel={() => setEntryMode('manual')} />
      )}

      {entryMode === 'manual' && (
      <>
      {/* Stepper Progress */}
      <View style={styles.stepperContainer}>
        {steps.map((s, idx) => (
          <React.Fragment key={s.num}>
            <View style={styles.stepItem}>
              <View
                style={[
                  styles.stepBadge,
                  step === s.num && styles.stepBadgeActive,
                  step > s.num && styles.stepBadgeCompleted,
                ]}
              >
                {step > s.num ? (
                  <Check size={14} color="#FFFFFF" />
                ) : (
                  <Text
                    style={[
                      styles.stepNumber,
                      step === s.num && styles.stepNumberActive,
                    ]}
                  >
                    {s.num}
                  </Text>
                )}
              </View>
              <Text style={styles.stepLabel}>{s.label}</Text>
            </View>
            {idx < steps.length - 1 && <View style={styles.stepDivider} />}
          </React.Fragment>
        ))}
      </View>

      {/* Step 1: Case Details */}
      {step === 1 && (
        <View style={styles.formSection}>
          <Input
            label="Case Title *"
            placeholder="e.g. JPMorgan Chase vs. Global Logistics"
            value={caseTitle}
            onChangeText={setCaseTitle}
          />
          <Input
            label="Case Number *"
            placeholder="e.g. #CV-2024-9102"
            value={caseNumber}
            onChangeText={setCaseNumber}
            autoCapitalize="characters"
          />
          <Input
            label="Practice Area / Type *"
            placeholder="e.g. Civil Litigation, Criminal Defense"
            value={caseType}
            onChangeText={setCaseType}
          />
        </View>
      )}

      {/* Step 2: Court & Schedule */}
      {step === 2 && (
        <View style={styles.formSection}>
          <Input
            label="Court Name *"
            placeholder="e.g. Superior Court, Division 4"
            value={court}
            onChangeText={setCourt}
          />
          <Input
            label="Presiding Judge *"
            placeholder="e.g. Hon. Maria G."
            value={judge}
            onChangeText={setJudge}
          />
          <Input
            label="Next Hearing Date (Optional)"
            placeholder="e.g. 2026-11-20 or Nov 20, 2026"
            value={hearing}
            onChangeText={setHearing}
          />
          <View style={styles.quickDateRow}>
            {['Today', 'Tomorrow', 'In 1 Week'].map((preset) => (
              <TouchableOpacity
                key={preset}
                style={styles.quickDateChip}
                onPress={() => {
                  const now = new Date();
                  if (preset === 'Today') {
                    setHearing(
                      `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
                    );
                  } else if (preset === 'Tomorrow') {
                    const tm = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
                    setHearing(
                      `${tm.getFullYear()}-${String(tm.getMonth() + 1).padStart(2, '0')}-${String(tm.getDate()).padStart(2, '0')}`
                    );
                  } else {
                    const nextWk = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 7);
                    setHearing(
                      `${nextWk.getFullYear()}-${String(nextWk.getMonth() + 1).padStart(2, '0')}-${String(nextWk.getDate()).padStart(2, '0')}`
                    );
                  }
                }}
              >
                <Text style={styles.quickDateText}>+{preset}</Text>
              </TouchableOpacity>
            ))}
          </View>
          {hearing.trim() !== '' && (
            <View style={{ marginTop: 2, marginBottom: spacing.xs }}>
              <Input
                label="Hearing Time"
                placeholder="e.g. 10:00 AM or 14:30"
                value={hearingTime}
                onChangeText={setHearingTime}
              />
              <View style={styles.quickDateRow}>
                {['10:00 AM', '11:30 AM', '02:00 PM', '03:30 PM'].map((t) => (
                  <TouchableOpacity
                    key={t}
                    style={[styles.quickDateChip, hearingTime === t && styles.quickTimeChipActive]}
                    onPress={() => setHearingTime(t)}
                  >
                    <Text style={[styles.quickDateText, hearingTime === t && styles.quickTimeTextActive]}>
                      {t}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
              <View style={styles.reminderBanner}>
                <Bell size={13} color={colors.primary} style={{ marginRight: 6 }} />
                <Text style={styles.reminderBannerText}>
                  Auto-reminders scheduled for 1 day, 2 hrs & 30 mins prior.
                </Text>
              </View>
            </View>
          )}
          <TouchableOpacity
            style={styles.checkboxRow}
            onPress={() => setUrgent(!urgent)}
            activeOpacity={0.8}
          >
            <View style={[styles.checkbox, urgent && styles.checkboxActive]}>
              {urgent && <Check size={14} color="#FFFFFF" />}
            </View>
            <Text style={styles.checkboxLabel}>Mark as Urgent / Priority Hearing</Text>
          </TouchableOpacity>
        </View>
      )}

      {/* Step 3: Client Information & Parties */}
      {step === 3 && (
        <View style={styles.formSection}>
          <ClientSelector
            selectedClient={selectedClient}
            onSelectClient={(client) => {
              setSelectedClient(client);
              if (client && !petitioner.trim()) {
                setPetitioner(client.name);
              }
            }}
            inlineField
          />
          <Input
            label="Petitioner / Appellant"
            placeholder="e.g. Arjun Singh"
            value={petitioner}
            onChangeText={setPetitioner}
          />
          <Input
            label="Respondent"
            placeholder="e.g. Union of India"
            value={respondent}
            onChangeText={setRespondent}
          />
        </View>
      )}

      {/* Action Footer Buttons */}
      <View style={styles.footer}>
        {step > 1 && (
          <Button
            title="Back"
            variant="outline"
            style={{ flex: 1, marginRight: spacing.sm }}
            onPress={() => setStep(step - 1)}
          />
        )}
        <Button
          title={step === 3 ? (createMutation.isPending ? 'Registering...' : 'Create Case') : 'Continue'}
          style={{ flex: 1 }}
          isLoading={createMutation.isPending}
          disabled={createMutation.isPending}
          onPress={handleNext}
        />
      </View>
      </>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginBottom: spacing.lg,
  },
  title: {
    fontSize: 18,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  closeButton: {
    padding: spacing.xs,
  },
  stepperContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
    paddingHorizontal: spacing.sm,
  },
  stepItem: {
    alignItems: 'center',
    gap: 4,
  },
  stepBadge: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepBadgeActive: {
    backgroundColor: colors.primary,
  },
  stepBadgeCompleted: {
    backgroundColor: colors.success,
  },
  stepNumber: {
    fontSize: 12,
    fontFamily: typography.fontBold,
    color: colors.textSecondary,
  },
  stepNumberActive: {
    color: colors.white,
  },
  stepLabel: {
    fontSize: 11,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  stepDivider: {
    flex: 1,
    height: 2,
    backgroundColor: colors.border,
    marginHorizontal: spacing.xs,
    marginBottom: 16,
  },
  formSection: {
    gap: spacing.sm,
    marginBottom: spacing.xl,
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
  quickDateRow: {
    flexDirection: 'row',
    gap: spacing.xs,
    marginTop: -spacing.xs,
    marginBottom: spacing.xs,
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
  reminderBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(19, 34, 56, 0.05)',
    paddingVertical: 6,
    paddingHorizontal: 10,
    borderRadius: radii.sm,
    marginTop: 4,
  },
  reminderBannerText: {
    fontSize: 11,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
    flex: 1,
  },
  footer: {
    flexDirection: 'row',
    marginTop: spacing.lg,
    paddingBottom: spacing.xxl,
  },
  modeGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginBottom: spacing.md,
  },
  modeBtn: {
    width: '48.5%',
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    height: 40,
    borderRadius: radii.md,
    backgroundColor: colors.lavenderSoft,
    borderWidth: 1,
    borderColor: colors.border,
  },
  modeBtnActive: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
  },
  modeTxt: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
  },
  modeTxtActive: {
    color: '#FFFFFF',
  },
});
