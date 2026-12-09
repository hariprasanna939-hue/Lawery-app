import {
  collection,
  doc,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from './firebase';
import { CaseRecord } from '@/types';
import { clientsService } from './clients.service';
import { hearingRemindersService } from './hearingReminders.service';

export { parseHearingDateToIso } from '@/utils/date';
import { hearingIsoToLocalDate, parseHearingDateToIso } from '@/utils/date';

export interface DashboardMetrics {
  activeCasesCount: number;
  totalClientsCount: number;
  upcomingHearingsCount: number;
  todayCasesCount: number;
  nextHearing?: {
    id: string;
    caseNumber: string;
    caseTitle: string;
    court: string;
    judge: string;
    hearingDate: string;
    hearingTime?: string;
    isoDate: string;
    urgent?: boolean;
    daysUntil: number;
  } | null;
  recentActivity: Array<{
    id: string;
    icon: 'check' | 'briefcase' | 'users' | 'trending';
    text: string;
    time: string;
  }>;
  upcomingHearings: Array<{
    id: string;
    caseNumber: string;
    caseTitle: string;
    court: string;
    date: string;
    time?: string;
    type: string;
    urgent?: boolean;
  }>;
}

export async function syncCaseHearingToCalendar(caseItem: CaseRecord): Promise<void> {
  const currentUid = caseItem.userId || auth.currentUser?.uid;
  if (!currentUid) {
    return;
  }

  const hasValidHearing = Boolean(
    caseItem.hearing &&
    caseItem.hearing.trim() !== '' &&
    caseItem.hearing.trim().toLowerCase() !== 'none'
  );

  try {
    const qEvents = query(
      collection(db, 'events'),
      where('userId', '==', currentUid)
    );
    const snap = await getDocs(qEvents);
    let existingDoc: { id: string; data: () => Record<string, any> } | null = null;

    for (const d of snap.docs) {
      const data = d.data();
      if (
        (caseItem.id && data.caseId === caseItem.id) ||
        (caseItem.number && (data.relatedCaseId === caseItem.number || data.caseNumber === caseItem.number))
      ) {
        existingDoc = d;
        break;
      }
    }

    if (!hasValidHearing) {
      if (existingDoc) {
        await deleteDoc(doc(db, 'events', existingDoc.id));
      }
      return;
    }

    const isoDate = parseHearingDateToIso(caseItem.hearing);
    if (!isoDate) {
      if (existingDoc) {
        await deleteDoc(doc(db, 'events', existingDoc.id));
      }
      return;
    }

    const eventPayload = {
      userId: currentUid,
      caseId: caseItem.id,
      relatedCaseId: caseItem.number,
      caseNumber: caseItem.number,
      title: `Hearing: ${caseItem.number} - ${caseItem.title}`,
      date: isoDate,
      time: caseItem.hearingTime || '10:00 AM',
      type: 'hearing' as const,
      court: caseItem.court,
      judge: caseItem.judge,
      notes: caseItem.personalNotes
        ? `Court: ${caseItem.court} | Presiding: ${caseItem.judge}\nNotes: ${caseItem.personalNotes}`
        : `Court: ${caseItem.court} | Presiding: ${caseItem.judge}`,
      personalNotes: caseItem.personalNotes || '',
      updatedAt: serverTimestamp(),
    };

    if (existingDoc) {
      await updateDoc(doc(db, 'events', existingDoc.id), eventPayload);
    } else {
      await addDoc(collection(db, 'events'), {
        ...eventPayload,
        createdAt: serverTimestamp(),
      });
    }
  } catch (err) {
    console.warn('Calendar sync notice:', err);
  }
}

export class CaseError extends Error {
  code?: string;
  originalError?: unknown;

  constructor(message: string, code?: string, originalError?: unknown) {
    super(message);
    this.name = 'CaseError';
    this.code = code;
    this.originalError = originalError;
  }
}

// In-memory cache scoped strictly to the current session; cleared on logout
let sessionCasesCache: CaseRecord[] = [];

export const casesService = {
  /**
   * Fetches real cases owned by the authenticated advocate from Firestore
   */
  async getCases(filter?: 'all' | 'high_priority' | 'archived'): Promise<CaseRecord[]> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      return [];
    }

    try {
      const q = query(
        collection(db, 'cases'),
        where('userId', '==', currentUid)
      );

      const snapshot = await getDocs(q);
      const list: CaseRecord[] = [];

      snapshot.forEach((d) => {
        const data = d.data();
        const rawHearing = data.hearing ?? data.nextHearingDate ?? data.hearingDate ?? data.nextHearing;
        const hearing = parseHearingDateToIso(rawHearing) || (typeof rawHearing === 'string' ? rawHearing.trim() : '');
        list.push({
          id: d.id,
          userId: data.userId || data.createdBy || currentUid,
          number: data.number || data.caseNumber || '',
          title: data.title || '',
          type: data.type || data.caseType || '',
          court: data.court || data.courtName || '',
          judge: data.judge || '',
          judgeInit: data.judgeInit || 'JD',
          hearing,
          hearingTime: data.hearingTime || '10:00 AM',
          scheduledReminderIds: Array.isArray(data.scheduledReminderIds) ? data.scheduledReminderIds : [],
          urgent: Boolean(data.urgent),
          parties: data.parties || { petitioner: '', respondent: '' },
          stage: data.stage || 'Listed',
          priority: data.priority || 'Regular',
          status: data.status || 'active',
          personalNotes: data.personalNotes || '',
          clientId: data.clientId || undefined,
          clientName: data.clientName || undefined,
          clientPhone: data.clientPhone || undefined,
        });
      });

      sessionCasesCache = list;
    } catch (err) {
      console.warn('Firestore cases fetch error:', err);
      // Do not return fake data on error
      return sessionCasesCache;
    }

    let result = [...sessionCasesCache];
    if (filter === 'high_priority') {
      result = result.filter((c) => c.priority === 'High' || c.priority === 'Urgent' || c.urgent);
    } else if (filter === 'archived') {
      result = result.filter((c) => c.status === 'archived' || c.status === 'disposed');
    }

    return result;
  },

  /**
   * Fetches a single authorized case by ID
   */
  async getCaseById(id: string): Promise<CaseRecord | undefined> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) return undefined;

    // Check session cache first
    const cached = sessionCasesCache.find((c) => c.id === id || c.number === id);
    if (cached) return cached;

    try {
      const docRef = doc(db, 'cases', id);
      const snapshot = await getDoc(docRef);

      if (snapshot.exists()) {
        const data = snapshot.data();
        const rawHearing = data.hearing ?? data.nextHearingDate ?? data.hearingDate ?? data.nextHearing;
        const hearing = parseHearingDateToIso(rawHearing) || (typeof rawHearing === 'string' ? rawHearing.trim() : '');
        const ownerUid = data.userId || data.createdBy;
        const isAuthorized =
          ownerUid === currentUid ||
          (Array.isArray(data.collaborators) && data.collaborators.includes(currentUid)) ||
          data.assignedLawyerId === currentUid ||
          (Array.isArray(data.sharedWith) && data.sharedWith.includes(currentUid));

        if (isAuthorized) {
          return {
            id: snapshot.id,
            userId: ownerUid || currentUid,
            number: data.number || data.caseNumber || '',
            title: data.title || '',
            type: data.type || data.caseType || '',
            court: data.court || data.courtName || '',
            judge: data.judge || '',
            judgeInit: data.judgeInit || 'JD',
            hearing,
            hearingTime: data.hearingTime || '10:00 AM',
            scheduledReminderIds: Array.isArray(data.scheduledReminderIds) ? data.scheduledReminderIds : [],
            urgent: Boolean(data.urgent),
            parties: data.parties || { petitioner: '', respondent: '' },
            stage: data.stage || 'Listed',
            priority: data.priority || 'Regular',
            status: data.status || 'active',
            personalNotes: data.personalNotes || '',
            clientId: data.clientId || undefined,
            clientName: data.clientName || undefined,
            clientPhone: data.clientPhone || undefined,
          };
        }
      }
    } catch (err) {
      console.warn('Firestore case lookup error:', err);
    }

    return undefined;
  },

  /**
   * Creates a new case proceeding in Firestore owned by current advocate
   */
  async createCase(
    data: Omit<CaseRecord, 'id' | 'judgeInit'> & { judgeInit?: string }
  ): Promise<CaseRecord> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new CaseError('You must be signed in to create a case.', 'auth/unauthenticated');
    }

    if (!data.number || !data.title || !data.type || !data.court) {
      throw new CaseError('Case number, title, type, and court are required.', 'validation/missing-fields');
    }

    // Check duplicate case numbers within this advocate's portfolio
    const existing = sessionCasesCache.find(
      (c) => c.number.trim().toLowerCase() === data.number.trim().toLowerCase()
    );
    if (existing) {
      throw new CaseError(
        `A case with number ${data.number} already exists in your portfolio.`,
        'validation/duplicate-number'
      );
    }

    const judgeInit =
      data.judgeInit ||
      (data.judge
        ? data.judge
            .split(' ')
            .map((w) => w[0])
            .join('')
            .toUpperCase()
        : 'JD');

    let resolvedClientId = '';
    let resolvedClientName = '';
    let resolvedClientPhone = '';

    if (data.clientId && data.clientId.trim()) {
      const targetClient = await clientsService.getClientById(data.clientId.trim());
      if (!targetClient || (targetClient.userId && targetClient.userId !== currentUid)) {
        throw new CaseError(
          'Selected client does not exist or does not belong to your account.',
          'permission-denied'
        );
      }
      resolvedClientId = targetClient.id;
      resolvedClientName = targetClient.name;
      resolvedClientPhone = targetClient.phone || '';
    }

    const newCasePayload = {
      userId: currentUid,
      createdBy: currentUid,
      number: data.number.trim(),
      caseNumber: data.number.trim(),
      title: data.title.trim(),
      type: data.type,
      caseType: data.type,
      court: data.court.trim(),
      courtName: data.court.trim(),
      judge: data.judge.trim(),
      judgeInit,
      hearing: data.hearing,
      nextHearingDate: data.hearing,
      hearingTime: data.hearingTime || '10:00 AM',
      urgent: Boolean(data.urgent),
      parties: data.parties || { petitioner: '', respondent: '' },
      stage: data.stage || 'Listed',
      priority: data.priority || (data.urgent ? 'Urgent' : 'Regular'),
      status: data.status || 'active',
      clientId: resolvedClientId,
      clientName: resolvedClientName,
      clientPhone: resolvedClientPhone,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    let docRef;
    try {
      docRef = await addDoc(collection(db, 'cases'), newCasePayload);
    } catch (err: unknown) {
      const fbErr = err as { code?: string; message?: string };
      if (fbErr.code === 'permission-denied' || fbErr.message?.includes('permission')) {
        throw new CaseError(
          'Missing or insufficient permissions: Cloud Firestore rejected writing to /cases. Please ensure the Firestore Security Rules are published in your Firebase Console (project: advocatecase-614f9).',
          'permission-denied',
          err
        );
      }
      throw err;
    }

    const createdRecord: CaseRecord = {
      ...newCasePayload,
      id: docRef.id,
    };

    // Auto-sync hearing event to calendar and reminders
    if (createdRecord.hearing) {
      await Promise.allSettled([
        syncCaseHearingToCalendar(createdRecord),
        hearingRemindersService.scheduleHearingReminders(createdRecord),
      ]);
    }

    sessionCasesCache = [createdRecord, ...sessionCasesCache];
    return createdRecord;
  },

  /**
   * Updates an existing authorized case in Firestore
   */
  async updateCase(id: string, updates: Partial<CaseRecord>): Promise<CaseRecord> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new CaseError('You must be signed in to update a case.', 'auth/unauthenticated');
    }

    const firestoreUpdates: Record<string, any> = {
      ...updates,
      updatedAt: serverTimestamp(),
    };
    if (updates.hearing !== undefined) {
      firestoreUpdates.nextHearingDate = updates.hearing || 'None';
      firestoreUpdates.hearing = updates.hearing || '';
    }

    const docRef = doc(db, 'cases', id);
    try {
      await updateDoc(docRef, firestoreUpdates);
    } catch (err: unknown) {
      const fbErr = err as { code?: string; message?: string };
      if (fbErr.code === 'permission-denied' || fbErr.message?.includes('permission')) {
        throw new CaseError(
          'Missing or insufficient permissions: You do not have permission to modify this case in Cloud Firestore.',
          'permission-denied',
          err
        );
      }
      throw err;
    }

    let updatedRecord: CaseRecord;
    const index = sessionCasesCache.findIndex((c) => c.id === id);
    if (index !== -1) {
      sessionCasesCache[index] = { ...sessionCasesCache[index], ...updates };
      updatedRecord = sessionCasesCache[index];
    } else {
      const fresh = await this.getCaseById(id);
      if (!fresh) {
        throw new CaseError('Case not found', 'not-found');
      }
      updatedRecord = fresh;
    }

    if (
      'hearing' in updates ||
      updates.title ||
      updates.court ||
      updates.judge ||
      'hearingTime' in updates ||
      'personalNotes' in updates
    ) {
      await Promise.allSettled([
        syncCaseHearingToCalendar(updatedRecord),
        hearingRemindersService.scheduleHearingReminders(updatedRecord),
      ]);
    }

    return updatedRecord;
  },

  /**
   * Returns all authorized cases linked to a specific client ID
   */
  async getCasesByClientId(clientId: string): Promise<CaseRecord[]> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid || !clientId) return [];

    const allCases = await this.getCases();
    return allCases.filter((c) => c.clientId === clientId);
  },

  /**
   * Assigns, changes, or clears the client mapped to an existing case.
   * Verifies advocate ownership of the target client before updating.
   */
  async updateCaseClient(caseId: string, clientId: string | null): Promise<CaseRecord> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new CaseError('You must be signed in to update client mapping.', 'auth/unauthenticated');
    }

    if (clientId && clientId.trim()) {
      const client = await clientsService.getClientById(clientId.trim());
      if (!client || (client.userId && client.userId !== currentUid)) {
        throw new CaseError(
          'Selected client does not exist or does not belong to your account.',
          'permission-denied'
        );
      }
      return this.updateCase(caseId, {
        clientId: client.id,
        clientName: client.name,
        clientPhone: client.phone || '',
      });
    }

    return this.updateCase(caseId, {
      clientId: '',
      clientName: '',
      clientPhone: '',
    });
  },

  /**
   * Deletes an authorized case proceeding from Firestore
   */
  async deleteCase(id: string): Promise<void> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new CaseError('You must be signed in to delete a case.', 'auth/unauthenticated');
    }

    const docRef = doc(db, 'cases', id);
    try {
      await deleteDoc(docRef);
    } catch (err: unknown) {
      const fbErr = err as { code?: string; message?: string };
      if (fbErr.code === 'permission-denied' || fbErr.message?.includes('permission')) {
        throw new CaseError(
          'Missing or insufficient permissions: You do not have permission to delete this case from Cloud Firestore.',
          'permission-denied',
          err
        );
      }
      throw err;
    }

    // Delete any linked calendar events
    try {
      const qEvents = query(
        collection(db, 'events'),
        where('userId', '==', currentUid)
      );
      const snap = await getDocs(qEvents);
      for (const d of snap.docs) {
        const data = d.data();
        if (data.caseId === id || data.relatedCaseId === id) {
          await deleteDoc(doc(db, 'events', d.id));
        }
      }
    } catch (err) {
      console.warn('Error cleaning up case events:', err);
    }

    // Cancel linked hearing reminders
    await hearingRemindersService.cancelHearingReminders(id).catch((e) =>
      console.warn('Error canceling hearing reminders on case delete:', e)
    );

    sessionCasesCache = sessionCasesCache.filter((c) => c.id !== id && c.number !== id);
  },

  /**
   * Calculates dynamic KPI metrics strictly from the current user's actual database records.
   * Returns clean zeros (0) and empty lists for new users with no fake demo numbers.
   */
  async getDashboardMetrics(): Promise<DashboardMetrics> {
    const allCases = await this.getCases();
    const clients = await clientsService.getClients();

    const activeCases = allCases.filter(
      (c) =>
        c.status !== 'archived' &&
        c.status !== 'disposed' &&
        c.status !== 'canceled' &&
        c.status !== 'cancelled'
    );
    const casesWithHearing = allCases.filter(
      (c) =>
        c.hearing &&
        c.hearing !== 'None' &&
        c.hearing.trim() !== '' &&
        c.status !== 'archived' &&
        c.status !== 'disposed' &&
        c.status !== 'canceled' &&
        c.status !== 'cancelled'
    );

    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const todayKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;

    // Parse and score hearings
    const parsedHearings = casesWithHearing
      .map((c) => {
        const iso = parseHearingDateToIso(c.hearing);
        const timestamp = iso ? hearingIsoToLocalDate(iso)?.getTime() || 0 : 0;
        return {
          case: c,
          iso,
          timestamp,
        };
      })
      .filter((h) => h.timestamp >= todayStart)
      .sort((a, b) => a.timestamp - b.timestamp);

    let nextHearing: DashboardMetrics['nextHearing'] = null;
    if (parsedHearings.length > 0) {
      const nearest = parsedHearings[0];
      const diffDays = Math.ceil((nearest.timestamp - todayStart) / (1000 * 60 * 60 * 24));
      nextHearing = {
        id: nearest.case.id,
        caseNumber: nearest.case.number,
        caseTitle: nearest.case.title,
        court: nearest.case.court,
        judge: nearest.case.judge,
        hearingDate: nearest.case.hearing,
        hearingTime: nearest.case.hearingTime || '10:00 AM',
        isoDate: nearest.iso || '',
        urgent: nearest.case.urgent,
        daysUntil: diffDays,
      };
    }

    return {
      activeCasesCount: activeCases.length,
      totalClientsCount: clients.length,
      upcomingHearingsCount: parsedHearings.length,
      todayCasesCount: parsedHearings.filter((hearing) => hearing.iso === todayKey).length,
      nextHearing,
      recentActivity: allCases.slice(0, 4).map((c) => ({
        id: `act-${c.id}`,
        icon: c.urgent ? 'trending' : c.status === 'disposed' ? 'check' : 'briefcase',
        text: `Matter ${c.number}: ${c.title}`,
        time: c.hearing || 'Listed',
      })),
      upcomingHearings: parsedHearings.map((h) => ({
        id: h.case.id,
        caseNumber: h.case.number,
        caseTitle: h.case.title,
        court: h.case.court,
        date: h.case.hearing,
        time: h.case.hearingTime || '10:00 AM',
        type: h.case.type ? (h.case.type.split(' ')[0] || 'Civil') : 'Civil',
        urgent: h.case.urgent,
      })),
    };
  },

  /**
   * Clears in-memory session cache on logout
   */
  clearCache() {
    sessionCasesCache = [];
  },

  resetToDefault() {
    sessionCasesCache = [];
  },

  /**
   * Test helper to seed test fixtures in unit tests
   */
  setSessionCases(cases: CaseRecord[]) {
    sessionCasesCache = [...cases];
  },
};
