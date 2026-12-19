import { BulkImportRow, CaseRecord } from '@/types';

function splitCsvLine(line: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;

  for (let i = 0; i < line.length; i += 1) {
    const ch = line[i];
    if (ch === '"') {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  result.push(current.trim());
  return result;
}

export const bulkImportService = {
  parseImportContent(
    rawText: string,
    existingCases: CaseRecord[]
  ): BulkImportRow[] {
    const existingNumbers = new Set(
      existingCases.map((c) => c.number.trim().toLowerCase())
    );
    const seenInBatch = new Set<string>();
    const trimmed = rawText.trim();
    if (!trimmed) return [];

    let rawRecords: Record<string, string>[] = [];

    if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
      const parsed = JSON.parse(trimmed);
      const arr = Array.isArray(parsed) ? parsed : [parsed];
      rawRecords = arr.map((item) => {
        const obj: Record<string, string> = {};
        for (const [k, v] of Object.entries(item || {})) {
          obj[k.toLowerCase()] = String(v ?? '').trim();
        }
        return obj;
      });
    } else {
      const lines = trimmed
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      if (lines.length < 2) return [];
      const headers = splitCsvLine(lines[0]).map((h) => h.toLowerCase());
      rawRecords = lines.slice(1).map((line) => {
        const cols = splitCsvLine(line);
        const obj: Record<string, string> = {};
        headers.forEach((h, idx) => {
          obj[h] = (cols[idx] || '').trim();
        });
        return obj;
      });
    }

    return rawRecords.map((rec, idx) => {
      const number =
        rec.number || rec.casenumber || rec['case number'] || rec.case_number || '';
      const title =
        rec.title || rec.casetitle || rec['case title'] || rec.case_title || '';
      const type = rec.type || rec.casetype || rec['case type'] || 'Civil';
      const court = rec.court || rec.courtname || rec['court name'] || '';
      const judge = rec.judge || 'Presiding Judge';
      const hearing =
        rec.hearing || rec.nexthearingdate || rec['hearing date'] || '';
      const cnrNumber = rec.cnr || rec.cnrnumber || rec['cnr number'] || '';
      const petitioner = rec.petitioner || '';
      const respondent = rec.respondent || '';
      const priorityRaw = (rec.priority || 'Regular').toLowerCase();
      const priority: 'Regular' | 'High' | 'Urgent' =
        priorityRaw === 'urgent'
          ? 'Urgent'
          : priorityRaw === 'high'
          ? 'High'
          : 'Regular';

      const errors: string[] = [];
      if (!number || number.length < 2) errors.push('Case number is required');
      if (!title || title.length < 3) errors.push('Case title is required');
      if (!court || court.length < 2) errors.push('Court name is required');

      const normNumber = number.trim().toLowerCase();
      const isDuplicate =
        Boolean(normNumber) &&
        (existingNumbers.has(normNumber) || seenInBatch.has(normNumber));
      if (normNumber) seenInBatch.add(normNumber);

      return {
        rowNumber: idx + 1,
        number,
        title,
        type,
        court,
        judge,
        hearing,
        cnrNumber: cnrNumber || undefined,
        petitioner: petitioner || undefined,
        respondent: respondent || undefined,
        priority,
        errors,
        isDuplicate,
      };
    });
  },
};
