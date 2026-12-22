import {
  mapEciCasePayload,
  mapEciSearchItem,
  normalizeCnr,
} from '../functions/src/integrations/ecourts/ecourtsMapper';
import { searchCasesV2 } from '../functions/src/integrations/ecourts/ecourtsEndpoints';
import { bulkImportService } from '../src/services/bulkImport.service';

describe('eCourtsIndia Partner API Integration', () => {
  test('normalizeCnr strips non-alphanumeric characters and uppercases', () => {
    expect(normalizeCnr('dlnd-0200-4788-2015')).toBe('DLND020047882015');
  });

  test('mapEciCasePayload normalizes documented fields and preserves missing fields safely', () => {
    const mapped = mapEciCasePayload(
      {
        cnr: 'DLND020047882015',
        caseNumber: 'WP(C)/138/2024',
        caseType: 'WP_C',
        courtName: 'High Court of Delhi',
        petitioners: ['Arjun Sharma'],
        respondents: ['Union of India'],
        nextHearingDate: '2026-12-30T00:00:00.000Z',
        hearingHistory: [
          { date: '2026-11-15', stage: 'Notice', business: 'Notice issued' },
        ],
        orders: [{ date: '2026-11-15', title: 'Interim Order', pdfUrl: 'https://example.com/o.pdf' }],
      },
      'req_12345'
    );

    expect(mapped.cnrNumber).toBe('DLND020047882015');
    expect(mapped.caseNumber).toBe('WP(C)/138/2024');
    expect(mapped.nextHearingDate).toBe('2026-12-30');
    expect(mapped.hearingHistory).toHaveLength(1);
    expect(mapped.orders).toHaveLength(1);
    expect(mapped.source).toBe('ecourtsindia');
    expect(mapped.sourceRequestId).toBe('req_12345');
    expect(mapped.judge).toBe('');
  });

  test('mapEciSearchItem maps v2 search summary', () => {
    const item = mapEciSearchItem({
      cnr: 'DLHC010001232024',
      caseNumber: '138/2024',
      courtName: 'Delhi High Court',
      caseType: 'WP_C',
      petitioner: 'A. Verma',
      respondent: 'State',
      caseStatus: 'Pending',
      filingYear: '2024',
    });

    expect(item.cnrNumber).toBe('DLHC010001232024');
    expect(item.petitioner).toBe('A. Verma');
    expect(item.filingYear).toBe('2024');
  });

  test('bulkImportService detects duplicates and missing required fields', () => {
    const csv = [
      'number,title,type,court,judge,hearing',
      'WP/2026/1,Valid Matter,Writ,High Court,Justice A,2026-12-30',
      'WP/2026/1,Duplicate Matter,Writ,High Court,Justice A,2026-12-30',
      ',Missing Number,Writ,High Court,Justice A,2026-12-30',
    ].join('\n');

    const rows = bulkImportService.parseImportContent(csv, []);
    expect(rows).toHaveLength(3);
    expect(rows[0].errors).toHaveLength(0);
    expect(rows[0].isDuplicate).toBe(false);
    expect(rows[1].isDuplicate).toBe(true);
    expect(rows[2].errors.length).toBeGreaterThan(0);
  });

  test('searchCasesV2 sends documented plural query parameters to /api/partner/v2/search', async () => {
    const prevKey = process.env.ECI_API_KEY;
    const prevFetch = globalThis.fetch;
    process.env.ECI_API_KEY = 'test_key_never_logged';

    let capturedUrl = '';
    globalThis.fetch = jest.fn(async (input: RequestInfo | URL) => {
      capturedUrl = String(input);
      return {
        ok: true,
        status: 200,
        text: async () =>
          JSON.stringify({
            data: [
              {
                cnr: 'DLHC010001232024',
                caseNumber: '138/2024',
                courtName: 'Delhi High Court',
                caseType: 'WP_C',
                petitioner: 'A. Verma',
                respondent: 'State',
                caseStatus: 'Pending',
                filingYear: '2024',
              },
            ],
            meta: { request_id: 'req_v2_test', total: 1 },
          }),
      } as Response;
    }) as typeof fetch;

    try {
      const res = await searchCasesV2({
        stateCode: 'DL',
        districtCode: '1',
        courtCode: 'DLHC01',
        caseType: 'WP_C',
        caseNumber: '138',
        filingYear: '2024',
      });

      const parsed = new URL(capturedUrl);
      expect(parsed.pathname).toBe('/api/partner/v2/search');
      expect(parsed.searchParams.get('caseNumbers')).toBe('138/2024');
      expect(parsed.searchParams.get('filingYears')).toBe('2024');
      expect(parsed.searchParams.get('stateCodes')).toBe('DL');
      expect(parsed.searchParams.get('districtCodes')).toBe('1');
      expect(parsed.searchParams.get('courtCodes')).toBe('DLHC01');
      expect(parsed.searchParams.get('caseTypes')).toBe('WP_C');
      expect(res.results).toHaveLength(1);
      expect(res.requestId).toBe('req_v2_test');
    } finally {
      globalThis.fetch = prevFetch;
      if (prevKey === undefined) delete process.env.ECI_API_KEY;
      else process.env.ECI_API_KEY = prevKey;
    }
  });
});
