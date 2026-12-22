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
  source: 'ecourtsindia';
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

export interface BulkImportJobRow {
  rowId: string;
  rowNumber: number;
  inputRef: string;
  cnrNumber: string;
  state: string;
  district: string;
  court: string;
  caseType: string;
  caseNumber: string;
  filingYear: string;
  validationStatus: 'valid' | 'invalid' | 'duplicate' | 'already_exists';
  reason: string;
  importStatus: 'ready' | 'skipped' | 'imported' | 'failed' | 'already_exists';
  caseId: string | null;
  parties: string;
}

export interface BulkImportJob {
  jobId: string;
  ownerId: string;
  fileName: string;
  importMethod: 'cnr' | 'case_number';
  status:
    | 'uploaded'
    | 'validating'
    | 'processing'
    | 'awaiting_confirmation'
    | 'completed'
    | 'partially_completed'
    | 'failed'
    | 'cancelled';
  totalRows: number;
  validRows: number;
  invalidRows: number;
  duplicateRows: number;
  existingRows: number;
  successfulRows: number;
  failedRows: number;
  processedRows: number;
  estimatedLookups?: number;
  rows: BulkImportJobRow[];
}
