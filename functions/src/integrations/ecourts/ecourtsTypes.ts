export interface EciApiMeta {
  request_id?: string;
  total?: number;
  page?: number;
  pageSize?: number;
  [key: string]: unknown;
}

export interface EciApiEnvelope<T> {
  data: T;
  meta?: EciApiMeta;
}

export interface NormalizedHearingEntry {
  date: string;
  purpose: string;
  stage: string;
  business: string;
  judge: string;
}

export interface NormalizedOrderEntry {
  date: string;
  title: string;
  orderType: string;
  pdfUrl: string | null;
}

export interface NormalizedECourtsCase {
  cnrNumber: string;
  caseNumber: string;
  caseType: string;
  state: string;
  district: string;
  courtName: string;
  courtCode: string;
  petitioners: string[];
  respondents: string[];
  advocates: string[];
  judge: string;
  filingDate: string | null;
  registrationDate: string | null;
  nextHearingDate: string | null;
  caseStatus: string;
  stage: string;
  purpose: string;
  hearingHistory: NormalizedHearingEntry[];
  orders: NormalizedOrderEntry[];
  source: "ecourtsindia";
  sourceLastFetchedAt: string;
  sourceRequestId: string | null;
}

export interface EciSearchSummary {
  cnrNumber: string;
  caseNumber: string;
  courtName: string;
  caseType: string;
  petitioner: string;
  respondent: string;
  caseStatus: string;
  filingYear: string;
}

export interface CourtReferenceOption {
  code: string;
  name: string;
}
