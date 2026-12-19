import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDocs,
  orderBy,
  query,
} from 'firebase/firestore';
import { auth, db } from './firebase';
import { CaseDiaryEntry } from '@/types';

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required to access case diary.');
  return uid;
}

export const caseDiaryService = {
  async getDiaryEntries(caseId: string): Promise<CaseDiaryEntry[]> {
    if (!caseId) return [];
    requireUid();
    const ref = collection(db, 'cases', caseId, 'diary');
    const q = query(ref, orderBy('date', 'desc'));
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
      const data = d.data() as Record<string, unknown>;
      return {
        id: d.id,
        caseId,
        userId: String(data.userId || ''),
        date: String(data.date || ''),
        stage: String(data.stage || 'Hearing'),
        purpose: String(data.purpose || ''),
        business: String(data.business || ''),
        judge: data.judge ? String(data.judge) : undefined,
        nextHearingDate: data.nextHearingDate
          ? String(data.nextHearingDate)
          : undefined,
        adjourned: Boolean(data.adjourned),
        notes: data.notes ? String(data.notes) : undefined,
        source: data.source === 'ecourts' ? 'ecourts' : 'manual',
        createdAt: String(data.createdAt || ''),
      };
    });
  },

  async addDiaryEntry(
    caseId: string,
    entry: Omit<CaseDiaryEntry, 'id' | 'caseId' | 'userId' | 'createdAt'>
  ): Promise<CaseDiaryEntry> {
    const uid = requireUid();
    const createdAt = new Date().toISOString();
    const payload = {
      caseId,
      userId: uid,
      date: entry.date,
      stage: entry.stage.trim() || 'Hearing',
      purpose: entry.purpose.trim(),
      business: entry.business.trim(),
      judge: entry.judge?.trim() || '',
      nextHearingDate: entry.nextHearingDate?.trim() || '',
      adjourned: Boolean(entry.adjourned),
      notes: entry.notes?.trim() || '',
      source: entry.source || 'manual',
      createdAt,
    };

    const docRef = await addDoc(collection(db, 'cases', caseId, 'diary'), payload);
    return {
      id: docRef.id,
      ...payload,
    };
  },

  async deleteDiaryEntry(caseId: string, entryId: string): Promise<void> {
    requireUid();
    await deleteDoc(doc(db, 'cases', caseId, 'diary', entryId));
  },
};
