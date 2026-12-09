import { casesService } from '@/services/cases.service';
import { clientsService } from '@/services/clients.service';
import { calendarService } from '@/services/calendar.service';
import { documentsService } from '@/services/documents.service';
import { causeListService } from '@/services/causelist.service';
import { authService } from '@/services/auth.service';
import { setMockCurrentUser, resetMockFirestore } from './setup';

describe('AdvocateCaseHub — Permanent Firebase Persistence & Isolation Lifecycle', () => {
  const accountA = {
    uid: 'advocate_uid_A',
    email: 'counsel.a@lawfirm.com',
    displayName: 'Advocate Counsel A',
  };

  const accountB = {
    uid: 'advocate_uid_B',
    email: 'counsel.b@chambers.com',
    displayName: 'Advocate Counsel B',
  };

  beforeAll(() => {
    resetMockFirestore();
  });

  describe('Full Multi-Tenant Lifecycle Test Across Account A and Account B', () => {
    let createdCaseId: string;
    let createdClientId: string;
    let createdEventId: string;
    let createdDocId: string;

    it('Step 1: Account A registers and logs in', async () => {
      setMockCurrentUser(accountA);
      casesService.clearCache();
      clientsService.clearCache();
      calendarService.clearCache();
      documentsService.clearCache();
      causeListService.clearCache();

      // Fresh Account A starts with 0 business records
      const initialCases = await casesService.getCases();
      const initialClients = await clientsService.getClients();
      expect(initialCases.length).toBe(0);
      expect(initialClients.length).toBe(0);
    });

    it('Step 2: Account A creates case, client, event, and document records in Firestore', async () => {
      setMockCurrentUser(accountA);

      const futureHearingDate = new Date();
      futureHearingDate.setDate(futureHearingDate.getDate() + 7);
      const futureHearingIso = futureHearingDate.toISOString().split('T')[0];

      // Create Case
      const caseItem = await casesService.createCase({
        number: '#DEL-2026-001',
        title: 'Alpha Corp vs. Union of India',
        type: 'Commercial Arbitration',
        court: 'Delhi High Court',
        judge: 'Hon. Justice Roy',
        hearing: futureHearingIso,
        urgent: true,
        priority: 'Urgent',
      });
      createdCaseId = caseItem.id;
      expect(caseItem.id).toBeDefined();
      expect(caseItem.userId).toBe(accountA.uid);

      // Create Client
      const clientItem = await clientsService.createClient({
        firstName: 'Vikram',
        lastName: 'Singhania',
        email: 'vikram.singhania@alphacorp.in',
        phone: '+91 98111 22334',
        clientType: 'corporate',
        status: 'Active',
      });
      createdClientId = clientItem.id;
      expect(clientItem.id).toBeDefined();
      expect(clientItem.userId).toBe(accountA.uid);

      // Create Calendar Event
      const eventItem = await calendarService.createEvent({
        title: 'Arbitration Preliminary Hearing',
        time: '10:30 AM',
        date: futureHearingIso,
        type: 'hearing',
        relatedCaseId: caseItem.number,
      });
      createdEventId = eventItem.id;
      expect(createdEventId).toBeDefined();
      expect(eventItem.id).toBeDefined();
      expect(eventItem.userId).toBe(accountA.uid);

      // Upload Document
      const docItem = await documentsService.uploadDocument({
        name: 'Statement_of_Claim.pdf',
        caseNumber: caseItem.number,
        clientName: clientItem.name,
        category: 'Pleadings',
        fileUri: 'file:///mock/documents/Statement_of_Claim.pdf',
        fileSize: 1024 * 1024 * 2, // 2 MB
      });
      createdDocId = docItem.id;
      expect(createdDocId).toBeDefined();
      expect(docItem.id).toBeDefined();
      expect(docItem.userId).toBe(accountA.uid);

      // Verify dashboard metrics reflect Account A's newly added records
      const metrics = await casesService.getDashboardMetrics();
      expect(metrics.activeCasesCount).toBe(1);
      expect(metrics.totalClientsCount).toBe(1);
      expect(metrics.upcomingHearingsCount).toBe(1);
    });

    it('Step 3: Account A updates their records in Firestore', async () => {
      setMockCurrentUser(accountA);

      // Update case stage & status
      const updatedCase = await casesService.updateCase(createdCaseId, {
        stage: 'Arguments Concluded',
        status: 'active',
      });
      expect(updatedCase.stage).toBe('Arguments Concluded');

      // Update client status
      const updatedClient = await clientsService.updateClient(createdClientId, {
        status: 'Active',
        phone: '+91 98111 99999',
      });
      expect(updatedClient.phone).toBe('+91 98111 99999');
    });

    it('Step 4: Account A signs out; app memory caches are cleared', async () => {
      await authService.logout();
      casesService.clearCache();
      clientsService.clearCache();
      calendarService.clearCache();
      documentsService.clearCache();
      causeListService.clearCache();
    });

    it('Step 5: Account B registers as a fresh user and starts with clean empty portfolio', async () => {
      setMockCurrentUser(accountB);
      casesService.clearCache();
      clientsService.clearCache();
      calendarService.clearCache();
      documentsService.clearCache();
      causeListService.clearCache();

      // Account B must NOT see any of Account A's data
      const bCases = await casesService.getCases();
      const bClients = await clientsService.getClients();
      const bEvents = await calendarService.getEvents();
      const bDocs = await documentsService.getDocuments();
      const bMetrics = await casesService.getDashboardMetrics();

      expect(bCases.length).toBe(0);
      expect(bClients.length).toBe(0);
      expect(bEvents.length).toBe(0);
      expect(bDocs.length).toBe(0);
      expect(bMetrics.activeCasesCount).toBe(0);
      expect(bMetrics.totalClientsCount).toBe(0);
      expect(bMetrics.upcomingHearingsCount).toBe(0);
    });

    it('Step 6: Account B creates their own isolated matter', async () => {
      setMockCurrentUser(accountB);

      const bCase = await casesService.createCase({
        number: '#BOM-2026-999',
        title: 'Maritime Salvage Dispute',
        type: 'Admiralty Law',
        court: 'Bombay High Court',
        judge: 'Hon. Justice Gokhale',
        hearing: '2026-12-01',
      });
      expect(bCase.userId).toBe(accountB.uid);

      const bCases = await casesService.getCases();
      expect(bCases.length).toBe(1);
      expect(bCases[0].number).toBe('#BOM-2026-999');
    });

    it('Step 7: Account B logs out and Account A logs back in; all Account A records and edits are restored', async () => {
      await authService.logout();
      casesService.clearCache();
      clientsService.clearCache();
      calendarService.clearCache();
      documentsService.clearCache();

      // Account A logs back in
      setMockCurrentUser(accountA);

      const restoredCases = await casesService.getCases();
      const restoredClients = await clientsService.getClients();
      const restoredEvents = await calendarService.getEvents();
      const restoredDocs = await documentsService.getDocuments();
      const restoredMetrics = await casesService.getDashboardMetrics();

      // Verify Account A's records are intact
      expect(restoredCases.length).toBe(1);
      expect(restoredCases[0].number).toBe('#DEL-2026-001');
      expect(restoredCases[0].stage).toBe('Arguments Concluded'); // Persisted edit

      expect(restoredClients.length).toBe(1);
      expect(restoredClients[0].phone).toBe('+91 98111 99999'); // Persisted edit

      expect(restoredEvents.length).toBe(1);
      expect(restoredEvents[0].title).toBe('Arbitration Preliminary Hearing');

      expect(restoredDocs.length).toBe(1);
      expect(restoredDocs[0].name).toBe('Statement_of_Claim.pdf');

      expect(restoredMetrics.activeCasesCount).toBe(1);
      expect(restoredMetrics.totalClientsCount).toBe(1);

      // Account A must NOT see Account B's case (#BOM-2026-999)
      expect(restoredCases.some((c) => c.number === '#BOM-2026-999')).toBe(false);
    });

    it('Step 8: Account A deletes their case and verifies it remains deleted after relogin', async () => {
      setMockCurrentUser(accountA);

      await casesService.deleteCase(createdCaseId);

      const afterDelete = await casesService.getCases();
      expect(afterDelete.length).toBe(0);

      // Simulate sign out and restart
      await authService.logout();
      casesService.clearCache();

      // Relogin as Account A
      setMockCurrentUser(accountA);
      const afterRelogin = await casesService.getCases();
      expect(afterRelogin.length).toBe(0);
    });
  });
});
