import { Platform } from 'react-native';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { CaseRecord, CauseListingRecord, ClientRecord, FeeRecord } from '@/types';

export type ReportKind =
  | 'active_cases'
  | 'disposed_cases'
  | 'critical_cases'
  | 'upcoming_hearings'
  | 'court_wise'
  | 'outstanding_fees'
  | 'clients'
  | 'daily_diary';

function escapeHtml(raw: string): string {
  return raw
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

export const reportsService = {
  buildSummary(params: {
    cases: CaseRecord[];
    clients: ClientRecord[];
    fees: FeeRecord[];
    causeListings: CauseListingRecord[];
  }) {
    const { cases, clients, fees, causeListings } = params;
    const activeCases = cases.filter(
      (c) => (c.status || 'active').toLowerCase() === 'active'
    );
    const pendingCases = cases.filter(
      (c) => (c.status || '').toLowerCase() === 'pending'
    );
    const disposedCases = cases.filter(
      (c) => (c.status || '').toLowerCase() === 'disposed'
    );
    const criticalCases = cases.filter(
      (c) => Boolean(c.urgent || c.priority === 'Urgent' || c.priority === 'High')
    );
    const upcomingHearings = cases.filter(
      (c) => Boolean(c.hearing && c.hearing !== 'None' && c.hearing.trim() !== '')
    );

    const courtCounts: Record<string, number> = {};
    for (const c of cases) {
      const courtName = c.court || 'Unspecified Court';
      courtCounts[courtName] = (courtCounts[courtName] || 0) + 1;
    }

    const totalBilled = fees.reduce((sum, f) => sum + f.totalAmount, 0);
    const totalCollected = fees.reduce((sum, f) => sum + f.paidAmount, 0);
    const totalOutstanding = Math.max(0, totalBilled - totalCollected);
    const overdueFees = fees.filter((f) => f.status === 'overdue');

    return {
      activeCases,
      pendingCases,
      disposedCases,
      criticalCases,
      upcomingHearings,
      courtCounts,
      clients,
      causeListings,
      totalBilled,
      totalCollected,
      totalOutstanding,
      overdueFees,
    };
  },

  buildHtmlDocument(title: string, subtitle: string, rows: string[][], headers: string[]): string {
    const ths = headers.map((h) => `<th>${escapeHtml(h)}</th>`).join('');
    const trs = rows
      .map(
        (cols) =>
          `<tr>${cols.map((c) => `<td>${escapeHtml(c || '—')}</td>`).join('')}</tr>`
      )
      .join('');

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<title>${escapeHtml(title)}</title>
<style>
  body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; padding: 24px; color: #17151C; }
  h1 { color: #292531; margin-bottom: 4px; font-size: 20px; }
  p.sub { color: #716879; margin-top: 0; font-size: 12px; }
  table { width: 100%; border-collapse: collapse; margin-top: 16px; font-size: 12px; }
  th { background: #292531; color: #FFFFFF; text-align: left; padding: 8px 10px; }
  td { border-bottom: 1px solid #E2DDE7; padding: 8px 10px; vertical-align: top; }
  tr:nth-child(even) td { background: #F7F5FA; }
  .footer { margin-top: 24px; font-size: 11px; color: #716879; }
</style>
</head>
<body>
  <h1>AdvocateCaseHub — ${escapeHtml(title)}</h1>
  <p class="sub">${escapeHtml(subtitle)} · Generated ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })} IST</p>
  <table>
    <thead><tr>${ths}</tr></thead>
    <tbody>${trs || `<tr><td colspan="${headers.length}">No records available.</td></tr>`}</tbody>
  </table>
  <p class="footer">Generated from AdvocateCaseHub Practice Workspace.</p>
</body>
</html>`;
  },

  async shareHtmlReport(filename: string, html: string): Promise<void> {
    if (Platform.OS === 'web') {
      const blob = new Blob([html], { type: 'text/html' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      a.click();
      URL.revokeObjectURL(url);
      return;
    }

    const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory;
    if (!baseDir) throw new Error('Device storage directory unavailable.');
    const fileUri = `${baseDir}${filename}`;
    await FileSystem.writeAsStringAsync(fileUri, html, {
      encoding: FileSystem.EncodingType.UTF8,
    });

    const canShare = await Sharing.isAvailableAsync();
    if (!canShare) {
      throw new Error('Sharing is not available on this device.');
    }
    await Sharing.shareAsync(fileUri, {
      mimeType: 'text/html',
      dialogTitle: `Share ${filename}`,
    });
  },
};
