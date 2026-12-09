import { documentsService } from '@/services/documents.service';
import { resetMockFirestore, setMockCurrentUser } from './setup';

describe('Phase 4E: Document Vault & File Security', () => {
  beforeEach(() => {
    resetMockFirestore();
    setMockCurrentUser({
      uid: 'test_advocate_uid_101',
      email: 'vikram.mehta@lawfirm.com',
      displayName: 'Advocate Vikram Mehta',
    });
    documentsService.resetToDefault();
  });

  it('starts with an empty document repository for a new account', async () => {
    const docs = await documentsService.getDocuments();
    expect(docs.length).toBe(0);
  });

  it('uploads a valid document and indexes it to the case', async () => {
    const newDoc = await documentsService.uploadDocument({
      name: 'Counter_Affidavit_v1.pdf',
      caseNumber: '#CV-2023-8942',
      clientName: 'Jonathan Sterling',
      category: 'Affidavit',
      fileUri: 'file:///mock/documents/Counter_Affidavit_v1.pdf',
      fileSize: 1024 * 1024 * 3, // 3 MB
    });

    expect(newDoc.id).toBeDefined();
    expect(newDoc.type).toBe('PDF');
    expect(newDoc.size).toBe('3.0 MB');

    const updatedList = await documentsService.getDocuments();
    expect(updatedList.some((d) => d.name === 'Counter_Affidavit_v1.pdf')).toBe(true);
  });

  it('filters uploaded documents by category and file type', async () => {
    await documentsService.uploadDocument({
      name: 'Document_A.pdf',
      caseNumber: '#CV-2023-8942',
      category: 'Legal Filing',
      fileUri: 'file:///mock/docA.pdf',
    });
    await documentsService.uploadDocument({
      name: 'Evidence_Photo.png',
      caseNumber: '#CV-2023-8942',
      category: 'Evidence',
      fileUri: 'file:///mock/photo.png',
    });

    const pdfs = await documentsService.getDocuments('PDFs');
    expect(pdfs.length).toBe(1);
    expect(pdfs[0].name).toBe('Document_A.pdf');

    const images = await documentsService.getDocuments('Images');
    expect(images.length).toBe(1);
    expect(images[0].name).toBe('Evidence_Photo.png');
  });

  it('rejects uploads exceeding the 25 MB limit for legal documents', async () => {
    await expect(
      documentsService.uploadDocument({
        name: 'Oversized_Exhibit.pdf',
        caseNumber: '#CV-2023-8942',
        category: 'Evidence',
        fileUri: 'file:///mock/large.pdf',
        fileSize: 30 * 1024 * 1024, // 30 MB
      })
    ).rejects.toThrow('File size exceeds 25 MB legal filing repository limit.');
  });

  it('rejects prohibited or executable file types', async () => {
    await expect(
      documentsService.uploadDocument({
        name: 'malicious_script.exe',
        caseNumber: '#CV-2023-8942',
        category: 'Evidence',
        fileUri: 'file:///mock/script.exe',
      })
    ).rejects.toThrow('Unsupported format');
  });

  it('views a valid document via platform-appropriate viewer', async () => {
    const docItem = await documentsService.uploadDocument({
      name: 'HighCourt_Writ_Petition.pdf',
      caseNumber: '#HC-2024-99',
      category: 'Petition',
      fileUri: 'file:///mock/documents/Writ.pdf',
    });

    const result = await documentsService.viewDocument(docItem);
    expect(result.success).toBe(true);
    expect(result.uri).toBeDefined();
  });

  it('rejects viewing when the user is signed out or unauthorized', async () => {
    const docItem = await documentsService.uploadDocument({
      name: 'Confidential_Settlement.pdf',
      caseNumber: '#SEC-001',
      fileUri: 'file:///mock/confidential.pdf',
    });

    // Signed out
    setMockCurrentUser(null);
    await expect(documentsService.viewDocument(docItem)).rejects.toThrow(
      'You must be signed in to view documents.'
    );

    // Another user
    setMockCurrentUser({
      uid: 'intruder_uid_888',
      email: 'hacker@adversary.com',
    });
    await expect(documentsService.viewDocument(docItem)).rejects.toThrow(
      'Unauthorized: You can only view documents in your practice vault.'
    );
  });

  it('downloads and shares document with native share sheet', async () => {
    const newDoc = await documentsService.uploadDocument({
      name: 'Order_Notice.pdf',
      caseNumber: '#CV-2023-8942',
      category: 'Court Order',
      fileUri: 'file:///mock/order.pdf',
    });

    const result = await documentsService.downloadAndShareDocument(newDoc);
    expect(result.success).toBe(true);
    expect(result.message).toContain('Order_Notice.pdf');
  });

  it('rejects downloading/sharing when user is signed out or unauthorized', async () => {
    const newDoc = await documentsService.uploadDocument({
      name: 'Private_Contract.docx',
      caseNumber: '#CV-2023-8942',
      fileUri: 'file:///mock/contract.docx',
    });

    setMockCurrentUser(null);
    await expect(documentsService.downloadAndShareDocument(newDoc)).rejects.toThrow(
      'You must be signed in to download or share documents.'
    );

    setMockCurrentUser({ uid: 'stranger_999' });
    await expect(documentsService.downloadAndShareDocument(newDoc)).rejects.toThrow(
      'Unauthorized: You can only access documents in your practice vault.'
    );
  });

  it('deletes document cleanly from vault and removes Firestore & Storage records', async () => {
    const docItem = await documentsService.uploadDocument({
      name: 'Temp_Doc.pdf',
      caseNumber: '#CV-2023-8942',
      category: 'Draft',
      fileUri: 'file:///mock/temp.pdf',
    });

    const deleted = await documentsService.deleteDocument(docItem.id);
    expect(deleted.id).toBe(docItem.id);

    const remaining = await documentsService.getDocuments();
    expect(remaining.find((d) => d.id === docItem.id)).toBeUndefined();
  });

  it('rejects document deletion attempt by unauthorized user', async () => {
    const docItem = await documentsService.uploadDocument({
      name: 'Owner_Doc.pdf',
      caseNumber: '#CV-2023-8942',
      category: 'Draft',
      fileUri: 'file:///mock/owner.pdf',
    });

    // Switch user
    setMockCurrentUser({ uid: 'unauthorized_advocate_777' });
    await expect(documentsService.deleteDocument(docItem.id)).rejects.toThrow(
      'Unauthorized: You can only delete documents that belong to your account.'
    );
  });

  it('isolates case-specific documents and does not leak documents across cases', async () => {
    const caseAId = 'case_record_111';
    const caseBId = 'case_record_222';

    await documentsService.uploadDocument({
      name: 'Petition_CaseA.pdf',
      caseId: caseAId,
      caseNumber: '#CA-001',
      fileUri: 'file:///mock/ca.pdf',
    });

    await documentsService.uploadDocument({
      name: 'Affidavit_CaseB.pdf',
      caseId: caseBId,
      caseNumber: '#CB-002',
      fileUri: 'file:///mock/cb.pdf',
    });

    const docsCaseA = await documentsService.getDocumentsByCase(caseAId);
    expect(docsCaseA.length).toBe(1);
    expect(docsCaseA[0].name).toBe('Petition_CaseA.pdf');
    expect(docsCaseA[0].caseId).toBe(caseAId);

    const docsCaseB = await documentsService.getDocumentsByCase(caseBId);
    expect(docsCaseB.length).toBe(1);
    expect(docsCaseB[0].name).toBe('Affidavit_CaseB.pdf');
    expect(docsCaseB[0].caseId).toBe(caseBId);

    // Unrelated case should return 0 documents
    const docsCaseC = await documentsService.getDocumentsByCase('unrelated_case_999');
    expect(docsCaseC.length).toBe(0);
  });

  it('sets default verification status to "Not reviewed" on upload', async () => {
    const docItem = await documentsService.uploadDocument({
      name: 'Vakalatnama.pdf',
      caseNumber: '#DL-2024-101',
      fileUri: 'file:///mock/vakalatnama.pdf',
    });

    expect(docItem.verificationStatus).toBe('Not reviewed');

    const fetched = await documentsService.getDocuments();
    const uploaded = fetched.find((d) => d.id === docItem.id);
    expect(uploaded?.verificationStatus).toBe('Not reviewed');
  });

  it('updates document verification status to "Verified" and persists to Firestore', async () => {
    const docItem = await documentsService.uploadDocument({
      name: 'Charge_Sheet.pdf',
      caseNumber: '#CR-2024-555',
      fileUri: 'file:///mock/chargesheet.pdf',
    });

    const updated = await documentsService.updateVerificationStatus(docItem.id, 'Verified');
    expect(updated.verificationStatus).toBe('Verified');

    // Fetch from service (which reads Firestore/cache)
    const allDocs = await documentsService.getDocuments();
    const verifiedDoc = allDocs.find((d) => d.id === docItem.id);
    expect(verifiedDoc?.verificationStatus).toBe('Verified');
  });

  it('updates document verification status to "Needs rectification" and keeps other documents unchanged', async () => {
    const docA = await documentsService.uploadDocument({
      name: 'Doc_A.pdf',
      caseNumber: '#CA-001',
      fileUri: 'file:///mock/docA.pdf',
    });

    const docB = await documentsService.uploadDocument({
      name: 'Doc_B.pdf',
      caseNumber: '#CA-001',
      fileUri: 'file:///mock/docB.pdf',
    });

    // Update Doc A to Needs rectification
    await documentsService.updateVerificationStatus(docA.id, 'Needs rectification');

    // Update Doc B to Verified
    await documentsService.updateVerificationStatus(docB.id, 'Verified');

    const allDocs = await documentsService.getDocuments();
    const updatedA = allDocs.find((d) => d.id === docA.id);
    const updatedB = allDocs.find((d) => d.id === docB.id);

    expect(updatedA?.verificationStatus).toBe('Needs rectification');
    expect(updatedB?.verificationStatus).toBe('Verified');
  });

  it('rejects verification update if user is signed out', async () => {
    const docItem = await documentsService.uploadDocument({
      name: 'Unverified_Notice.pdf',
      caseNumber: '#NOT-99',
      fileUri: 'file:///mock/notice.pdf',
    });

    setMockCurrentUser(null);

    await expect(
      documentsService.updateVerificationStatus(docItem.id, 'Verified')
    ).rejects.toThrow('You must be signed in to verify documents.');
  });
});
