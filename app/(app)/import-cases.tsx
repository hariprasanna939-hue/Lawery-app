import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  TextInput,
  ScrollView,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  FileSpreadsheet,
  Search,
  UploadCloud,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/Input';
import { casesService } from '@/services/cases.service';
import { ecourtsService } from '@/services/ecourts.service';
import { bulkImportService } from '@/services/bulkImport.service';
import { BulkImportRow, ECourtsLookupResult } from '@/types';
import { colors, spacing, typography, radii, shadows } from '@/theme';

const SAMPLE_CSV = `number,title,type,court,judge,hearing,cnr,petitioner,respondent,priority
WP/2026/412,Rao vs State Revenue Dept,Writ Petition,High Court of Madras,Hon. Justice S. Kumar,2026-12-28,TNCH010045122026,M. Rao,State Revenue Dept,High
OS/2026/119,Apex Builders vs Metro Corp,Civil Suit,City Civil Court,Hon. Judge R. Nair,2026-12-30,,Apex Builders,Metro Corp,Regular`;

export default function ImportCasesScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [mode, setMode] = useState<'ecourts' | 'bulk'>('ecourts');
  const [cnrInput, setCnrInput] = useState('');
  const [lookupResult, setLookupResult] = useState<ECourtsLookupResult | null>(null);
  const [lookupLoading, setLookupLoading] = useState(false);

  // Bulk import state
  const [rawText, setRawText] = useState('');
  const [previewRows, setPreviewRows] = useState<BulkImportRow[]>([]);
  const [importing, setImporting] = useState(false);
  const [importSummary, setImportSummary] = useState<{
    imported: number;
    skipped: number;
  } | null>(null);

  const { data: existingCases = [] } = useQuery({
    queryKey: ['cases'],
    queryFn: () => casesService.getCases(),
  });

  const handleCnrLookup = async () => {
    setLookupLoading(true);
    try {
      const res = await ecourtsService.lookupByCnr(cnrInput);
      setLookupResult(res);
    } finally {
      setLookupLoading(false);
    }
  };

  const handlePickFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'application/json', 'text/plain'],
        copyToCacheDirectory: true,
      });
      if (!res.canceled && res.assets?.[0]) {
        const content = await FileSystem.readAsStringAsync(res.assets[0].uri);
        setRawText(content);
        const rows = bulkImportService.parseImportContent(content, existingCases);
        setPreviewRows(rows);
        setImportSummary(null);
      }
    } catch (err) {
      Alert.alert(
        'File Read Error',
        err instanceof Error ? err.message : 'Unable to read selected file.'
      );
    }
  };

  const handleParseText = () => {
    try {
      const rows = bulkImportService.parseImportContent(rawText, existingCases);
      if (rows.length === 0) {
        Alert.alert(
          'No Records Found',
          'Provide CSV (with headers) or JSON array of cases.'
        );
        return;
      }
      setPreviewRows(rows);
      setImportSummary(null);
    } catch (err) {
      Alert.alert(
        'Parse Error',
        err instanceof Error ? err.message : 'Invalid CSV/JSON format.'
      );
    }
  };

  const validRows = previewRows.filter(
    (r) => r.errors.length === 0 && !r.isDuplicate
  );

  const handleConfirmImport = async () => {
    if (validRows.length === 0) {
      Alert.alert('Nothing to Import', 'No valid non-duplicate rows ready.');
      return;
    }
    setImporting(true);
    let imported = 0;
    try {
      for (const row of validRows) {
        await casesService.createCase({
          number: row.number,
          title: row.title,
          type: row.type,
          court: row.court,
          judge: row.judge,
          judgeInit: row.judge.charAt(0).toUpperCase() || 'J',
          hearing: row.hearing || 'None',
          priority: row.priority || 'Regular',
          urgent: row.priority === 'Urgent',
          cnrNumber: row.cnrNumber,
          source: 'bulk_import',
          parties: {
            petitioner: row.petitioner || 'Petitioner',
            respondent: row.respondent || 'Respondent',
          },
        });
        imported += 1;
      }
      queryClient.invalidateQueries({ queryKey: ['cases'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
      setImportSummary({
        imported,
        skipped: previewRows.length - imported,
      });
    } catch (err) {
      Alert.alert(
        'Import Interrupted',
        err instanceof Error ? err.message : 'Failed during batch import.'
      );
    } finally {
      setImporting(false);
    }
  };

  return (
    <ScreenContainer scrollable withTopInset>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <ChevronLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.topTitleCol}>
          <Text style={styles.topKicker}>ECOURTS & BATCH</Text>
          <Text style={styles.topTitle}>Import Cases</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.segmentTrack}>
        <TouchableOpacity
          onPress={() => setMode('ecourts')}
          style={[styles.segBtn, mode === 'ecourts' && styles.segBtnActive]}
        >
          <Text style={[styles.segText, mode === 'ecourts' && styles.segTextActive]}>
            eCourts CNR Lookup
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => setMode('bulk')}
          style={[styles.segBtn, mode === 'bulk' && styles.segBtnActive]}
        >
          <Text style={[styles.segText, mode === 'bulk' && styles.segTextActive]}>
            Bulk CSV / JSON
          </Text>
        </TouchableOpacity>
      </View>

      {mode === 'ecourts' ? (
        <View style={styles.card}>
          <Text style={styles.cardTitle}>CNR Case Lookup</Text>
          <Text style={styles.cardSub}>
            Enter a 16-character Indian eCourts CNR number. Live government API
            sync requires an authorized endpoint; no data is scraped or
            fabricated.
          </Text>
          <Input
            label="16-Character CNR Number"
            placeholder="e.g. MHAU010012342026"
            autoCapitalize="characters"
            value={cnrInput}
            onChangeText={setCnrInput}
            leftIcon={<Search size={16} color={colors.textTertiary} />}
          />
          <Button
            title={lookupLoading ? 'Checking...' : 'Check eCourts Status'}
            isLoading={lookupLoading}
            onPress={handleCnrLookup}
          />

          {lookupResult && (
            <View style={styles.resultBox}>
              <Text style={styles.resultStatus}>
                {lookupResult.source} · {lookupResult.status.toUpperCase()}
              </Text>
              <Text style={styles.resultMsg}>{lookupResult.message}</Text>
              <Button
                title="Add Case Manually Instead"
                variant="outline"
                size="sm"
                onPress={() => router.push('/(app)/cases/new')}
              />
            </View>
          )}
        </View>
      ) : (
        <View style={{ gap: spacing.md }}>
          <View style={styles.card}>
            <Text style={styles.cardTitle}>Upload CSV / JSON File</Text>
            <Text style={styles.cardSub}>
              Records are validated and checked for duplicates before saving to
              Firestore.
            </Text>

            <View style={styles.btnRow}>
              <Button
                title="Pick CSV / JSON"
                variant="outline"
                style={{ flex: 1 }}
                leftIcon={<UploadCloud size={15} color={colors.primaryDark} />}
                onPress={handlePickFile}
              />
              <Button
                title="Load Sample"
                variant="ghost"
                onPress={() => {
                  setRawText(SAMPLE_CSV);
                  setPreviewRows(
                    bulkImportService.parseImportContent(SAMPLE_CSV, existingCases)
                  );
                  setImportSummary(null);
                }}
              />
            </View>

            <TextInput
              value={rawText}
              onChangeText={setRawText}
              multiline
              placeholder="Or paste CSV / JSON case records here..."
              placeholderTextColor={colors.textTertiary}
              style={styles.csvInput}
              textAlignVertical="top"
            />
            <Button
              title="Validate & Preview"
              variant="secondary"
              onPress={handleParseText}
            />
          </View>

          {previewRows.length > 0 && (
            <View style={styles.card}>
              <View style={styles.previewHead}>
                <FileSpreadsheet size={16} color={colors.primaryDark} />
                <Text style={styles.cardTitle}>
                  Preview ({validRows.length}/{previewRows.length} ready)
                </Text>
              </View>

              <ScrollView style={{ maxHeight: 260 }}>
                {previewRows.map((row) => {
                  const invalid = row.errors.length > 0 || row.isDuplicate;
                  return (
                    <View key={row.rowNumber} style={styles.previewRow}>
                      {invalid ? (
                        <AlertCircle size={16} color={colors.danger} />
                      ) : (
                        <CheckCircle2 size={16} color={colors.successForeground} />
                      )}
                      <View style={{ flex: 1 }}>
                        <Text style={styles.previewTitle}>
                          #{row.rowNumber} {row.number || 'Missing No.'} —{' '}
                          {row.title || 'Missing Title'}
                        </Text>
                        <Text style={styles.previewSub}>
                          {row.isDuplicate
                            ? 'Duplicate case number skipped'
                            : row.errors.length > 0
                            ? row.errors.join(', ')
                            : `${row.court} · ${row.hearing || 'No date'}`}
                        </Text>
                      </View>
                    </View>
                  );
                })}
              </ScrollView>

              <Button
                title={
                  importing
                    ? 'Importing...'
                    : `Confirm Import (${validRows.length} Cases)`
                }
                isLoading={importing}
                disabled={validRows.length === 0 || importing}
                onPress={handleConfirmImport}
              />
            </View>
          )}

          {importSummary && (
            <View style={styles.summaryBox}>
              <Text style={styles.summaryText}>
                Import Complete: {importSummary.imported} cases added,{' '}
                {importSummary.skipped} skipped.
              </Text>
            </View>
          )}
        </View>
      )}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
  },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topTitleCol: { flex: 1, alignItems: 'center' },
  topKicker: {
    fontSize: 9.5,
    fontFamily: typography.fontBold,
    color: colors.textTertiary,
    letterSpacing: 1,
  },
  topTitle: {
    fontSize: 18,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  segmentTrack: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.full,
    padding: 4,
    marginBottom: spacing.md,
  },
  segBtn: {
    flex: 1,
    height: 36,
    borderRadius: radii.full,
    alignItems: 'center',
    justifyContent: 'center',
  },
  segBtnActive: { backgroundColor: colors.primaryDark },
  segText: {
    fontSize: 12.5,
    fontFamily: typography.fontMedium,
    color: colors.textSecondary,
  },
  segTextActive: {
    color: '#FFFFFF',
    fontFamily: typography.fontSemiBold,
  },
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.sm,
  },
  cardTitle: {
    fontSize: 15.5,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  cardSub: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
  },
  resultBox: {
    backgroundColor: colors.lavenderSoft,
    borderRadius: radii.md,
    padding: spacing.md,
    gap: 8,
    marginTop: spacing.xs,
  },
  resultStatus: {
    fontSize: 10.5,
    fontFamily: typography.fontBold,
    color: colors.primaryDark,
  },
  resultMsg: {
    fontSize: 12.5,
    lineHeight: 18,
    fontFamily: typography.fontRegular,
    color: colors.textPrimary,
  },
  btnRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  csvInput: {
    minHeight: 110,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    fontSize: 12,
    color: colors.textPrimary,
  },
  previewHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  previewRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  previewTitle: {
    fontSize: 13,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
  },
  previewSub: {
    fontSize: 11.5,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
  },
  summaryBox: {
    backgroundColor: colors.successLight,
    borderWidth: 1,
    borderColor: colors.successBorder,
    borderRadius: radii.md,
    padding: spacing.md,
  },
  summaryText: {
    fontSize: 13,
    fontFamily: typography.fontBold,
    color: colors.successForeground,
  },
});
