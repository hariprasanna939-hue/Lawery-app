import React, { useState } from 'react';
import { View, Text, StyleSheet, TouchableOpacity } from 'react-native';
import { AlertTriangle, CheckCircle2, Edit3 } from 'lucide-react-native';
import { Input } from '@/components/ui/Input';
import { Button } from '@/components/ui/Button';
import { NormalizedECourtsCase } from '../types/caseImport.types';
import { colors, spacing, typography, radii, shadows } from '@/theme';

interface Props {
  caseData: NormalizedECourtsCase;
  existingCase?: { id: string; caseNumber: string; title: string } | null;
  isImporting?: boolean;
  onImport: (overrides?: {
    title?: string;
    caseNumber?: string;
    courtName?: string;
    judge?: string;
    petitioner?: string;
    respondent?: string;
  }) => void;
  onOpenExisting?: (caseId: string) => void;
  onRefreshExisting?: () => void;
  onCancel: () => void;
}

export function CasePreviewCard({
  caseData,
  existingCase,
  isImporting,
  onImport,
  onOpenExisting,
  onRefreshExisting,
  onCancel,
}: Props) {
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(
    `${caseData.petitioners[0] || 'Petitioner'} vs ${caseData.respondents[0] || 'Respondent'}`
  );
  const [caseNumber, setCaseNumber] = useState(caseData.caseNumber || '');
  const [courtName, setCourtName] = useState(caseData.courtName || '');
  const [judge, setJudge] = useState(caseData.judge || '');

  const fieldOrNa = (val?: string | null) =>
    val && val.trim() ? val.trim() : 'Not available';

  return (
    <View style={styles.card}>
      <View style={styles.headerRow}>
        <View style={styles.sourceBadge}>
          <CheckCircle2 size={13} color={colors.successForeground} />
          <Text style={styles.sourceText}>eCourtsIndia Verified Preview</Text>
        </View>
        <Text style={styles.cnrText}>{caseData.cnrNumber}</Text>
      </View>

      {existingCase && (
        <View style={styles.dupBanner}>
          <AlertTriangle size={16} color={colors.warningForeground} />
          <View style={{ flex: 1, gap: 6 }}>
            <Text style={styles.dupText}>
              This CNR already exists in your portfolio ({existingCase.caseNumber}).
            </Text>
            <View style={{ flexDirection: 'row', gap: 8 }}>
              {onOpenExisting && (
                <Button
                  title="Open Existing"
                  size="sm"
                  onPress={() => onOpenExisting(existingCase.id)}
                />
              )}
              {onRefreshExisting && (
                <Button
                  title="Refresh Data"
                  size="sm"
                  variant="outline"
                  onPress={onRefreshExisting}
                />
              )}
            </View>
          </View>
        </View>
      )}

      {editing ? (
        <View style={{ gap: spacing.xs, marginTop: spacing.xs }}>
          <Input label="Case Title" value={title} onChangeText={setTitle} />
          <Input label="Case Number" value={caseNumber} onChangeText={setCaseNumber} />
          <Input label="Court Name" value={courtName} onChangeText={setCourtName} />
          <Input label="Judge" value={judge} onChangeText={setJudge} />
        </View>
      ) : (
        <View style={styles.detailsGrid}>
          <Row label="Case Number" value={fieldOrNa(caseData.caseNumber)} />
          <Row label="Case Type" value={fieldOrNa(caseData.caseType)} />
          <Row label="Court" value={fieldOrNa(caseData.courtName)} />
          <Row
            label="State / District"
            value={
              caseData.state || caseData.district
                ? `${caseData.state || '—'} / ${caseData.district || '—'}`
                : 'Not available'
            }
          />
          <Row label="Status" value={fieldOrNa(caseData.caseStatus)} />
          <Row label="Stage / Purpose" value={fieldOrNa(caseData.stage || caseData.purpose)} />
          <Row label="Filing Date" value={fieldOrNa(caseData.filingDate)} />
          <Row label="Registration Date" value={fieldOrNa(caseData.registrationDate)} />
          <Row label="Next Hearing" value={fieldOrNa(caseData.nextHearingDate)} />
          <Row label="Judge" value={fieldOrNa(caseData.judge)} />
          <Row
            label="Petitioners"
            value={caseData.petitioners.length ? caseData.petitioners.join(', ') : 'Not available'}
          />
          <Row
            label="Respondents"
            value={caseData.respondents.length ? caseData.respondents.join(', ') : 'Not available'}
          />
          <Row
            label="Advocates"
            value={caseData.advocates.length ? caseData.advocates.join(', ') : 'Not available'}
          />
          <Row
            label="Hearing History"
            value={`${caseData.hearingHistory.length} recorded hearings`}
          />
          <Row
            label="Orders / Judgments"
            value={`${caseData.orders.length} available orders`}
          />
        </View>
      )}

      <View style={styles.actionsRow}>
        <Button
          title="Cancel"
          variant="ghost"
          size="sm"
          onPress={onCancel}
        />
        <TouchableOpacity
          onPress={() => setEditing((e) => !e)}
          style={styles.editToggle}
        >
          <Edit3 size={14} color={colors.primaryDark} />
          <Text style={styles.editText}>
            {editing ? 'Preview' : 'Edit Before Saving'}
          </Text>
        </TouchableOpacity>
        <Button
          title={isImporting ? 'Saving...' : 'Import Case'}
          size="sm"
          isLoading={isImporting}
          disabled={Boolean(existingCase) || isImporting}
          onPress={() =>
            onImport(
              editing
                ? { title, caseNumber, courtName, judge }
                : undefined
            )
          }
        />
      </View>
    </View>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.detailRow}>
      <Text style={styles.detailLbl}>{label}</Text>
      <Text style={styles.detailVal}>{value}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.card,
    borderRadius: radii.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.sm,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    flexWrap: 'wrap',
    gap: 8,
  },
  sourceBadge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.successLight,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderRadius: radii.full,
  },
  sourceText: {
    fontSize: 11,
    fontFamily: typography.fontBold,
    color: colors.successForeground,
  },
  cnrText: {
    fontSize: 12,
    fontFamily: typography.fontBold,
    color: colors.primaryDark,
  },
  dupBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: colors.warningLight,
    borderWidth: 1,
    borderColor: colors.warningBorder,
    borderRadius: radii.md,
    padding: spacing.sm,
  },
  dupText: {
    fontSize: 12,
    fontFamily: typography.fontMedium,
    color: colors.warningForeground,
  },
  detailsGrid: {
    borderTopWidth: 1,
    borderTopColor: colors.divider,
    paddingTop: spacing.xs,
    gap: 6,
  },
  detailRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  detailLbl: {
    fontSize: 11.5,
    fontFamily: typography.fontMedium,
    color: colors.textTertiary,
    width: 118,
  },
  detailVal: {
    flex: 1,
    fontSize: 12.5,
    fontFamily: typography.fontSemiBold,
    color: colors.textPrimary,
    textAlign: 'right',
  },
  actionsRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
    marginTop: spacing.xs,
    paddingTop: spacing.sm,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  editToggle: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 6,
  },
  editText: {
    fontSize: 12,
    fontFamily: typography.fontSemiBold,
    color: colors.primaryDark,
  },
});
