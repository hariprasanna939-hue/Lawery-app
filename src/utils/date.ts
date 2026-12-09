/**
 * Date parsing and normalization utilities for AdvocateCaseHub
 */

type TimestampLike = { toDate: () => Date };

const months: Record<string, number> = { jan: 1, january: 1, feb: 2, february: 2, mar: 3, march: 3, apr: 4, april: 4, may: 5, jun: 6, june: 6, jul: 7, july: 7, aug: 8, august: 8, sep: 9, sept: 9, september: 9, oct: 10, october: 10, nov: 11, november: 11, dec: 12, december: 12 };

function dateKey(year: number, month: number, day: number): string | null {
  const local = new Date(year, month - 1, day);
  return Number.isInteger(year) && Number.isInteger(month) && Number.isInteger(day) && local.getFullYear() === year && local.getMonth() === month - 1 && local.getDate() === day
    ? `${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
    : null;
}

/** Build a local date from a date key, avoiding UTC date shifts. */
export function hearingIsoToLocalDate(isoDate: string): Date | null {
  const match = isoDate.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  if (!match || !dateKey(Number(match[1]), Number(match[2]), Number(match[3]))) return null;
  return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]));
}

/** Supports Firestore Timestamps plus legacy `Nov 20` / `20 Nov` values. */
export function parseHearingDateToIso(value: unknown, now: Date = new Date()): string | null {
  if (value instanceof Date && !Number.isNaN(value.getTime())) return dateKey(value.getFullYear(), value.getMonth() + 1, value.getDate());
  if (value && typeof value === 'object' && typeof (value as Partial<TimestampLike>).toDate === 'function') return parseHearingDateToIso((value as TimestampLike).toDate(), now);
  if (typeof value !== 'string') return null;

  const text = value.trim();
  const lower = text.toLowerCase();
  if (!text || lower === 'none') return null;
  if (lower === 'today') return dateKey(now.getFullYear(), now.getMonth() + 1, now.getDate());
  if (lower === 'tomorrow') {
    const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return dateKey(tomorrow.getFullYear(), tomorrow.getMonth() + 1, tomorrow.getDate());
  }
  const ymd = text.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (ymd) return dateKey(Number(ymd[1]), Number(ymd[2]), Number(ymd[3]));
  const dmy = text.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/);
  if (dmy) return Number(dmy[2]) > 12 && Number(dmy[1]) <= 12 ? dateKey(Number(dmy[3]), Number(dmy[1]), Number(dmy[2])) : dateKey(Number(dmy[3]), Number(dmy[2]), Number(dmy[1]));

  const nameWithYear = text.match(/^([a-zA-Z]+)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,)?\s+(\d{4})$/) || text.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-zA-Z]+)(?:,)?\s+(\d{4})$/);
  if (nameWithYear) {
    const dayFirst = /^\d/.test(text);
    const month = months[(dayFirst ? nameWithYear[2] : nameWithYear[1]).toLowerCase()];
    return month ? dateKey(Number(nameWithYear[3]), month, Number(dayFirst ? nameWithYear[1] : nameWithYear[2])) : null;
  }
  const legacy = text.match(/^([a-zA-Z]+)\s+(\d{1,2})(?:st|nd|rd|th)?$/) || text.match(/^(\d{1,2})(?:st|nd|rd|th)?\s+([a-zA-Z]+)$/);
  if (!legacy) return null;
  const dayFirst = /^\d/.test(text);
  const month = months[(dayFirst ? legacy[2] : legacy[1]).toLowerCase()];
  const day = Number(dayFirst ? legacy[1] : legacy[2]);
  if (!month) return null;
  let year = now.getFullYear();
  const candidate = dateKey(year, month, day);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  if (candidate && hearingIsoToLocalDate(candidate)!.getTime() < today.getTime()) year += 1;
  return dateKey(year, month, day);
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

/** Formats an ISO string (YYYY-MM-DD) or Date into "30 November 2026" */
export function formatReadableDate(val: string | Date | null | undefined): string {
  if (!val) return '';
  if (typeof val === 'string' && (!val.trim() || val.trim().toLowerCase() === 'none')) return '';
  let d: Date | null = null;
  if (val instanceof Date) {
    d = val;
  } else if (typeof val === 'string') {
    const iso = parseHearingDateToIso(val);
    if (iso) {
      d = hearingIsoToLocalDate(iso);
    }
  }
  if (!d || Number.isNaN(d.getTime())) return '';
  const day = d.getDate();
  const month = MONTH_NAMES[d.getMonth()];
  const year = d.getFullYear();
  return `${day} ${month} ${year}`;
}

