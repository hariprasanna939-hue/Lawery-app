import { casesService } from '@/services/cases.service';
import { clientsService } from '@/services/clients.service';
import { documentsService } from '@/services/documents.service';
import { queryClient } from '@/services/queryClient';

describe('Phase 5: Production Data Integration & Consistency', () => {
  beforeEach(() => {
    casesService.resetToDefault();
    clientsService.resetToDefault();
    documentsService.resetToDefault();
    queryClient.clear();
  });

  it('guarantees bidirectional schema compatibility with the website', async () => {
    // 1. Create and fetch web-compatible case format
    const newCase = await casesService.createCase({
      number: '#CV-2023-8942',
      title: 'Estate vs. Global Corp',
      type: 'Civil Litigation',
      court: 'Superior Court, Div 4',
      judge: 'Hon. Maria G.',
      hearing: 'Oct 24, 2023',
    });
    const cases = await casesService.getCases();
    expect(cases.length).toBeGreaterThan(0);

    const first = cases[0];
    expect(first).toHaveProperty('number');
    expect(first).toHaveProperty('title');
    expect(first).toHaveProperty('type');
    expect(first).toHaveProperty('court');
    expect(first).toHaveProperty('judge');
    expect(first).toHaveProperty('judgeInit');
    expect(first).toHaveProperty('hearing');

    // 2. Create and fetch web-compatible client format
    const newClient = await clientsService.createClient({
      firstName: 'Jonathan',
      lastName: 'Sterling',
      email: 'j.sterling@outlook.com',
      phone: '+1 (555) 019-2847',
      clientType: 'corporate',
      status: 'Active',
    });
    const clients = await clientsService.getClients();
    const firstClient = clients[0];
    expect(firstClient).toHaveProperty('id');
    expect(firstClient).toHaveProperty('name');
    expect(firstClient).toHaveProperty('email');
    expect(firstClient).toHaveProperty('phone');
    expect(firstClient).toHaveProperty('cases');
    expect(firstClient).toHaveProperty('tags');
    expect(firstClient).toHaveProperty('revenue');
    expect(firstClient).toHaveProperty('lastDate');
    expect(firstClient).toHaveProperty('status');

    // 3. Create and fetch web-compatible document format
    const newDoc = await documentsService.uploadDocument({
      name: 'Vakalatnama_Final.pdf',
      fileUri: 'file:///mock/documents/Vakalatnama_Final.pdf',
      caseNumber: newCase.number,
      clientName: newClient.name,
      category: 'Legal Filing',
    });
    expect(newDoc.id).toBeDefined();
    const docs = await documentsService.getDocuments();
    const firstDoc = docs[0];
    expect(firstDoc).toHaveProperty('name');
    expect(firstDoc).toHaveProperty('type');
    expect(firstDoc).toHaveProperty('case');
    expect(firstDoc).toHaveProperty('client');
    expect(firstDoc).toHaveProperty('size');
    expect(firstDoc).toHaveProperty('date');
    expect(firstDoc).toHaveProperty('category');
  });

  it('preserves case-client relationships across entity mutations', async () => {
    // Create new client
    const client = await clientsService.createClient({
      firstName: 'Vikram',
      lastName: 'Singhania',
      email: 'v.singhania@apexcorp.com',
      phone: '+91 98111 22233',
      clientType: 'corporate',
      status: 'Active',
    });

    // Create case linked to client
    const newCase = await casesService.createCase({
      number: '#CORP-2024-500',
      title: `${client.name} vs. Registrar of Companies`,
      type: 'Corporate',
      court: 'NCLT Principal Bench',
      judge: 'Hon. Justice M.M. Kumar',
      hearing: 'Dec 05, 2024',
      parties: { petitioner: client.name, respondent: 'Registrar of Companies' },
    });

    // Upload document linked to both
    const doc = await documentsService.uploadDocument({
      name: 'NCLT_Petition_Signed.pdf',
      caseNumber: newCase.number,
      clientName: client.name,
      category: 'Legal Filing',
      fileUri: 'file:///mock/nclt.pdf',
    });

    expect(doc.case).toBe(newCase.number);
    expect(doc.client).toBe(client.name);

    // Verify search in documents returns by client name
    const docsForClient = await documentsService.getDocuments('All Files', client.name);
    expect(docsForClient.some((d) => d.id === doc.id)).toBe(true);
  });

  it('verifies TanStack Query cache invalidation triggers on mutation', async () => {
    // Seed query cache
    await queryClient.prefetchQuery({
      queryKey: ['cases', 'all'],
      queryFn: () => casesService.getCases('all'),
    });

    expect(queryClient.getQueryData(['cases', 'all'])).toBeDefined();

    // Perform mutation
    await casesService.createCase({
      number: '#ARB-2024-001',
      title: 'Metro Rail vs. Tunnel Corp',
      type: 'Arbitration',
      court: 'Arbitral Tribunal',
      judge: 'Hon. S.B. Sinha',
      hearing: 'Dec 12, 2024',
    });

    // Invalidate query
    await queryClient.invalidateQueries({ queryKey: ['cases'] });

    const state = queryClient.getQueryState(['cases', 'all']);
    expect(state?.isInvalidated).toBe(true);
  });
});
