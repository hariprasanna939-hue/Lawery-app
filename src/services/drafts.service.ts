import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  query,
  updateDoc,
  where,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { DraftCategory, LegalDraftRecord } from '@/types';

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required to manage legal drafts.');
  return uid;
}

export interface DraftTemplateStarter {
  id: string;
  category: DraftCategory;
  title: string;
  description: string;
  body: string;
}

export const DRAFT_TEMPLATE_STARTERS: DraftTemplateStarter[] = [
  {
    id: 'ia-template',
    category: 'Interlocutory Application',
    title: 'Interlocutory Application (General)',
    description: 'Editable IA structure with court heading, cause title, and prayer.',
    body: `IN THE COURT OF [COURT NAME]\nI.A. No. _____ of 2026\nIN\n[CASE NUMBER]\n\nBETWEEN:\n[PETITIONER NAME] ... Applicant / Petitioner\nAND\n[RESPONDENT NAME] ... Respondent\n\nAPPLICATION UNDER SECTION [SECTION] OF [ACT]\n\nMost Respectfully Showeth:\n1. That the Applicant has filed the accompanying main proceeding which is pending adjudication before this Hon'ble Court.\n2. That [state brief facts and urgency].\n\nPRAYER:\nIt is therefore most respectfully prayed that this Hon'ble Court may be pleased to [relief sought], in the interest of justice.\n\nPlace: [City]\nDate: [Date]\nAdvocate for Applicant\n\n[ADVOCATE REVIEW REQUIRED BEFORE FILING]`,
  },
  {
    id: 'affidavit-template',
    category: 'Affidavit',
    title: 'Supporting Affidavit',
    description: 'Standard sworn affidavit format with deponent verification.',
    body: `IN THE COURT OF [COURT NAME]\n[CASE NUMBER]\n\nAFFIDAVIT\n\nI, [DEPONENT NAME], aged about [AGE] years, residing at [ADDRESS], do hereby solemnly affirm and state on oath as follows:\n1. I am the [Petitioner / Respondent / Authorized Signatory] in the above matter and am well conversant with the facts of the case.\n2. [State factual averments sequentially].\n\nVERIFICATION:\nVerified at [Place] on this [Date] that the contents of paragraphs 1 to 2 are true and correct to the best of my knowledge and belief.\n\nDEPONENT\nIdentified by: Advocate\n\n[ADVOCATE REVIEW REQUIRED BEFORE FILING]`,
  },
  {
    id: 'notice-template',
    category: 'Notice',
    title: 'Legal Demand / Statutory Notice',
    description: 'Formal advocate notice template with response timeline.',
    body: `REGISTERED A.D. / SPEED POST / WHATSAPP\n\nRef. No.: [REF]\nDate: [DATE]\n\nTO,\n[RECIPIENT NAME & ADDRESS]\n\nSUB: LEGAL NOTICE ON BEHALF OF [CLIENT NAME]\n\nSir/Madam,\nUnder instructions from my client [CLIENT NAME], I hereby serve upon you the following notice:\n1. [State facts and cause of action].\n2. You are hereby called upon to comply with [demand] within 15 days from receipt of this notice, failing which my client shall be constrained to initiate appropriate legal proceedings at your risk and cost.\n\nAdvocate Signature\n[ADVOCATE REVIEW REQUIRED BEFORE DISPATCH]`,
  },
  {
    id: 'written-statement-template',
    category: 'Written Statement',
    title: 'Written Statement / Counter',
    description: 'Structured para-wise reply and preliminary objections template.',
    body: `IN THE COURT OF [COURT NAME]\n[CASE NUMBER]\n\nWRITTEN STATEMENT ON BEHALF OF THE RESPONDENT\n\nPRELIMINARY OBJECTIONS:\n1. That the present suit/petition is not maintainable either in law or on facts.\n\nPARAWISE REPLY:\n1. That the contents of paragraph 1 of the plaint/petition are [admitted / denied].\n\nPRAYER:\nIt is therefore prayed that the suit/petition be dismissed with costs.\n\nAdvocate for Respondent\n\n[ADVOCATE REVIEW REQUIRED BEFORE FILING]`,
  },
];

export const draftsService = {
  async getDrafts(): Promise<LegalDraftRecord[]> {
    const uid = requireUid();
    const q = query(collection(db, 'legal_drafts'), where('userId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => {
        const data = d.data() as Record<string, unknown>;
        return {
          id: d.id,
          userId: String(data.userId || ''),
          caseId: data.caseId ? String(data.caseId) : undefined,
          caseNumber: data.caseNumber ? String(data.caseNumber) : undefined,
          title: String(data.title || 'Untitled Draft'),
          category: (data.category as DraftCategory) || 'Other',
          content: String(data.content || ''),
          status:
            (data.status as LegalDraftRecord['status']) || 'draft',
          createdAt: String(data.createdAt || ''),
          updatedAt: String(data.updatedAt || ''),
        };
      })
      .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
  },

  async createDraft(input: {
    title: string;
    category: DraftCategory;
    content: string;
    caseId?: string;
    caseNumber?: string;
  }): Promise<LegalDraftRecord> {
    const uid = requireUid();
    const now = new Date().toISOString();
    const payload = {
      userId: uid,
      createdBy: uid,
      title: input.title.trim(),
      category: input.category,
      content: input.content,
      caseId: input.caseId || '',
      caseNumber: input.caseNumber || '',
      status: 'draft' as const,
      createdAt: now,
      updatedAt: now,
    };

    const docRef = await addDoc(collection(db, 'legal_drafts'), payload);
    return {
      id: docRef.id,
      ...payload,
    };
  },

  async updateDraft(
    draftId: string,
    updates: Partial<Pick<LegalDraftRecord, 'title' | 'category' | 'content' | 'status'>>
  ): Promise<void> {
    requireUid();
    await updateDoc(doc(db, 'legal_drafts', draftId), {
      ...updates,
      updatedAt: new Date().toISOString(),
    });
  },

  async deleteDraft(draftId: string): Promise<void> {
    requireUid();
    await deleteDoc(doc(db, 'legal_drafts', draftId));
  },
};
