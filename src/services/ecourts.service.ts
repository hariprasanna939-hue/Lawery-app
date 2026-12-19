import { ECourtsLookupResult } from '@/types';

export interface ECourtsProvider {
  readonly providerName: string;
  readonly isConfigured: boolean;
  lookupByCnr(cnr: string): Promise<ECourtsLookupResult>;
  lookupByCaseNumber(params: {
    court: string;
    caseType: string;
    caseNumber: string;
    year: string;
  }): Promise<ECourtsLookupResult>;
  lookupByParty(params: {
    court: string;
    partyName: string;
    year?: string;
  }): Promise<ECourtsLookupResult>;
}

const CNR_PATTERN = /^[A-Z0-9]{16}$/;

class PendingECourtsProvider implements ECourtsProvider {
  readonly providerName = 'eCourts Authorized API (Pending Integration)';
  readonly isConfigured = Boolean(process.env.EXPO_PUBLIC_ECOURTS_API_URL);

  async lookupByCnr(rawCnr: string): Promise<ECourtsLookupResult> {
    const cnr = rawCnr.replace(/[^A-Za-z0-9]/g, '').toUpperCase();
    const now = new Date().toISOString();

    if (!CNR_PATTERN.test(cnr)) {
      return {
        status: 'error',
        source: this.providerName,
        lastSyncedAt: now,
        message:
          'Invalid CNR format. A valid Indian eCourts CNR has 16 alphanumeric characters (e.g., MHAU010012342026).',
      };
    }

    return {
      status: 'pending_integration',
      source: this.providerName,
      lastSyncedAt: now,
      message:
        'Authorized eCourts API endpoint is not configured yet. No court data was scraped or fabricated. You can save this CNR manually on the case.',
    };
  }

  async lookupByCaseNumber(params: {
    court: string;
    caseType: string;
    caseNumber: string;
    year: string;
  }): Promise<ECourtsLookupResult> {
    const now = new Date().toISOString();
    if (!params.court.trim() || !params.caseNumber.trim()) {
      return {
        status: 'error',
        source: this.providerName,
        lastSyncedAt: now,
        message: 'Court name and case number are required for lookup.',
      };
    }

    return {
      status: 'pending_integration',
      source: this.providerName,
      lastSyncedAt: now,
      message:
        'Authorized eCourts Case Number API is pending backend configuration. Enter case details manually below.',
    };
  }

  async lookupByParty(params: {
    court: string;
    partyName: string;
    year?: string;
  }): Promise<ECourtsLookupResult> {
    const now = new Date().toISOString();
    if (!params.partyName.trim()) {
      return {
        status: 'error',
        source: this.providerName,
        lastSyncedAt: now,
        message: 'Party name is required for search.',
      };
    }

    return {
      status: 'pending_integration',
      source: this.providerName,
      lastSyncedAt: now,
      message:
        'Authorized eCourts Party Search API is pending backend configuration.',
    };
  }
}

export const ecourtsService: ECourtsProvider = new PendingECourtsProvider();

export function isValidCnr(cnr: string): boolean {
  return CNR_PATTERN.test(cnr.replace(/[^A-Za-z0-9]/g, '').toUpperCase());
}
