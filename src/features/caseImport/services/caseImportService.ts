import { Platform } from 'react-native';
import { auth } from '@/services/firebase';
import {
  BulkImportJob,
  CourtReferenceOption,
  EciSearchSummary,
  NormalizedECourtsCase,
} from '../types/caseImport.types';

function getFunctionsBaseUrl(): string {
  if (process.env.EXPO_PUBLIC_FUNCTIONS_BASE_URL) {
    return process.env.EXPO_PUBLIC_FUNCTIONS_BASE_URL.replace(/\/$/, '');
  }
  if (
    Platform.OS === 'web' &&
    typeof window !== 'undefined' &&
    window.location.hostname === 'localhost'
  ) {
    return 'http://127.0.0.1:5001/advocatecase-614f9/us-central1';
  }
  return 'https://us-central1-advocatecase-614f9.cloudfunctions.net';
}

async function callBackend<T>(
  functionName: string,
  options: { method?: 'GET' | 'POST'; body?: unknown; query?: Record<string, string | undefined> } = {}
): Promise<T> {
  const user = auth.currentUser;
  if (!user) {
    throw new Error('Please sign in to access court-data import services.');
  }

  const idToken = await user.getIdToken();
  const base = getFunctionsBaseUrl();
  const url = new URL(`${base}/${functionName}`);
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v) url.searchParams.set(k, v);
    }
  }

  const res = await fetch(url.toString(), {
    method: options.method || 'GET',
    headers: {
      Authorization: `Bearer ${idToken}`,
      Accept: 'application/json',
      'Content-Type': 'application/json',
    },
    body: options.body ? JSON.stringify(options.body) : undefined,
  });

  const rawText = await res.text().catch(() => '');
  let data: Record<string, unknown> = {};
  if (rawText) {
    try {
      data = JSON.parse(rawText) as Record<string, unknown>;
    } catch {
      data = {};
    }
  }

  if (!res.ok) {
    const serverMsg = typeof data.error === 'string' ? data.error : '';
    if (res.status === 404 && !serverMsg) {
      throw new Error(
        `Backend function "${functionName}" is not deployed yet (HTTP 404). Deploy Firebase Cloud Functions or point EXPO_PUBLIC_FUNCTIONS_BASE_URL to your Firebase Functions Emulator.`
      );
    }
    if (res.status === 400) {
      throw new Error(serverMsg || 'Invalid search parameters (HTTP 400).');
    }
    if (res.status === 401) {
      throw new Error(serverMsg || 'Authentication required or session expired (HTTP 401).');
    }
    if (res.status === 403) {
      throw new Error(serverMsg || 'Provider permission or subscription issue (HTTP 403).');
    }
    if (res.status === 408 || res.status === 504) {
      throw new Error(serverMsg || 'Court-data request timed out. Please try again.');
    }
    if (res.status === 429) {
      throw new Error(serverMsg || 'Rate limit exceeded. Please wait a moment and retry.');
    }
    throw new Error(
      serverMsg || `Court-data service error (HTTP ${res.status}).`
    );
  }
  return data as T;
}

export const caseImportService = {
  async getCourtReferenceData(params: {
    level: 'states' | 'districts' | 'courts' | 'case_types';
    stateCode?: string;
    districtCode?: string;
  }): Promise<CourtReferenceOption[]> {
    const res = await callBackend<{ options: CourtReferenceOption[] }>(
      'eciGetCourtReferenceData',
      {
        method: 'GET',
        query: {
          level: params.level,
          stateCode: params.stateCode,
          districtCode: params.districtCode,
        },
      }
    );
    return res.options || [];
  },

  async getCaseByCnr(cnr: string): Promise<{
    caseData: NormalizedECourtsCase;
    existingCase: { id: string; caseNumber: string; title: string } | null;
  }> {
    return callBackend('eciGetCaseByCnr', {
      method: 'GET',
      query: { cnr: cnr.trim() },
    });
  },

  async searchCases(params: {
    stateCode?: string;
    districtCode?: string;
    courtCode?: string;
    caseType?: string;
    caseNumber?: string;
    filingYear?: string;
    query?: string;
  }): Promise<{ results: EciSearchSummary[]; total: number; requestId: string | null }> {
    return callBackend('eciSearchCases', {
      method: 'POST',
      body: params,
    });
  },

  async importCase(params: {
    caseData: NormalizedECourtsCase;
    overrides?: {
      title?: string;
      caseNumber?: string;
      caseType?: string;
      courtName?: string;
      judge?: string;
      nextHearingDate?: string | null;
      petitioner?: string;
      respondent?: string;
    };
  }): Promise<{ caseId: string; duplicate: boolean; existingCaseId?: string }> {
    return callBackend('eciImportCase', {
      method: 'POST',
      body: params,
    });
  },

  async refreshCase(cnr: string): Promise<{ queued: boolean; status: string }> {
    return callBackend('eciRefreshCase', {
      method: 'POST',
      body: { cnr },
    });
  },

  async createBulkImportJob(params: {
    fileName: string;
    importMethod: 'cnr' | 'case_number';
    rows: Array<{
      rowNumber: number;
      cnr?: string;
      state?: string;
      district?: string;
      court?: string;
      caseType?: string;
      caseNumber?: string;
      filingYear?: string;
    }>;
  }): Promise<BulkImportJob> {
    return callBackend('eciCreateBulkImportJob', {
      method: 'POST',
      body: params,
    });
  },

  async getBulkImportJob(jobId: string): Promise<BulkImportJob> {
    return callBackend('eciGetBulkImportJob', {
      method: 'GET',
      query: { jobId },
    });
  },

  async processBulkImportJob(
    jobId: string,
    selectedRowIds?: string[]
  ): Promise<{ jobId: string; status: string; successfulRows: number; failedRows: number }> {
    return callBackend('eciProcessBulkImportJob', {
      method: 'POST',
      body: { jobId, selectedRowIds },
    });
  },

  async retryBulkImportFailures(jobId: string): Promise<{ jobId: string; status: string }> {
    return callBackend('eciRetryBulkImportFailures', {
      method: 'POST',
      body: { jobId },
    });
  },

  async cancelBulkImportJob(jobId: string): Promise<{ jobId: string; status: string }> {
    return callBackend('eciCancelBulkImportJob', {
      method: 'POST',
      body: { jobId },
    });
  },
};
