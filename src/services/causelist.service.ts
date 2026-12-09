import {
  collection,
  doc,
  getDocs,
  addDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from './firebase';
import { CauseListingRecord } from '@/types';

// In-memory cache scoped strictly to current session; cleared on logout
let sessionListingsCache: CauseListingRecord[] = [];

export const causeListService = {
  /**
   * Fetches real cause list records matching the authenticated advocate's proceedings
   */
  async getListings(filters?: {
    court?: string;
    searchQuery?: string;
    date?: string;
  }): Promise<CauseListingRecord[]> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      return [];
    }

    try {
      const q = query(
        collection(db, 'cause_listings'),
        where('userId', '==', currentUid)
      );

      const snapshot = await getDocs(q);
      const list: CauseListingRecord[] = [];

      snapshot.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          userId: data.userId || currentUid,
          caseNumber: data.caseNumber || '',
          court: data.court || '',
          parties: data.parties || { petitioner: '', respondent: '' },
          courtHall: data.courtHall || '',
          hallDetail: data.hallDetail,
          item: data.item || '',
          bench: data.bench || '',
          status: data.status || 'LISTED',
          date: data.date,
        });
      });

      sessionListingsCache = list;
    } catch (err) {
      console.warn('Firestore cause list fetch error:', err);
      return sessionListingsCache;
    }

    let result = [...sessionListingsCache];

    if (filters?.court && filters.court !== 'all') {
      const c = filters.court.toLowerCase();
      result = result.filter((l) => l.court.toLowerCase().includes(c));
    }

    if (filters?.searchQuery && filters.searchQuery.trim()) {
      const q = filters.searchQuery.toLowerCase().trim();
      result = result.filter(
        (l) =>
          l.caseNumber.toLowerCase().includes(q) ||
          l.parties.petitioner.toLowerCase().includes(q) ||
          l.parties.respondent.toLowerCase().includes(q)
      );
    }

    if (filters?.date) {
      result = result.filter((l) => l.date === filters.date);
    }

    return result;
  },

  /**
   * Adds a verified cause listing to Firestore
   */
  async createListing(
    listing: Omit<CauseListingRecord, 'id' | 'userId'>
  ): Promise<CauseListingRecord> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('You must be signed in to add cause listings.');
    }

    const payload = {
      ...listing,
      userId: currentUid,
      createdAt: serverTimestamp(),
    };

    const docRef = await addDoc(collection(db, 'cause_listings'), payload);

    const createdRecord: CauseListingRecord = {
      ...listing,
      userId: currentUid,
      id: docRef.id,
    };

    sessionListingsCache = [createdRecord, ...sessionListingsCache];
    return createdRecord;
  },

  /**
   * Deletes a cause listing from Firestore
   */
  async deleteListing(id: string): Promise<void> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('You must be signed in to delete cause listings.');
    }

    const docRef = doc(db, 'cause_listings', id);
    await deleteDoc(docRef);

    sessionListingsCache = sessionListingsCache.filter((l) => l.id !== id);
  },

  /**
   * Synchronizes daily cause list for the advocate's active cases
   */
  async syncNow(): Promise<{ matchesCount: number; lastSyncTime: string }> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      return { matchesCount: 0, lastSyncTime: '--:--' };
    }

    // Refresh listings from database
    const listings = await this.getListings();

    return {
      matchesCount: listings.length,
      lastSyncTime: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
  },

  /**
   * Clears in-memory session cache on logout
   */
  clearCache() {
    sessionListingsCache = [];
  },

  resetToDefault() {
    sessionListingsCache = [];
  },

  /**
   * Test helper to seed test fixtures in unit tests
   */
  setSessionListings(listings: CauseListingRecord[]) {
    sessionListingsCache = [...listings];
  },
};
