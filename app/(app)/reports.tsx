import React, { useMemo, useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TouchableOpacity,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { useRouter } from 'expo-router';
import { useQuery } from '@tanstack/react-query';
import {
  BarChart3,
  Briefcase,
  Calendar,
  ChevronLeft,
  Download,
  Flame,
  IndianRupee,
  Landmark,
  Users,
} from 'lucide-react-native';
import { ScreenContainer } from '@/components/layout/ScreenContainer';
import { LoadingState } from '@/components/ui/LoadingState';
import { casesService } from '@/services/cases.service';
import { clientsService } from '@/services/clients.service';
import { feesService } from '@/services/fees.service';
import { causeListService } from '@/services/causelist.service';
import { reportsService, ReportKind } from '@/services/reports.service';
import { colors, spacing, typography, radii, shadows } from '@/theme';

export default function ReportsScreen() {
  const router = useRouter();
  const [exporting, setExporting] = useState<ReportKind | null>(null);

  const { data: cases = [], isLoading: casesLoading } = useQuery({
    queryKey: ['cases'],
    queryFn: () => casesService.getCases(),
  });
  const { data: clients = [] } = useQuery({
    queryKey: ['clients'],
    queryFn: () => clientsService.getClients(),
  });
  const { data: fees = [] } = useQuery({
    queryKey: ['fees'],
    queryFn: () => feesService.getFees(),
  });
  const { data: causeListings = [] } = useQuery({
    queryKey: ['cause-listings'],
    queryFn: () => causeListService.getListings(),
  });

  const summary = useMemo(
    () =>
      reportsService.buildSummary({
        cases,
        clients,
        fees,
        causeListings,
      }),
    [cases, clients, fees, causeListings]
  );

  const handleExport = async (kind: ReportKind) => {
    setExporting(kind);
    try {
      let title = 'Practice Report';
      let subtitle = '';
      let headers: string[] = [];
      let rows: string[][] = [];

      switch (kind) {
        case 'active_cases':
          title = 'Active Cases Report';
          subtitle = `${summary.activeCases.length} active matters`;
          headers = ['Case No', 'Title', 'Court', 'Next Hearing', 'Stage'];
          rows = summary.activeCases.map((c) => [
            c.number,
            c.title,
            c.court,
            c.hearing || 'Unset',
            c.stage || c.status || 'Active',
          ]);
          break;
        case 'disposed_cases':
          title = 'Disposed Cases Report';
          subtitle = `${summary.disposedCases.length} disposed matters`;
          headers = ['Case No', 'Title', 'Court', 'Judge'];
          rows = summary.disposedCases.map((c) => [
            c.number,
            c.title,
            c.court,
            c.judge,
          ]);
          break;
        case 'critical_cases':
          title = 'Critical & Urgent Cases Report';
          subtitle = `${summary.criticalCases.length} high-priority matters`;
          headers = ['Case No', 'Title', 'Priority', 'Court', 'Next Hearing'];
          rows = summary.criticalCases.map((c) => [
            c.number,
            c.title,
            c.urgent ? 'URGENT' : c.priority || 'High',
            c.court,
            c.hearing || 'Unset',
          ]);
          break;
        case 'upcoming_hearings':
          title = 'Upcoming Hearings Report';
          subtitle = `${summary.upcomingHearings.length} scheduled hearings`;
          headers = ['Date', 'Time', 'Case No', 'Title', 'Court'];
          rows = summary.upcomingHearings.map((c) => [
            c.hearing,
            c.hearingTime || '10:00 AM',
            c.number,
            c.title,
            c.court,
          ]);
          break;
        case 'court_wise':
          title = 'Court-Wise Case Distribution';
          subtitle = `${Object.keys(summary.courtCounts).length} courts`;
          headers = ['Court Name', 'Total Matters'];
          rows = Object.entries(summary.courtCounts).map(([court, cnt]) => [
            court,
            String(cnt),
          ]);
          break;
        case 'outstanding_fees':
          title = 'Outstanding Fees Report';
          subtitle = `Total Outstanding: ₹${summary.totalOutstanding.toLocaleString('en-IN')}`;
          headers = ['Client', 'Description', 'Billed', 'Paid', 'Balance', 'Due Date', 'Status'];
          rows = fees.map((f) => [
            f.clientName,
            f.title,
            `₹${f.totalAmount}`,
            `₹${f.paidAmount}`,
            `₹${Math.max(0, f.totalAmount - f.paidAmount)}`,
            f.dueDate || '—',
            f.status.toUpperCase(),
          ]);
          break;
        case 'clients':
          title = 'Client Portfolio Report';
          subtitle = `${clients.length} total clients`;
          headers = ['Name', 'Phone', 'Email', 'Status'];
          rows = clients.map((cl) => [
            cl.name,
            cl.phone || '—',
            cl.email || '—',
            cl.status,
          ]);
          break;
        case 'daily_diary':
          title = 'Daily Court Diary';
          subtitle = `${causeListings.length} cause-list items`;
          headers = ['Item', 'Case No', 'Court / Hall', 'Bench', 'Status'];
          rows = causeListings.map((l) => [
            l.item || '—',
            l.caseNumber,
            `${l.court} ${l.courtHall || ''}`.trim(),
            l.bench || '—',
            l.status,
          ]);
          break;
      }

      const html = reportsService.buildHtmlDocument(
        title,
        subtitle,
        rows,
        headers
      );
      await reportsService.shareHtmlReport(`${kind}_report.html`, html);
    } catch (err) {
      Alert.alert(
        'Export Failed',
        err instanceof Error ? err.message : 'Unable to export report.'
      );
    } finally {
      setExporting(null);
    }
  };

  if (casesLoading) {
    return (
      <ScreenContainer withTopInset>
        <LoadingState message="Compiling practice reports..." />
      </ScreenContainer>
    );
  }

  const reportCards: {
    kind: ReportKind;
    title: string;
    count: string;
    subtitle: string;
    Icon: typeof Briefcase;
  }[] = [
    {
      kind: 'daily_diary',
      title: 'Daily Court Diary',
      count: `${summary.causeListings.length} items`,
      subtitle: 'Printable court diary & cause-list schedule',
      Icon: Calendar,
    },
    {
      kind: 'active_cases',
      title: 'Active Cases Report',
      count: `${summary.activeCases.length} matters`,
      subtitle: 'Currently pending adjudication across courts',
      Icon: Briefcase,
    },
    {
      kind: 'critical_cases',
      title: 'Critical & Urgent Cases',
      count: `${summary.criticalCases.length} urgent`,
      subtitle: 'High-priority & urgent flagged proceedings',
      Icon: Flame,
    },
    {
      kind: 'upcoming_hearings',
      title: 'Upcoming Hearings',
      count: `${summary.upcomingHearings.length} scheduled`,
      subtitle: 'Chronological hearing dates & court rooms',
      Icon: BarChart3,
    },
    {
      kind: 'court_wise',
      title: 'Court-Wise Breakdown',
      count: `${Object.keys(summary.courtCounts).length} courts`,
      subtitle: 'Matter distribution by court complex',
      Icon: Landmark,
    },
    {
      kind: 'outstanding_fees',
      title: 'Outstanding Fees',
      count: `₹${summary.totalOutstanding.toLocaleString('en-IN')}`,
      subtitle: `${summary.overdueFees.length} overdue · Paid & pending ledger`,
      Icon: IndianRupee,
    },
    {
      kind: 'clients',
      title: 'Client Directory Report',
      count: `${summary.clients.length} clients`,
      subtitle: 'Client portfolio with contact & status summary',
      Icon: Users,
    },
    {
      kind: 'disposed_cases',
      title: 'Disposed Cases Report',
      count: `${summary.disposedCases.length} closed`,
      subtitle: 'Completed and disposed case archive',
      Icon: Briefcase,
    },
  ];

  return (
    <ScreenContainer scrollable withTopInset>
      <View style={styles.topBar}>
        <TouchableOpacity onPress={() => router.back()} style={styles.iconBtn}>
          <ChevronLeft size={20} color={colors.textPrimary} />
        </TouchableOpacity>
        <View style={styles.topTitleCol}>
          <Text style={styles.topKicker}>ANALYTICS & EXPORT</Text>
          <Text style={styles.topTitle}>Practice Reports</Text>
        </View>
        <View style={{ width: 40 }} />
      </View>

      <View style={styles.banner}>
        <Text style={styles.bannerTitle}>Live Firebase Practice Metrics</Text>
        <Text style={styles.bannerSub}>
          Tap any report below to export a shareable, printable Court Diary or
          practice summary.
        </Text>
      </View>

      {reportCards.map((item) => {
        const Icon = item.Icon;
        const busy = exporting === item.kind;
        return (
          <TouchableOpacity
            key={item.kind}
            activeOpacity={0.8}
            disabled={Boolean(exporting)}
            onPress={() => handleExport(item.kind)}
            style={styles.card}
          >
            <View style={styles.cardIcon}>
              <Icon size={18} color={colors.primaryDark} />
            </View>
            <View style={{ flex: 1, minWidth: 0 }}>
              <View style={styles.cardHead}>
                <Text style={styles.cardTitle} numberOfLines={1}>
                  {item.title}
                </Text>
                <Text style={styles.cardCount}>{item.count}</Text>
              </View>
              <Text style={styles.cardSub} numberOfLines={1}>
                {item.subtitle}
              </Text>
            </View>
            <View style={styles.exportPill}>
              {busy ? (
                <ActivityIndicator size="small" color={colors.primaryDark} />
              ) : (
                <Download size={15} color={colors.primaryDark} />
              )}
            </View>
          </TouchableOpacity>
        );
      })}
    </ScreenContainer>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.sm,
    marginBottom: spacing.xs,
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
  banner: {
    backgroundColor: colors.primaryDark,
    borderRadius: radii.xl,
    padding: spacing.md,
    marginBottom: spacing.md,
  },
  bannerTitle: {
    fontSize: 15,
    fontFamily: typography.fontBold,
    color: '#FFFFFF',
    marginBottom: 4,
  },
  bannerSub: {
    fontSize: 12,
    lineHeight: 17,
    fontFamily: typography.fontRegular,
    color: colors.lavenderSoft,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    backgroundColor: colors.card,
    borderRadius: radii.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm + 2,
    ...shadows.sm,
  },
  cardIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: colors.lavenderSoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cardHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  cardTitle: {
    flex: 1,
    fontSize: 14.5,
    fontFamily: typography.fontBold,
    color: colors.textPrimary,
  },
  cardCount: {
    fontSize: 12.5,
    fontFamily: typography.fontBold,
    color: colors.primaryDark,
    fontVariant: ['tabular-nums'],
  },
  cardSub: {
    fontSize: 11.5,
    fontFamily: typography.fontRegular,
    color: colors.textSecondary,
    marginTop: 2,
  },
  exportPill: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.surfaceSecondary,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
