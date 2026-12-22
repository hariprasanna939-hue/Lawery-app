import {
  EciSearchSummary,
  NormalizedECourtsCase,
  NormalizedHearingEntry,
  NormalizedOrderEntry,
} from "./ecourtsTypes";

function toStringArray(val: unknown): string[] {
  if (Array.isArray(val)) {
    return val
      .map((item) => {
        if (typeof item === "string") return item.trim();
        if (item && typeof item === "object") {
          const obj = item as Record<string, unknown>;
          return String(obj.name || obj.title || obj.partyName || "").trim();
        }
        return "";
      })
      .filter(Boolean);
  }
  if (typeof val === "string" && val.trim()) {
    return val
      .split(/[,\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return [];
}

function normalizeIsoDate(val: unknown): string | null {
  if (!val || typeof val !== "string") return null;
  const trimmed = val.trim();
  if (!trimmed || trimmed.toLowerCase() === "none") return null;
  const isoMatch = trimmed.match(/^(\d{4}-\d{2}-\d{2})/);
  if (isoMatch) return isoMatch[1];
  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return trimmed;
  return parsed.toISOString().slice(0, 10);
}

export function normalizeCnr(raw: string): string {
  return raw.replace(/[^A-Za-z0-9]/g, "").toUpperCase();
}

export function mapEciCasePayload(
  raw: Record<string, unknown>,
  requestId: string | null
): NormalizedECourtsCase {
  const caseDetails = (raw.caseDetails as Record<string, unknown> | undefined) || raw;
  const courtInfo = (raw.court as Record<string, unknown> | undefined) || {};
  const statusInfo = (raw.status as Record<string, unknown> | undefined) || {};

  const cnrNumber = normalizeCnr(
    String(raw.cnr || raw.cnrNumber || caseDetails.cnr || "")
  );
  const caseNumber = String(
    raw.caseNumber ||
      raw.registrationNumber ||
      caseDetails.caseNumber ||
      caseDetails.registrationNumber ||
      cnrNumber
  ).trim();
  const caseType = String(
    raw.caseType || caseDetails.caseType || "Civil / Legal Matter"
  ).trim();

  const petitioners = toStringArray(
    raw.petitioners || raw.petitioner || caseDetails.petitioners
  );
  const respondents = toStringArray(
    raw.respondents || raw.respondent || caseDetails.respondents
  );
  const advocates = toStringArray(
    raw.advocates ||
      raw.petitionerAdvocates ||
      raw.respondentAdvocates ||
      caseDetails.advocates
  );

  const rawHistory = Array.isArray(raw.hearingHistory)
    ? raw.hearingHistory
    : Array.isArray(raw.history)
    ? raw.history
    : [];

  const hearingHistory: NormalizedHearingEntry[] = rawHistory.map((h) => {
    const item = (h as Record<string, unknown>) || {};
    return {
      date: normalizeIsoDate(item.date || item.hearingDate) || "",
      purpose: String(item.purpose || item.businessOnDate || "").trim(),
      stage: String(item.stage || item.purpose || "Hearing").trim(),
      business: String(item.business || item.businessOnDate || item.notes || "").trim(),
      judge: String(item.judge || "").trim(),
    };
  });

  const rawOrders = Array.isArray(raw.orders)
    ? raw.orders
    : Array.isArray(raw.judgments)
    ? raw.judgments
    : [];

  const orders: NormalizedOrderEntry[] = rawOrders.map((o) => {
    const item = (o as Record<string, unknown>) || {};
    return {
      date: normalizeIsoDate(item.date || item.orderDate) || "",
      title: String(item.title || item.orderDetails || "Court Order").trim(),
      orderType: String(item.type || item.orderType || "Order").trim(),
      pdfUrl: item.pdfUrl || item.url ? String(item.pdfUrl || item.url) : null,
    };
  });

  return {
    cnrNumber,
    caseNumber,
    caseType,
    state: String(raw.state || courtInfo.state || "").trim(),
    district: String(raw.district || courtInfo.district || "").trim(),
    courtName: String(
      raw.courtName || courtInfo.name || raw.court || "Not available"
    ).trim(),
    courtCode: String(raw.courtCode || courtInfo.code || "").trim(),
    petitioners,
    respondents,
    advocates,
    judge: String(raw.judge || raw.coram || courtInfo.judge || "").trim(),
    filingDate: normalizeIsoDate(raw.filingDate || caseDetails.filingDate),
    registrationDate: normalizeIsoDate(
      raw.registrationDate || caseDetails.registrationDate
    ),
    nextHearingDate: normalizeIsoDate(
      raw.nextHearingDate || statusInfo.nextHearingDate || raw.nextDate
    ),
    caseStatus: String(
      raw.caseStatus || statusInfo.caseStatus || raw.statusText || "Pending"
    ).trim(),
    stage: String(raw.stage || statusInfo.stage || "").trim(),
    purpose: String(raw.purpose || statusInfo.purpose || "").trim(),
    hearingHistory,
    orders,
    source: "ecourtsindia",
    sourceLastFetchedAt: new Date().toISOString(),
    sourceRequestId: requestId,
  };
}

export function mapEciSearchItem(raw: Record<string, unknown>): EciSearchSummary {
  const petitioners = toStringArray(raw.petitioners || raw.petitioner);
  const respondents = toStringArray(raw.respondents || raw.respondent);

  return {
    cnrNumber: normalizeCnr(String(raw.cnr || raw.cnrNumber || "")),
    caseNumber: String(
      raw.caseNumber || raw.registrationNumber || raw.cnr || ""
    ).trim(),
    courtName: String(raw.courtName || raw.court || "").trim(),
    caseType: String(raw.caseType || "").trim(),
    petitioner: petitioners[0] || String(raw.petitionerName || "").trim(),
    respondent: respondents[0] || String(raw.respondentName || "").trim(),
    caseStatus: String(raw.caseStatus || raw.status || "Pending").trim(),
    filingYear: String(raw.filingYear || raw.year || "").trim(),
  };
}
