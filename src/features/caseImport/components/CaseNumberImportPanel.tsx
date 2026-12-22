import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  ScrollView,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQueryClient } from '@tanstack/react-query';
import { ChevronRight, Search } from 'lucide-react-native';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { caseImportService } from '../services/caseImportService';
import { CasePreviewCard } from './CasePreviewCard';
import {
  CourtReferenceOption,
  EciSearchSummary,
  NormalizedECourtsCase,
} from '../types/caseImport.types';
import { colors, spacing, typography, radii } from '@/theme';

export function CaseNumberImportPanel({ onCancel }: { onCancel: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();

  const [states, setStates] = useState<CourtReferenceOption[]>([]);
  const [districts, setDistricts] = useState<CourtReferenceOption[]>([]);
  const [courts, setCourts] = useState<CourtReferenceOption[]>([]);
  const [caseTypes, setCaseTypes] = useState<CourtReferenceOption[]>([]);

  const [stateCode, setStateCode] = useState('');
  const [districtCode, setDistrictCode] = useState('');
  const [courtCode, setCourtCode] = useState('');
  const [caseType, setCaseType] = useState('');
  const [caseNumber, setCaseNumber] = useState('');
  const [filingYear, setFilingYear] = useState('2026');

  const [refError, setRefError] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<EciSearchSummary[]>([]);
  const [searchedOnce, setSearchedOnce] = useState(false);

  const [loadingDetail, setLoadingDetail] = useState(false);
  const [preview, setPreview] = useState<NormalizedECourtsCase | null>(null);
  const [existingCase, setExistingCase] = useState<{
    id: string;
    caseNumber: string;
    title: string;
  } | null>(null);
  const [importing, setImporting] = useState(false);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [st, ct] = await Promise.all([
          caseImportService.getCourtReferenceData({ level: 'states' }),
          caseImportService.getCourtReferenceData({ level: 'case_types' }),
        ]);
        if (active) {
          setStates(st);
          setCaseTypes(ct);
        }
      } catch (err) {
        if (active) {
          setRefError(
            err instanceof Error
              ? err.message
              : 'Court reference data unavailable. Ensure backend ECI_API_KEY is configured.'
          );
        }
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    if (!stateCode) {
      setDistricts([]);
      setDistrictCode('');
      return;
    }
    caseImportService
      .getCourtReferenceData({ level: 'districts', stateCode })
      .then(setDistricts)
      .catch(() => setDistricts([]));
  }, [stateCode]);

  useEffect(() => {
    if (!stateCode || !districtCode) {
      setCourts([]);
      setCourtCode('');
      return;
    }
    caseImportService
      .getCourtReferenceData({ level: 'courts', stateCode, districtCode })
      .then(setCourts)
      .catch(() => setCourts([]));
  }, [stateCode, districtCode]);

  const handleSearch = async () => {
    if (searching) return;
    const trimmedCaseNo = caseNumber.trim();
    const trimmedYear = filingYear.trim();
    if (!trimmedCaseNo) {
      Alert.alert('Invalid Case Number', 'Please enter a valid case number.');
      return;
    }
    if (!/^\d{4}$/.test(trimmedYear) || Number(trimmedYear) < 1950 || Number(trimmedYear) > 2030) {
      Alert.alert('Invalid Filing Year', 'Please enter a valid 4-digit filing year (e.g. 2024).');
      return;
    }
    setSearching(true);
    setSearchedOnce(true);
    setPreview(null);
    setResults([]);
    try {
      const res = await caseImportService.searchCases({
        stateCode: stateCode || undefined,
        districtCode: districtCode || undefined,
        courtCode: courtCode || undefined,
        caseType: caseType || undefined,
        caseNumber: caseNumber.trim(),
        filingYear: filingYear.trim(),
      });
      setResults(res.results);
    } catch (err) {
      Alert.alert(
        'Search Failed',
        err instanceof Error ? err.message : 'Unable to search cases.'
      );
    } finally {
      setSearching(false);
    }
  };

  const handleSelectResult = async (item: EciSearchSummary) => {
    setLoadingDetail(true);
    try {
      const res = await caseImportService.getCaseByCnr(item.cnrNumber);
      setPreview(res.caseData);
      setExistingCase(res.existingCase);
    } catch (err) {
      Alert.alert(
        'Fetch Details Failed',
        err instanceof Error ? err.message : 'Unable to load full case details.'
      );
    } finally {
      setLoadingDetail(false);
    }
  };

  return (
    <View style={styles.wrap}>
      <View style={styles.card}>
        <Text style={styles.title}>Import Using Case Number</Text>
        <Text style={styles.sub}>
          Select State → District → Court → Case Type, or enter case number and
          year directly.
        </Text>

        {Boolean(refError) && <Text style={styles.errBanner}>{refError}</Text>}

        <OptionStrip
          label="State"
          options={states}
          selected={stateCode}
          onSelect={(c) => {
            setStateCode(c);
            setDistrictCode('');
            setCourtCode('');
          }}
        />
        {districts.length > 0 && (
          <OptionStrip
            label="District"
            options={districts}
            selected={districtCode}
            onSelect={(c) => {
              setDistrictCode(c);
              setCourtCode('');
            }}
          />
        )}
        {courts.length > 0 && (
          <OptionStrip
            label="Court Complex / Court"
            options={courts}
            selected={courtCode}
            onSelect={setCourtCode}
          />
        )}
        {caseTypes.length > 0 && (
          <OptionStrip
            label="Case Type"
            options={caseTypes}
            selected={caseType}
            onSelect={setCaseType}
          />
        )}

        <Input
          label="Case Number *"
          placeholder="e.g. 138"
          value={caseNumber}
          onChangeText={setCaseNumber}
        />
        <Input
          label="Filing Year *"
          placeholder="e.g. 2024"
          keyboardType="numeric"
          value={filingYear}
          onChangeText={setFilingYear}
        />

        <Button
          title={searching ? 'Searching...' : 'Search Cases'}
          isLoading={searching}
          leftIcon={<Search size={15} color="#FFFFFF" />}
          onPress={handleSearch}
        />
      </View>

      {loadingDetail && (
        <View style={styles.loadingRow}>
          <ActivityIndicator size="small" color={colors.primaryDark} />
          <Text style={styles.loadingTxt}>Fetching full case record...</Text>
        </View>
      )}

      {!preview && searchedOnce && !searching && results.length === 0 && (
        <View style={styles.emptyBox}>
          <Text style={styles.emptyTxt}>
            No matching cases found. Verify the court, case type, number, and
            year.
          </Text>
        </View>
      )}

      {!preview && results.length > 0 && (
        <View style={styles.card}>
          <Text style={styles.title}>Matching Cases ({results.length})</Text>
          {results.map((item) => (
            <TouchableOpacity
              key={item.cnrNumber}
              onPress={() => handleSelectResult(item)}
              style={styles.resultRow}
            >
              <View style={{ flex: 1 }}>
                <Text style={styles.resTitle}>
                  {item.caseNumber} · {item.caseType || 'Matter'}
                </Text>
                <Text style={styles.resSub}>
                  {item.petitioner || 'Petitioner'} vs{' '}
                  {item.respondent || 'Respondent'}
                </Text>
                <Text style={styles.resMeta}>
                  {item.cnrNumber} · {item.courtName} · {item.caseStatus}
                </Text>
              </View>
              <ChevronRight size={16} color={colors.primaryDark} />
            </TouchableOpacity>
          ))}
        </View>
      )}

      {preview && (
        <CasePreviewCard
          caseData={preview}
          existingCase={existingCase}
          isImporting={importing}
          onImport={async (overrides) => {
            setImporting(true);
            try {
              const saved = await caseImportService.importCase({
                caseData: preview,
                overrides,
              });
              queryClient.invalidateQueries({ queryKey: ['cases'] });
              queryClient.invalidateQueries({ queryKey: ['dashboard-metrics'] });
              router.replace({
                pathname: '/(app)/cases/[caseId]',
                params: { caseId: saved.caseId },
              });
            } catch (err) {
              Alert.alert(
                'Import Error',
                err instanceof Error ? err.message : 'Unable to save case.'
              );
            } finally {
              setImporting(false);
            }
          }}
          onOpenExisting={(caseId) =>
            router.replace({
              pathname: '/(app)/cases/[caseId]',
              params: { caseId },
            })
          }
          onCancel={() => {
            setPreview(null);
            onCancel();
          }}
        />
      )}
    </View>
  );
}

function OptionStrip({
  label,
  options,
  selected,
  onSelect,
}: {
  label: string;
  options: CourtReferenceOption[];
  selected: string;
  onSelect: (code: string) => void;
}) {
  if (options.length === 0) return null;
  return (
    <View style={{ marginBottom: spacing.xs }}>
      <Text style={styles.optLabel}>{label}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{ gap: 6 }}
      >
        {options.slice(0, 30).map((opt) => {
          const active = selected === opt.code;
          return (
            <TouchableOpacity
              key={opt.code}
              onPress={() => onSelect(opt.code)}
              style={[styles.pill, active && styles.pillActive]}
            >
              <Text style={[styles.pillTxt, active && styles.pillTxtActive]}>
                {opt.name}
              </Text>
            </TouchableOpacity>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { gap: spacing.md },
  card: {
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
  errBanner: {
    fontSize: 11.5,
    color: colors.warningForeground,
    backgroundColor: colors.warningLight,
    padding: spacing.sm,
    borderRadius: radii.md,
  },
  optLabel: {
    fontSize: 11,
    fontFamily: typography.fontSemiBold,
    color: colors.textSecondary,
    marginBottom: 4,
  },
  pill: {
    paddingHorizontal: 10,
    height: 30,
    borderRadius: radii.full,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    justifyContent: 'center',
  },
  pillActive: {
    backgroundColor: colors.primaryDark,
    borderColor: colors.primaryDark,
  },
  pillTxt: {
    fontSize: 11.5,
    color: colors.textSecondary,
    fontFamily: typography.fontMedium,
  },
  pillTxtActive: {
    color: '#FFFFFF',
    fontFamily: typography.fontSemiBold,
  },
  loadingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    padding: spacing.md,
  },
  loadingTxt: {
    fontSize: 13,
    color: colors.textSecondary,
  },
  emptyBox: {
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radii.lg,
    padding: spacing.md,
  },
  emptyTxt: {
    fontSize: 12.5,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: 8,
  },
  resTitle: {
    fontSize: 13.5,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  resSub: {
    fontSize: 12,
    color: colors.textSecondary,
    marginTop: 2,
  },
  resMeta: {
    fontSize: 11,
    color: colors.textTertiary,
    marginTop: 2,
  },
});
