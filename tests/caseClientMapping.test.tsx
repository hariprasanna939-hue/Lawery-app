import React from 'react';
import { render, fireEvent, waitFor } from '@testing-library/react-native';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { casesService } from '@/services/cases.service';
import { clientsService } from '@/services/clients.service';
import { ClientSelector } from '@/components/ui/ClientSelector';
import { setMockCurrentUser, resetMockFirestore } from './setup';

const createTestQueryClient = () =>
  new QueryClient({
    defaultOptions: {
      queries: { retry: false, gcTime: 0 },
      mutations: { retry: false },
    },
  });

describe('Cases and Clients Mapping System', () => {
  beforeEach(() => {
    resetMockFirestore();
    casesService.resetToDefault();
    clientsService.resetToDefault();
    setMockCurrentUser({
      uid: 'advocate_1_uid',
      email: 'advocate1@chambers.in',
      displayName: 'Advocate One',
    });
  });

  describe('Service Layer: Case-Client Relationship & Isolation', () => {
    it('creates a case linked to an existing client and retrieves it via getCasesByClientId', async () => {
      const client = await clientsService.createClient({
        firstName: 'Arun',
        lastName: 'Kumar',
        email: 'arun@example.com',
        phone: '+91 98435 05202',
        clientType: 'individual',
        status: 'Active',
      });

      const createdCase = await casesService.createCase({
        number: 'WP/2026/102',
        title: 'Property Dispute',
        type: 'Civil Litigation',
        court: 'High Court',
        judge: 'Hon. Justice Rao',
        hearing: '2026-12-15',
        clientId: client.id,
        clientName: client.name,
        clientPhone: client.phone,
      });

      expect(createdCase.clientId).toBe(client.id);
      expect(createdCase.clientName).toBe('Arun Kumar');
      expect(createdCase.clientPhone).toBe('+91 98435 05202');

      const linkedCases = await casesService.getCasesByClientId(client.id);
      expect(linkedCases).toHaveLength(1);
      expect(linkedCases[0].number).toBe('WP/2026/102');
    });

    it('supports creating an unassigned case without a clientId', async () => {
      const unassigned = await casesService.createCase({
        number: 'CC/2026/009',
        title: 'Unassigned Matter',
        type: 'Civil Litigation',
        court: 'District Court',
        judge: 'Hon. Judge Mehta',
        hearing: '2026-12-20',
      });

      expect(unassigned.clientId).toBe('');
      expect(unassigned.clientName).toBe('');
    });

    it('changes and removes a case client association without deleting clients or other cases', async () => {
      const clientA = await clientsService.createClient({
        firstName: 'Arun',
        lastName: 'Kumar',
        email: 'arun@example.com',
        phone: '+91 98435 05202',
        clientType: 'individual',
        status: 'Active',
      });

      const clientB = await clientsService.createClient({
        firstName: 'Priya',
        lastName: 'Sharma',
        email: 'priya@example.com',
        phone: '+91 98765 43210',
        clientType: 'corporate',
        status: 'Active',
      });

      const case1 = await casesService.createCase({
        number: 'WP/2026/102',
        title: 'Property Dispute',
        type: 'Civil Litigation',
        court: 'High Court',
        judge: 'Hon. Justice Rao',
        hearing: '2026-12-15',
        clientId: clientA.id,
      });

      const case2 = await casesService.createCase({
        number: 'CC/2026/045',
        title: 'Contract Suit',
        type: 'Commercial',
        court: 'District Court',
        judge: 'Hon. Judge Sen',
        hearing: '2026-12-20',
        clientId: clientA.id,
      });

      // Reassign case1 from clientA to clientB
      const reassigned = await casesService.updateCaseClient(case1.id, clientB.id);
      expect(reassigned.clientId).toBe(clientB.id);
      expect(reassigned.clientName).toBe('Priya Sharma');

      // clientA still exists and still has case2
      const fetchedClientA = await clientsService.getClientById(clientA.id);
      expect(fetchedClientA).toBeDefined();
      const clientACases = await casesService.getCasesByClientId(clientA.id);
      expect(clientACases).toHaveLength(1);
      expect(clientACases[0].id).toBe(case2.id);

      const clientBCases = await casesService.getCasesByClientId(clientB.id);
      expect(clientBCases).toHaveLength(1);
      expect(clientBCases[0].id).toBe(case1.id);

      // Remove client association from case1
      const cleared = await casesService.updateCaseClient(case1.id, null);
      expect(cleared.clientId).toBe('');
      expect((await casesService.getCasesByClientId(clientB.id))).toHaveLength(0);
    });

    it('enforces multi-advocate isolation across clients and case-client mappings', async () => {
      // Advocate 1 creates a client
      const adv1Client = await clientsService.createClient({
        firstName: 'Secret',
        lastName: 'Client',
        email: 'secret@example.com',
        phone: '+91 90000 00001',
        clientType: 'individual',
        status: 'Active',
      });

      // Switch to Advocate 2
      casesService.clearCache();
      clientsService.clearCache();
      setMockCurrentUser({
        uid: 'advocate_2_uid',
        email: 'advocate2@chambers.in',
        displayName: 'Advocate Two',
      });

      const adv2Clients = await clientsService.getClients();
      expect(adv2Clients).toHaveLength(0);

      // Advocate 2 must be blocked from linking Advocate 1's client
      await expect(
        casesService.createCase({
          number: 'WP/2026/999',
          title: 'Cross-Tenant Attempt',
          type: 'Civil',
          court: 'High Court',
          judge: 'Hon. Judge',
          hearing: '2026-12-22',
          clientId: adv1Client.id,
        })
      ).rejects.toThrow('Selected client does not exist or does not belong to your account.');
    });

    it('detects duplicate clients by normalized phone or email', async () => {
      await clientsService.createClient({
        firstName: 'Rajesh',
        lastName: 'Kumar',
        email: 'Rajesh@Example.com',
        phone: '+91 98435-05202',
        clientType: 'individual',
        status: 'Active',
      });

      const byEmail = await clientsService.findDuplicateClient('rajesh@example.com', '');
      expect(byEmail?.name).toBe('Rajesh Kumar');

      const byPhone = await clientsService.findDuplicateClient('', '9843505202');
      expect(byPhone?.name).toBe('Rajesh Kumar');

      // Direct createClient call also rejects duplicates
      await expect(
        clientsService.createClient({
          firstName: 'Rajesh',
          lastName: 'Duplicate',
          email: 'rajesh@example.com',
          phone: '+91 98435 05202',
          clientType: 'individual',
          status: 'Active',
        })
      ).rejects.toThrow('already exists');
    });

    it('retains newly created client if subsequent case creation fails, allowing clean retry', async () => {
      // Pre-existing case number triggers validation/duplicate-number failure on first attempt
      await casesService.createCase({
        number: 'WP/2026/500',
        title: 'Existing Proceeding',
        type: 'Civil',
        court: 'High Court',
        judge: 'Hon. Judge A',
        hearing: '2026-12-10',
      });

      const createdClient = await clientsService.createClient({
        firstName: 'Meera',
        lastName: 'Nair',
        email: 'meera@example.com',
        phone: '+91 99887 76655',
        clientType: 'individual',
        status: 'Active',
      });

      // Attempt 1 fails due to duplicate case number
      await expect(
        casesService.createCase({
          number: 'WP/2026/500',
          title: 'New Proceeding',
          type: 'Civil',
          court: 'High Court',
          judge: 'Hon. Judge B',
          hearing: '2026-12-18',
          clientId: createdClient.id,
        })
      ).rejects.toThrow('already exists');

      // Client is still retained in Firestore clients collection
      const retained = await clientsService.getClientById(createdClient.id);
      expect(retained).toBeDefined();
      expect(retained?.name).toBe('Meera Nair');

      // Retry with valid unique case number links to the exact same clientId without creating a 2nd client
      const retriedCase = await casesService.createCase({
        number: 'WP/2026/501',
        title: 'New Proceeding',
        type: 'Civil',
        court: 'High Court',
        judge: 'Hon. Judge B',
        hearing: '2026-12-18',
        clientId: createdClient.id,
      });

      expect(retriedCase.clientId).toBe(createdClient.id);
      const allClients = await clientsService.getClients();
      expect(allClients.filter((c) => c.email === 'meera@example.com')).toHaveLength(1);
    });
  });

  describe('UI Component: ClientSelector Search & Inline Creation', () => {
    it('searches clients by name/phone/email and displays compact selected preview', async () => {
      const client1 = await clientsService.createClient({
        firstName: 'Arun',
        lastName: 'Kumar',
        email: 'arun@example.com',
        phone: '+91 98435 05202',
        clientType: 'individual',
        status: 'Active',
      });
      await clientsService.createClient({
        firstName: 'Priya',
        lastName: 'Sharma',
        email: 'priya@example.com',
        phone: '+91 98765 43210',
        clientType: 'corporate',
        status: 'Active',
      });

      const queryClient = createTestQueryClient();
      const onSelectClient = jest.fn();

      const { getByTestId, findByText, queryByText, getByText } = await render(
        <QueryClientProvider client={queryClient}>
          <ClientSelector
            selectedClient={null}
            onSelectClient={onSelectClient}
            inlineField
          />
        </QueryClientProvider>
      );

      expect(getByText('Client Information')).toBeTruthy();
      expect(getByText('Search or select a client')).toBeTruthy();

      fireEvent.press(getByTestId('client-selector-trigger'));

      const arunOption = await findByText('Arun Kumar — +91 98435 05202');
      expect(arunOption).toBeTruthy();

      // Search by phone digits
      fireEvent.changeText(getByTestId('client-search-input'), '98765');
      await waitFor(() => {
        expect(queryByText('Arun Kumar — +91 98435 05202')).toBeNull();
        expect(queryByText('Priya Sharma — +91 98765 43210')).toBeTruthy();
      });

      // Search by name
      fireEvent.changeText(getByTestId('client-search-input'), 'Arun');
      const filteredArun = await findByText('Arun Kumar — +91 98435 05202');
      fireEvent.press(filteredArun);

      expect(onSelectClient).toHaveBeenCalledWith(expect.objectContaining({ id: client1.id }));
    });

    it('renders selected client compact preview with Name, Phone, Email', async () => {
      const queryClient = createTestQueryClient();
      const selected = {
        id: 'c_preview_1',
        userId: 'advocate_1_uid',
        name: 'Arun Kumar',
        email: 'arun@example.com',
        phone: '+91 98435 05202',
        cases: 0,
        tags: ['INDIVIDUAL'],
        revenue: '$0.00',
        lastDate: 'Recent',
        status: 'Active' as const,
      };

      const { getByTestId, getByText } = await render(
        <QueryClientProvider client={queryClient}>
          <ClientSelector
            selectedClient={selected}
            onSelectClient={jest.fn()}
            inlineField
          />
        </QueryClientProvider>
      );

      expect(getByTestId('selected-client-preview')).toBeTruthy();
      expect(getByText('Arun Kumar')).toBeTruthy();
      expect(getByText('+91 98435 05202')).toBeTruthy();
      expect(getByText('arun@example.com')).toBeTruthy();
    });

    it('renders BottomSheet with FlatList scrolling for many clients and supports backdrop/close dismissal', async () => {
      for (let i = 1; i <= 15; i++) {
        await clientsService.createClient({
          firstName: `Client${i}`,
          lastName: 'Advocate',
          email: `client${i}@example.com`,
          phone: `+91 98000 000${String(i).padStart(2, '0')}`,
          clientType: 'individual',
          status: 'Active',
        });
      }

      const queryClient = createTestQueryClient();
      const onSelectClient = jest.fn();
      const onCloseModal = jest.fn();

      const { getByTestId, findByText, getByLabelText } = await render(
        <QueryClientProvider client={queryClient}>
          <ClientSelector
            selectedClient={null}
            onSelectClient={onSelectClient}
            inlineField={false}
            modalVisible={true}
            onCloseModal={onCloseModal}
            modalTitle="Assign Client to Case"
          />
        </QueryClientProvider>
      );

      expect(await findByText('Assign Client to Case')).toBeTruthy();
      expect(getByTestId('client-search-input')).toBeTruthy();
      expect(getByTestId('modal-add-new-client-btn')).toBeTruthy();

      // Verify close button works
      fireEvent.press(getByLabelText('Close Assign Client to Case'));
      expect(onCloseModal).toHaveBeenCalledTimes(1);

      // Verify backdrop dismissal works
      fireEvent.press(getByLabelText('Close bottom sheet'));
      expect(onCloseModal).toHaveBeenCalledTimes(2);
    });
  });
});
