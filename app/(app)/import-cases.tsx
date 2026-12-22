import React, { useEffect, useMemo, useState } from 'react';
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
import { useQueryClient } from '@tanstack/react-query';
import * as DocumentPicker from 'expo-document-picker';
import * as FileSystem from 'expo-file-system/legacy';
import {
  AlertCircle,
  CheckCircle2,
  ChevronLeft,
  Download,
  RefreshCw,
  UploadCloud,
  XCircle,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { Button } from '@/components/ui/Button';
import { caseImportService } from '@/features/caseImport/services/caseImportService';
import {
  BulkImportJob,
  BulkImportJobRow,
} from '@/features/caseImport/types/caseImport.types';
import { reportsService } from '@/services/reports.service';
import { colors, spacing, typography, radii, shadows } from '@/theme';

const SAMPLE_CNR_CSV = `cnr\nDLHC010001232024\nDLND020047882015`;
const SAMPLE_CASE_CSV = `state,district,court,case_type,case_number,filing_year\nDL,New Delhi,DLHC01,WP_C,138,2024`;

type RowFilter =
  | 'all'
  | 'valid'
  | 'invalid'
  | 'duplicate'
  | 'already_exists'
  | 'failed'
  | 'ready';

function parseCsvRows(raw: string, method: 'cnr' | 'case_number') {
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);
  if (lines.length < 2) return [];
  const headers = lines[0].split(',').map((h) => h.trim().toLowerCase());

  return lines.slice(1).map((line, idx) => {
    const cols = line.split(',').map((c) => c.trim());
    const rec: Record<string, string> = {};
    headers.forEach((h, i) => {
      rec[h] = cols[i] || '';
    });
    if (method === 'cnr') {
      return {
        rowNumber: idx + 1,
        cnr: rec.cnr || rec.cnr_number || cols[0] || '',
      };
    }
    return {
      rowNumber: idx + 1,
      state: rec.state || '',
      district: rec.district || '',
      court: rec.court || '',
      caseType: rec.case_type || rec.casetype || '',
      caseNumber: rec.case_number || rec.casenumber || '',
      filingYear: rec.filing_year || rec.year || '',
    };
  });
}

export default function BulkImportCasesScreen() {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [method, setMethod] = useState<'cnr' | 'case_number'>('cnr');
  const [fileName, setFileName] = useState('manual_batch.csv');
  const [rawCsv, setRawCsv] = useState('');
  const [creating, setCreating] = useState(false);
  const [job, setJob] = useState<BulkImportJob | null>(null);
  const [filter, setFilter] = useState<RowFilter>('all');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [processing, setProcessing] = useState(false);

  // Poll durable job status while processing
  useEffect(() => {
    if (!job || job.status !== 'processing') return;
    const timer = setInterval(async () => {
      try {
        const updated = await caseImportService.getBulkImportJob(job.jobId);
        setJob(updated);
        if (updated.status !== 'processing') {
          setProcessing(false);
          queryClient.invalidateQueries({ queryKey: ['cases'] });
          queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
        }
      } catch {
        // Keep polling transiently
      }
    }, 2000);
    return () => clearInterval(timer);
  }, [job, queryClient]);

  const handlePickFile = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({
        type: ['text/csv', 'text/plain', 'application/vnd.ms-excel'],
        copyToCacheDirectory: true,
      });
      if (!res.canceled && res.assets?.[0]) {
        const asset = res.assets[0];
        if (asset.size && asset.size > 2 * 1024 * 1024) {
          Alert.alert('File Too Large', 'Maximum CSV file size is 2 MB.');
          return;
        }
        const text = await FileSystem.readAsStringAsync(asset.uri);
        setFileName(asset.name || 'import.csv');
        setRawCsv(text);
        setJob(null);
      }
    } catch (err) {
      Alert.alert(
        'File Read Error',
        err instanceof Error ? err.message : 'Unable to read selected file.'
      );
    }
  };

  const handleValidate = async () => {
    const rows = parseCsvRows(rawCsv, method);
    if (rows.length === 0) {
      Alert.alert('Invalid CSV', 'Provide a CSV header row and at least 1 data row.');
      return;
    }
    setCreating(true);
    try {
      const created = await caseImportService.createBulkImportJob({
        fileName,
        importMethod: method,
        rows,
      });
      setJob(created);
      setSelectedIds(
        new Set(
          created.rows
            .filter((r) => r.validationStatus === 'valid')
            .map((r) => r.rowId)
        )
      );
    } catch (err) {
      Alert.alert(
        'Validation Error',
        err instanceof Error ? err.message : 'Could not create bulk import job.'
      );
    } finally {
      setCreating(false);
    }
  };

  const handleStartImport = () => {
    if (!job) return;
    const count = selectedIds.size;
    if (count === 0) {
      Alert.alert('No Rows Selected', 'Select at least one valid row to import.');
      return;
    }
    Alert.alert(
      'Confirm Metered Provider Lookups',
      `This will perform up to ${count} eCourtsIndia API lookups (which may consume provider credits). Proceed?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: `Import ${count} Cases`,
          onPress: async () => {
            setProcessing(true);
            setJob((prev) => (prev ? { ...prev, status: 'processing' } : prev));
            try {
              await caseImportService.processBulkImportJob(
                job.jobId,
                Array.from(selectedIds)
              );
              const refreshed = await caseImportService.getBulkImportJob(job.jobId);
              setJob(refreshed);
              queryClient.invalidateQueries({ queryKey: ['cases'] });
              queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
            } catch (err) {
              Alert.alert(
                'Import Error',
                err instanceof Error ? err.message : 'Bulk import failed.'
              );
            } finally {
              setProcessing(false);
            }
          },
        },
      ]
    );
  };

  const handleDownloadErrorReport = async () => {
    if (!job) return;
    const failed = job.rows.filter(
      (r) =>
        r.validationStatus === 'invalid' ||
        r.validationStatus === 'duplicate' ||
        r.importStatus === 'failed'
    );
    const html = reportsService.buildHtmlDocument(
      'Bulk Import Error Report',
      `Job ${job.jobId} (${job.fileName})`,
      failed.map((r) => [
        String(r.rowNumber),
        r.inputRef,
        r.validationStatus,
        r.importStatus,
        r.reason || '—',
      ]),
      ['Row #', 'Input Ref', 'Validation', 'Import', 'Reason']
    );
    await reportsService.shareHtmlReport(`import_errors_${job.jobId}.html`, html);
  };

  const filteredRows = useMemo(() => {
    if (!job) return [];
    return job.rows.filter((r) => {
      if (filter === 'all') return true;
      if (filter === 'valid') return r.validationStatus === 'valid';
      if (filter === 'invalid') return r.validationStatus === 'invalid';
      if (filter === 'duplicate') return r.validationStatus === 'duplicate';
      if (filter === 'already_exists') {
        return (
          r.validationStatus === 'already_exists' ||
          r.importStatus === 'already_exists'
        );
      }
      if (filter === 'failed') return r.importStatus === 'failed';
      if (filter === 'ready') return r.importStatus === 'ready';
      return true;
    });
  }, [job, filter]);

  return (
    <ScreenContainer scrollable withTopInset>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <ChevronLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.topTitleCol}>
          <Text style={styles.topKicker}>ECOURTSINDIA BATCH</Text>
          <Text style={styles.topTitle}>Bulk Case Import</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      {/* Method Selector */}
      <View style={styles.segmentTrack}>
        <TouchableOpacity
          onPress={() => {
            setMethod('cnr');
            setJob(null);
          }}
          style={[styles.segBtn, method === 'cnr' && styles.segBtnActive]}
        >
          <Text style={[styles.segText, method === 'cnr' && styles.segTextActive]}>
            Method A: CNR CSV
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          onPress={() => {
            setMethod('case_number');
            setJob(null);
          }}
          style={[styles.segBtn, method === 'case_number' && styles.segBtnActive]}
        >
          <Text
            style={[styles.segText, method === 'case_number' && styles.segTextActive]}
          >
            Method B: Case No. CSV
          </Text>
        </TouchableOpacity>
      </View>

      {/* Upload & Sample Card */}
      <View style={styles.card}>
        <View style={styles.btnRow}>
          <Button
            title="Upload CSV"
            variant="outline"
            style={{ flex: 1 }}
            leftIcon={<UploadCloud size={15} color={colors.primaryDark} />}
            onPress={handlePickFile}
          />
          <Button
            title="Sample CSV"
            variant="ghost"
            onPress={() => {
              setRawCsv(method === 'cnr' ? SAMPLE_CNR_CSV : SAMPLE_CASE_CSV);
              setFileName(method === 'cnr' ? 'sample_cnr.csv' : 'sample_cases.csv');
              setJob(null);
            }}
          />
        </View>

        <TextInput
          value={rawCsv}
          onChangeText={setRawCsv}
          multiline
          placeholder={
            method === 'cnr'
              ? 'cnr\nDLHC010001232024'
              : 'state,district,court,case_type,case_number,filing_year'
          }
          placeholderTextColor={colors.textTertiary}
          style={styles.csvInput}
          textAlignVertical="top"
        />

        <Button
          title={creating ? 'Validating & Checking Duplicates...' : 'Validate File'}
          isLoading={creating}
          onPress={handleValidate}
        />
      </View>

      {job && (
        <View style={styles.card}>
          <View style={styles.summaryGrid}>
            <Stat label="Total" value={job.totalRows} />
            <Stat label="Valid" value={job.validRows} />
            <Stat label="Invalid" value={job.invalidRows} />
            <Stat label="Dup/Exist" value={job.duplicateRows + job.existingRows} />
            <Stat label="Imported" value={job.successfulRows} />
            <Stat label="Failed" value={job.failedRows} />
          </View>

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ gap: 6, marginVertical: spacing.xs }}
          >
            {(
              [
                'all',
                'valid',
                'ready',
                'invalid',
                'duplicate',
                'already_exists',
                'failed',
              ] as RowFilter[]
            ).map((f) => (
              <TouchableOpacity
                key={f}
                onPress={() => setFilter(f)}
                style={[styles.filterPill, filter === f && styles.filterPillOn]}
              >
                <Text
                  style={[
                    styles.filterTxt,
                    filter === f && styles.filterTxtOn,
                  ]}
                >
                  {f.replace('_', ' ').toUpperCase()}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>

          <ScrollView style={{ maxHeight: 280 }}>
            {filteredRows.map((row: BulkImportJobRow) => {
              const checked = selectedIds.has(row.rowId);
              const isValid = row.validationStatus === 'valid';
              return (
                <TouchableOpacity
                  key={row.rowId}
                  disabled={!isValid || processing}
                  onPress={() => {
                    setSelectedIds((prev) => {
                      const next = new Set(prev);
                      if (next.has(row.rowId)) next.delete(row.rowId);
                      else next.add(row.rowId);
                      return next;
                    });
                  }}
                  style={styles.rowItem}
                >
                  {row.importStatus === 'imported' ? (
                    <CheckCircle2 size={16} color={colors.successForeground} />
                  ) : !isValid || row.importStatus === 'failed' ? (
                    <AlertCircle size={16} color={colors.danger} />
                  ) : (
                    <View
                      style={[styles.checkbox, checked && styles.checkboxOn]}
                    />
                  )}
                  <View style={{ flex: 1 }}>
                    <Text style={styles.rowTitle}>
                      #{row.rowNumber} · {row.caseNumber || row.inputRef}
                    </Text>
                    <Text style={styles.rowSub}>
                      {row.validationStatus.toUpperCase()} · {row.importStatus.toUpperCase()}
                      {row.reason ? ` — ${row.reason}` : ''}
                    </Text>
                  </View>
                </TouchableOpacity>
              );
            })}
          </ScrollView>

          <View style={styles.actionsCol}>
            <Button
              title={
                processing
                  ? `Processing (${job.processedRows}/${job.validRows})...`
                  : `Import Selected (${selectedIds.size})`
              }
              isLoading={processing}
              disabled={processing || selectedIds.size === 0}
              onPress={handleStartImport}
            />

            {job.failedRows > 0 && !processing && (
              <Button
                title={`Retry Failed (${job.failedRows})`}
                variant="outline"
                leftIcon={<RefreshCw size={14} color={colors.primaryDark} />}
                onPress={async () => {
                  setProcessing(true);
                  try {
                    await caseImportService.retryBulkImportFailures(job.jobId);
                    const refreshed = await caseImportService.getBulkImportJob(
                      job.jobId
                    );
                    setJob(refreshed);
                  } finally {
                    setProcessing(false);
                  }
                }}
              />
            )}

            {processing && (
              <Button
                title="Cancel Job"
                variant="destructive"
                leftIcon={<XCircle size={14} color="#FFFFFF" />}
                onPress={async () => {
                  await caseImportService.cancelBulkImportJob(job.jobId);
                  setProcessing(false);
                }}
              />
            )}

            {(job.invalidRows > 0 || job.failedRows > 0) && (
              <Button
                title="Download Error Report"
                variant="ghost"
                leftIcon={<Download size={14} color={colors.primaryDark} />}
                onPress={handleDownloadErrorReport}
              />
            )}
          </View>
        </View>
      )}
    </ScreenContainer>
  );
}

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <View style={styles.statCell}>
      <Text style={styles.statVal}>{value}</Text>
      <Text style={styles.statLbl}>{label}</Text>
    </View>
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
    fontSize: 12,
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
    marginBottom: spacing.md,
    ...shadows.sm,
  },
  btnRow: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  csvInput: {
    minHeight: 100,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm,
    fontSize: 12,
    color: colors.textPrimary,
  },
  summaryGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.md,
    padding: spacing.xs,
  },
  statCell: { width: '33.33%', alignItems: 'center', paddingVertical: 6 },
  statVal: {
    fontSize: 16,
    fontFamily: typography.fontBold,
    color: colors.primaryDark,
  },
  statLbl: { fontSize: 10, color: colors.textSecondary },
  filterPill: {
    paddingHorizontal: 10,
    height: 28,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSecondary,
    justifyContent: 'center',
  },
  filterPillOn: { backgroundColor: colors.primaryDark },
  filterTxt: { fontSize: 10, fontFamily: typography.fontBold, color: colors.textSecondary },
  filterTxtOn: { color: '#FFFFFF' },
  rowItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  checkbox: {
    width: 16,
    height: 16,
    borderRadius: 4,
    borderWidth: 1.5,
    borderColor: colors.border,
  },
  checkboxOn: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
  },
  rowTitle: { fontSize: 12.5, fontFamily: typography.fontSemiBold, color: colors.textPrimary },
  rowSub: { fontSize: 11, color: colors.textSecondary },
  actionsCol: { gap: spacing.xs, marginTop: spacing.xs },
});
