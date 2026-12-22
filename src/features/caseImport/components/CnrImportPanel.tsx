import React, { useState } from 'react';
import { View, Text, StyleSheet, Alert } from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { Search } from 'lucide-react-native';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { caseImportService } from '../services/caseImportService';
import { CasePreviewCard } from './CasePreviewCard';
import { NormalizedECourtsCase } from '../types/caseImport.types';
import { colors, spacing, typography, radii } from '@/theme';

export function CnrImportPanel({ onCancel }: { onCancel: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [cnrInput, setCnrInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [importing, setImporting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [preview, setPreview] = useState<NormalizedECourtsCase | null>(null);
  const [existingCase, setExistingCase] = useState<{
    id: string;
    caseNumber: string;
    title: string;
  } | null>(null);

  const handleSearch = async () => {
    const cleaned = cnrInput.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    if (cleaned.length < 10) {
      setErrorMsg('Enter a valid CNR number (typically 16 alphanumeric characters).');
      return;
    }
    setErrorMsg('');
    setLoading(true);
    setPreview(null);
    setExistingCase(null);
    try {
      const res = await caseImportService.getCaseByCnr(cleaned);
      setPreview(res.caseData);
      setExistingCase(res.existingCase);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : 'Unable to fetch case from eCourtsIndia.'
      );
    } finally {
      setLoading(false);
    }
  };

  const handleImport = async (overrides?: {
    title?: string;
    caseNumber?: string;
    courtName?: string;
    judge?: string;
  }) => {
    if (!preview) return;
    setImporting(true);
    try {
      const res = await caseImportService.importCase({
        caseData: preview,
        overrides,
      });
      queryClient.invalidateQueries({ queryKey: ['cases'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      if (res.duplicate && res.existingCaseId) {
        Alert.alert('Already in Portfolio', 'Opening existing case record.', [
          {
            text: 'Open Case',
            onPress: () =>
              router.replace({
                pathname: '/(app)/cases/[caseId]',
                params: { caseId: res.existingCaseId! },
              }),
          },
        ]);
        return;
      }
      Alert.alert(
        'Case Imported',
        `Imported ${preview.caseNumber || preview.cnrNumber} from eCourtsIndia.`,
        [
          {
            text: 'Open Case',
            onPress: () =>
              router.replace({
                pathname: '/(app)/cases/[caseId]',
                params: { caseId: res.caseId },
              }),
          },
        ]
      );
    } catch (err) {
      Alert.alert(
        'Import Failed',
        err instanceof Error ? err.message : 'Could not save imported case.'
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.searchCard}>
        <Text style={styles.title}>Import Using CNR</Text>
        <Text style={styles.sub}>
          Fetch live case details, parties, hearing history, and orders from
          eCourtsIndia via secure backend.
        </Text>
        <Input
          label="CNR Number *"
          placeholder="e.g. DLND020047882015"
          autoCapitalize="characters"
          value={cnrInput}
          onChangeText={(t) => {
            setCnrInput(t);
            setErrorMsg('');
          }}
          error={errorMsg}
          leftIcon={<Search size={16} color={colors.textTertiary} />}
        />
        <Button
          title={loading ? 'Searching eCourtsIndia...' : 'Search CNR'}
          isLoading={loading}
          onPress={handleSearch}
        />
      </View>

      {preview && (
        <CasePreviewCard
          caseData={preview}
          existingCase={existingCase}
          isImporting={importing}
          onImport={handleImport}
          onOpenExisting={(caseId) =>
            router.replace({
              pathname: '/(app)/cases/[caseId]',
              params: { caseId },
            })
          }
          onRefreshExisting={async () => {
            try {
              const r = await caseImportService.refreshCase(preview.cnrNumber);
              Alert.alert(
                'Refresh Queued',
                `Status: ${r.status}. Re-check in a few moments for updated dates.`
              );
            } catch (err) {
              Alert.alert(
                'Refresh Error',
                err instanceof Error ? err.message : 'Unable to queue refresh.'
              );
            }
          }}
          onCancel={() => {
            setPreview(null);
            onCancel();
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  searchCard: {
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  title: {
    fontSize: 16,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  sub: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginBottom: spacing.xs,
  },
});
