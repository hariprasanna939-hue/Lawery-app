import { eciRequest, EciApiError } from "./ecourtsClient";
import { mapEciCasePayload, mapEciSearchItem, normalizeCnr } from "./ecourtsMapper";
import {
  CourtReferenceOption,
  EciSearchSummary,
  NormalizedECourtsCase,
} from "./ecourtsTypes";

const REFERENCE_TTL_MS = 1000 * 60 * 30; // 30 minutes
const refCache = new Map<string, { expiresAt: number; data: unknown }>();

function getCached<T>(key: string): T | null {
  const hit = refCache.get(key);
  if (!hit || Date.now() > hit.expiresAt) {
    refCache.delete(key);
    return null;
  }
  return hit.data as T;
}

function setCached(key: string, data: unknown): void {
  refCache.set(key, { expiresAt: Date.now() + REFERENCE_TTL_MS, data });
}

export async function fetchCaseByCnr(rawCnr: string): Promise<NormalizedECourtsCase> {
  const cnr = normalizeCnr(rawCnr);
  if (cnr.length < 10 || cnr.length > 24) {
    throw new EciApiError(
      "Please enter a valid CNR number (typically 16 alphanumeric characters).",
      400
    );
  }

  const res = await eciRequest<Record<string, unknown>>(
    `/api/partner/case/${encodeURIComponent(cnr)}`,
    { method: "GET" }
  );

  const normalized = mapEciCasePayload(res.data || {}, res.meta?.request_id || null);
  if (!normalized.cnrNumber) {
    normalized.cnrNumber = cnr;
  }
  return normalized;
}

export async function searchCasesV2(params: {
  stateCode?: string;
  districtCode?: string;
  courtCode?: string;
  caseType?: string;
  caseNumber?: string;
  filingYear?: string;
  query?: string;
  pageSize?: number;
  page?: number;
}): Promise<{
  results: EciSearchSummary[];
  requestId: string | null;
  total: number;
}> {
  const rawCaseNo = params.caseNumber?.trim();
  const rawYear = params.filingYear?.trim();
  const formattedCaseNumbers =
    rawCaseNo && rawYear && !rawCaseNo.includes("/")
      ? `${rawCaseNo}/${rawYear}`
      : rawCaseNo;

  const queryParams: Record<string, string | number | undefined> = {
    stateCodes: params.stateCode,
    districtCodes: params.districtCode,
    courtCodes: params.courtCode,
    caseTypes: params.caseType,
    caseNumbers: formattedCaseNumbers,
    filingYears: rawYear,
    query: params.query,
    pageSize: Math.min(200, Math.max(1, params.pageSize ?? 20)),
    page: Math.max(1, params.page ?? 1),
  };

  const res = await eciRequest<unknown>("/api/partner/v2/search", {
    method: "GET",
    query: queryParams,
  });

  const rawList = Array.isArray(res.data)
    ? res.data
    : Array.isArray((res.data as Record<string, unknown>)?.results)
    ? ((res.data as Record<string, unknown>).results as unknown[])
    : Array.isArray((res.data as Record<string, unknown>)?.cases)
    ? ((res.data as Record<string, unknown>).cases as unknown[])
    : [];

  const results = rawList
    .map((item) => mapEciSearchItem((item as Record<string, unknown>) || {}))
    .filter((item) => Boolean(item.cnrNumber));

  return {
    results,
    requestId: res.meta?.request_id || null,
    total: Number(res.meta?.total ?? results.length),
  };
}

export async function queueCaseRefresh(rawCnr: string): Promise<{
  queued: boolean;
  status: string;
  requestId: string | null;
}> {
  const cnr = normalizeCnr(rawCnr);
  if (cnr.length < 10) {
    throw new EciApiError("Valid CNR is required to queue a refresh.", 400);
  }

  const res = await eciRequest<Record<string, unknown>>(
    `/api/partner/case/${encodeURIComponent(cnr)}/refresh`,
    { method: "POST" }
  );

  return {
    queued: true,
    status: String(res.data?.status || "QUEUED"),
    requestId: res.meta?.request_id || null,
  };
}

function mapOptionList(raw: unknown): CourtReferenceOption[] {
  const arr = Array.isArray(raw)
    ? raw
    : Array.isArray((raw as Record<string, unknown>)?.items)
    ? ((raw as Record<string, unknown>).items as unknown[])
    : [];

  return arr
    .map((entry) => {
      if (typeof entry === "string") {
        return { code: entry, name: entry };
      }
      const obj = (entry as Record<string, unknown>) || {};
      const code = String(
        obj.code || obj.id || obj.stateCode || obj.districtCode || obj.courtCode || obj.value || ""
      ).trim();
      const name = String(
        obj.name || obj.label || obj.title || obj.stateName || obj.districtName || obj.courtName || code
      ).trim();
      return { code, name };
    })
    .filter((o) => Boolean(o.code));
}

export async function fetchCourtReferenceData(params: {
  level: "states" | "districts" | "courts" | "case_types";
  stateCode?: string;
  districtCode?: string;
}): Promise<CourtReferenceOption[]> {
  const cacheKey = `${params.level}:${params.stateCode || ""}:${params.districtCode || ""}`;
  const cached = getCached<CourtReferenceOption[]>(cacheKey);
  if (cached) return cached;

  let path = "/api/partner/causelist/court-structure/states";
  const query: Record<string, string | undefined> = {};

  if (params.level === "districts") {
    path = "/api/partner/causelist/court-structure/districts";
    query.stateCode = params.stateCode;
  } else if (params.level === "courts") {
    path = "/api/partner/causelist/court-structure/courts";
    query.stateCode = params.stateCode;
    query.districtCode = params.districtCode;
  } else if (params.level === "case_types") {
    path = "/api/partner/enums";
  }

  const res = await eciRequest<unknown>(path, { method: "GET", query });

  let options: CourtReferenceOption[] = [];
  if (params.level === "case_types" && res.data && typeof res.data === "object") {
    const d = res.data as Record<string, unknown>;
    options = mapOptionList(d.caseTypes || d.case_types || d.types || res.data);
  } else {
    options = mapOptionList(res.data);
  }

  setCached(cacheKey, options);
  return options;
}
