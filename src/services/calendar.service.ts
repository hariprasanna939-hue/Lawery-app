import {
  collection,
  doc,
  getDocs,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from './firebase';
import { CalendarEvent } from '@/types';
import { parseHearingDateToIso } from './cases.service';

export interface AgendaItem {
  id?: string;
  time: string;
  title: string;
  case: string;
  type: 'hearing' | 'meeting' | 'deadline';
}

export interface HearingTask {
  id: string;
  task: string;
  done: boolean;
}

// In-memory cache scoped strictly to current session; cleared on logout
let sessionEventsCache: CalendarEvent[] = [];
let sessionChecklistCache: HearingTask[] = [];

export const calendarService = {
  /**
   * Returns total days in a month (1-31)
   */
  getDaysInMonth(year: number, month: number): number {
    return new Date(year, month + 1, 0).getDate();
  },

  /**
   * Returns index of the first day of the month (0 = Sunday, 1 = Monday...)
   */
  getFirstDayOffset(year: number, month: number): number {
    return new Date(year, month, 1).getDay();
  },

  /**
   * Fetches calendar events owned by the authenticated advocate from Firestore.
   * Maps actual case records directly from /cases as the single source of truth for hearings,
   * plus non-duplicate standalone events from /events.
   */
  async getEvents(dateStr?: string): Promise<CalendarEvent[]> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      return [...sessionEventsCache];
    }

    const list: CalendarEvent[] = [];
    const seenCaseIds = new Set<string>();
    const seenCaseNumbers = new Set<string>();
    const inactiveCaseIds = new Set<string>();
    const inactiveCaseNumbers = new Set<string>();

    interface ActiveCaseInfo {
      id: string;
      number: string;
      title: string;
      hearingDate?: string;
      hearingTime?: string;
      court?: string;
      judge?: string;
      personalNotes?: string;
    }
    const activeCasesById = new Map<string, ActiveCaseInfo>();
    const activeCasesByNumber = new Map<string, ActiveCaseInfo>();

    // 1. Fetch user's actual cases from Firestore as single source of truth for hearings
    try {
      const qCases = query(
        collection(db, 'cases'),
        where('userId', '==', currentUid)
      );
      const caseSnapshot = await getDocs(qCases);

      caseSnapshot.forEach((d) => {
        const cdata = d.data();
        const hearing = cdata.hearing ?? cdata.nextHearingDate ?? cdata.hearingDate ?? cdata.nextHearing;
        const caseNumber = (cdata.number || cdata.caseNumber || '').trim();
        const status = (cdata.status || '').toLowerCase();

        const isInactive =
          status === 'archived' ||
          status === 'disposed' ||
          status === 'canceled' ||
          status === 'cancelled';

        if (isInactive) {
          inactiveCaseIds.add(d.id);
          if (caseNumber) inactiveCaseNumbers.add(caseNumber.toLowerCase());
          return;
        }

        const isoDate = parseHearingDateToIso(hearing) || undefined;

        const info: ActiveCaseInfo = {
          id: d.id,
          number: caseNumber,
          title: cdata.title || 'Case Proceeding',
          hearingDate: isoDate || undefined,
          hearingTime: cdata.hearingTime || undefined,
          court: cdata.court || cdata.courtName || undefined,
          judge: cdata.judge || undefined,
          personalNotes: cdata.personalNotes || undefined,
        };

        activeCasesById.set(d.id, info);
        if (caseNumber) {
          activeCasesByNumber.set(caseNumber.toLowerCase(), info);
        }
      });
    } catch (err) {
      console.warn('Firestore cases fetch error in calendar:', err);
    }

    // 2. Fetch events from /events collection
    try {
      const qEvents = query(
        collection(db, 'events'),
        where('userId', '==', currentUid)
      );
      const eventSnapshot = await getDocs(qEvents);

      eventSnapshot.forEach((d) => {
        const data = d.data();
        const evCaseId = data.caseId;
        const evCaseNum = (data.caseNumber || data.relatedCaseId || '').trim().toLowerCase();

        // Skip events linked to inactive/canceled cases
        if (
          (evCaseId && inactiveCaseIds.has(evCaseId)) ||
          (evCaseNum && inactiveCaseNumbers.has(evCaseNum))
        ) {
          return;
        }

        // Check if this event links to an active case
        const linkedCase =
          (evCaseId && activeCasesById.get(evCaseId)) ||
          (evCaseNum && activeCasesByNumber.get(evCaseNum));

        if (linkedCase) {
          // If case has no hearing date set, do not show hearing event
          if (!linkedCase.hearingDate) {
            return;
          }

          seenCaseIds.add(linkedCase.id);
          if (linkedCase.number) {
            seenCaseNumbers.add(linkedCase.number.toLowerCase());
          }

          list.push({
            id: d.id,
            userId: data.userId || currentUid,
            title: data.title || `Hearing: ${linkedCase.number} - ${linkedCase.title}`,
            type: data.type || 'hearing',
            time: linkedCase.hearingTime || data.time || '10:00 AM',
            date: linkedCase.hearingDate, // Case hearing date is source of truth
            caseId: linkedCase.id,
            relatedCaseId: linkedCase.number || data.relatedCaseId,
            caseNumber: linkedCase.number || data.caseNumber,
            court: linkedCase.court || data.court,
            judge: linkedCase.judge || data.judge,
            notes: data.notes || (linkedCase.court ? `Court: ${linkedCase.court} | Presiding: ${linkedCase.judge || ''}` : undefined),
            personalNotes: data.personalNotes || linkedCase.personalNotes,
          });
        } else {
          // Standalone or non-case event
          list.push({
            id: d.id,
            userId: data.userId || currentUid,
            title: data.title || '',
            type: data.type || 'hearing',
            time: data.time || '10:00 AM',
            date: data.date || '',
            caseId: data.caseId || undefined,
            relatedCaseId: data.relatedCaseId || undefined,
            caseNumber: data.caseNumber || data.relatedCaseId || undefined,
            court: data.court || undefined,
            judge: data.judge || undefined,
            notes: data.notes || undefined,
          });
        }
      });
    } catch (err) {
      console.warn('Firestore events fetch error:', err);
    }

    // 3. For any active case with a hearing date that does not yet have an event in /events,
    // synthesize a hearing event directly so case hearings are never missed.
    activeCasesById.forEach((caseInfo) => {
      const alreadyHasEvent =
        seenCaseIds.has(caseInfo.id) ||
        (caseInfo.number && seenCaseNumbers.has(caseInfo.number.toLowerCase()));

      if (!alreadyHasEvent && caseInfo.hearingDate) {
        list.push({
          id: `hearing-${caseInfo.id}`,
          userId: currentUid,
          title: `Hearing: ${caseInfo.number} - ${caseInfo.title}`,
          type: 'hearing',
          time: caseInfo.hearingTime || '10:00 AM',
          date: caseInfo.hearingDate,
          caseId: caseInfo.id,
          relatedCaseId: caseInfo.number,
          caseNumber: caseInfo.number,
          court: caseInfo.court,
          judge: caseInfo.judge,
          notes: caseInfo.court ? `Court: ${caseInfo.court} | Presiding: ${caseInfo.judge || ''}` : undefined,
          personalNotes: caseInfo.personalNotes,
        });
      }
    });

    sessionEventsCache = list;

    let result = [...sessionEventsCache];
    if (dateStr) {
      result = result.filter((e) => e.date === dateStr);
    }

    return result;
  },

  /**
   * Retrieves events grouped by date key YYYY-MM-DD
   */
  async getEventsMap(): Promise<
    Record<
      string,
      Array<{
        id?: string;
        caseId?: string;
        title: string;
        type: string;
        time: string;
        relatedCaseId?: string;
        caseNumber?: string;
        court?: string;
        judge?: string;
        notes?: string;
      }>
    >
  > {
    const events = await this.getEvents();
    const map: Record<
      string,
      Array<{
        id?: string;
        caseId?: string;
        title: string;
        type: string;
        time: string;
        relatedCaseId?: string;
        caseNumber?: string;
        court?: string;
        judge?: string;
        notes?: string;
      }>
    > = {};

    events.forEach((e) => {
      if (!e.date) return;
      if (!map[e.date]) {
        map[e.date] = [];
      }
      map[e.date].push({
        id: e.id,
        caseId: e.caseId,
        title: e.title,
        type: e.type,
        time: e.time,
        relatedCaseId: e.relatedCaseId,
        caseNumber: e.caseNumber,
        court: e.court,
        judge: e.judge,
        notes: e.notes,
      });
    });

    return map;
  },

  /**
   * Creates a new calendar event / proceeding in Firestore
   */
  async createEvent(
    data: Omit<CalendarEvent, 'id'>
  ): Promise<CalendarEvent> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('You must be signed in to schedule an event.');
    }

    if (!data.title || !data.date || !data.time) {
      throw new Error('Title, date, and time are required.');
    }

    // If an event for this case already exists, update it to keep calendar synchronized
    if (data.relatedCaseId) {
      let existing = sessionEventsCache.find(
        (e) => e.relatedCaseId === data.relatedCaseId
      );

      if (!existing) {
        try {
          const q = query(
            collection(db, 'events'),
            where('userId', '==', currentUid),
            where('relatedCaseId', '==', data.relatedCaseId)
          );
          const snap = await getDocs(q);
          if (!snap.empty) {
            const first = snap.docs[0];
            const d = first.data();
            existing = {
              id: first.id,
              userId: d.userId,
              title: d.title,
              time: d.time,
              date: d.date,
              type: d.type,
              relatedCaseId: d.relatedCaseId,
              notes: d.notes,
            };
          }
        } catch {
          // fallback
        }
      }

      if (existing) {
        const existingDocRef = doc(db, 'events', existing.id);
        await updateDoc(existingDocRef, {
          title: data.title.trim(),
          time: data.time.trim(),
          date: data.date,
          type: data.type,
          notes: data.notes || '',
        });
        existing.title = data.title.trim();
        existing.time = data.time.trim();
        existing.date = data.date;
        existing.type = data.type;
        existing.notes = data.notes;

        const cacheIdx = sessionEventsCache.findIndex((e) => e.id === existing!.id);
        if (cacheIdx !== -1) {
          sessionEventsCache[cacheIdx] = existing;
        } else {
          sessionEventsCache = [existing, ...sessionEventsCache];
        }
        return existing;
      }
    }

    const payload = {
      userId: currentUid,
      title: data.title.trim(),
      type: data.type,
      time: data.time.trim(),
      date: data.date,
      relatedCaseId: data.relatedCaseId || '',
      notes: data.notes || '',
      createdAt: serverTimestamp(),
    };

    const docRef = await addDoc(collection(db, 'events'), payload);

    const createdRecord: CalendarEvent = {
      ...payload,
      id: docRef.id,
    };

    sessionEventsCache = [createdRecord, ...sessionEventsCache];
    return createdRecord;
  },

  /**
   * Deletes a calendar event by ID
   */
  async deleteEvent(id: string): Promise<void> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('You must be signed in to delete an event.');
    }

    const docRef = doc(db, 'events', id);
    await deleteDoc(docRef);

    sessionEventsCache = sessionEventsCache.filter((e) => e.id !== id);
  },

  /**
   * Fetches daily agenda for a given date
   */
  async getAgenda(dateStr?: string): Promise<AgendaItem[]> {
    const events = await this.getEvents(dateStr);
    return events.map((e) => ({
      id: e.id,
      time: e.time,
      title: e.title,
      case: e.relatedCaseId || '',
      type: e.type,
    }));
  },

  /**
   * Fetches advocate hearing preparation tasks from Firestore
   */
  async getChecklist(): Promise<HearingTask[]> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      return [...sessionChecklistCache];
    }

    try {
      const q = query(
        collection(db, 'hearing_tasks'),
        where('userId', '==', currentUid)
      );

      const snapshot = await getDocs(q);
      const list: HearingTask[] = [];

      snapshot.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          task: data.task || '',
          done: Boolean(data.done),
        });
      });

      sessionChecklistCache = list;
    } catch (err) {
      console.warn('Firestore tasks fetch error:', err);
    }

    return sessionChecklistCache;
  },

  /**
   * Toggles completion status of a hearing task
   */
  async toggleTask(id: string): Promise<HearingTask> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('You must be signed in to update tasks.');
    }

    const index = sessionChecklistCache.findIndex((t) => t.id === id);
    const newStatus = index !== -1 ? !sessionChecklistCache[index].done : true;

    try {
      const docRef = doc(db, 'hearing_tasks', id);
      await updateDoc(docRef, { done: newStatus });
    } catch (err) {
      console.warn('Firestore task toggle error:', err);
    }

    if (index !== -1) {
      sessionChecklistCache[index].done = newStatus;
      return sessionChecklistCache[index];
    }

    return { id, task: '', done: newStatus };
  },

  /**
   * Adds a new preparation checklist task
   */
  async addTask(taskName: string): Promise<HearingTask> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('You must be signed in to add tasks.');
    }

    const payload = {
      userId: currentUid,
      task: taskName.trim(),
      done: false,
      createdAt: serverTimestamp(),
    };

    const docRef = await addDoc(collection(db, 'hearing_tasks'), payload);

    const newTask: HearingTask = {
      id: docRef.id,
      task: taskName.trim(),
      done: false,
    };

    sessionChecklistCache = [...sessionChecklistCache, newTask];
    return newTask;
  },

  /**
   * Deletes a hearing task from Firestore
   */
  async deleteTask(id: string): Promise<void> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('You must be signed in to delete tasks.');
    }

    const docRef = doc(db, 'hearing_tasks', id);
    await deleteDoc(docRef);

    sessionChecklistCache = sessionChecklistCache.filter((t) => t.id !== id);
  },

  /**
   * Clears in-memory session cache on logout
   */
  clearCache() {
    sessionEventsCache = [];
    sessionChecklistCache = [];
  },

  resetToDefault() {
    sessionEventsCache = [];
    sessionChecklistCache = [];
  },

  /**
   * Test helper to seed test fixtures in unit tests
   */
  setSessionEvents(events: CalendarEvent[]) {
    sessionEventsCache = [...events];
  },
};
