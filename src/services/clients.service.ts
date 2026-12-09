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
import { ClientRecord } from '@/types';

// In-memory cache scoped strictly to current session; cleared on logout
let sessionClientsCache: ClientRecord[] = [];

export function normalizePhoneDigits(phone: string): string {
  return (phone || '').replace(/\D/g, '');
}

export const clientsService = {
  /**
   * Fetches clients owned by the authenticated advocate from Firestore
   */
  async getClients(filter?: string, search?: string): Promise<ClientRecord[]> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      return [];
    }

    try {
      const q = query(
        collection(db, 'clients'),
        where('userId', '==', currentUid)
      );

      const snapshot = await getDocs(q);
      const list: ClientRecord[] = [];

      snapshot.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          userId: data.userId || currentUid,
          name: data.name || '',
          email: data.email || '',
          phone: data.phone || '',
          cases: data.cases || 0,
          tags: data.tags || [],
          revenue: data.revenue || '$0.00',
          lastDate: data.lastDate || 'Recent',
          status: data.status || 'Active',
          type: data.type || 'individual',
        });
      });

      sessionClientsCache = list;
    } catch (err) {
      console.warn('Firestore clients fetch error:', err);
      return sessionClientsCache;
    }

    let list = [...sessionClientsCache];
    if (filter && filter !== 'All Clients') {
      if (filter === 'Active') list = list.filter((c) => c.status === 'Active');
      if (filter === 'Leads') list = list.filter((c) => c.status === 'Lead');
      if (filter === 'Corporate') list = list.filter((c) => c.tags.includes('CORPORATE'));
    }

    if (search && search.trim()) {
      const q = search.toLowerCase().trim();
      const qDigits = normalizePhoneDigits(search);
      list = list.filter(
        (c) =>
          c.name.toLowerCase().includes(q) ||
          c.email.toLowerCase().includes(q) ||
          c.phone.toLowerCase().includes(q) ||
          (qDigits.length >= 3 && normalizePhoneDigits(c.phone).includes(qDigits))
      );
    }

    return list;
  },

  /**
   * Checks whether an existing client owned by the current advocate
   * already has a matching email or phone number.
   */
  async findDuplicateClient(email?: string, phone?: string): Promise<ClientRecord | undefined> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) return undefined;

    const existingClients = await this.getClients();
    const normEmail = (email || '').trim().toLowerCase();
    const normPhone = normalizePhoneDigits(phone || '');
    const last10Phone = normPhone.length >= 10 ? normPhone.slice(-10) : normPhone;

    return existingClients.find((c) => {
      if (c.userId && c.userId !== currentUid) return false;
      const clientEmail = (c.email || '').trim().toLowerCase();
      if (normEmail && clientEmail && clientEmail === normEmail) {
        return true;
      }
      const clientPhone = normalizePhoneDigits(c.phone || '');
      if (normPhone.length >= 7 && clientPhone.length >= 7) {
        const clientLast10 = clientPhone.length >= 10 ? clientPhone.slice(-10) : clientPhone;
        if (clientPhone === normPhone || (last10Phone.length >= 7 && clientLast10 === last10Phone)) {
          return true;
        }
      }
      return false;
    });
  },

  /**
   * Fetches single client record by ID
   */
  async getClientById(id: string): Promise<ClientRecord | undefined> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) return undefined;

    const cached = sessionClientsCache.find((c) => c.id === id && (!c.userId || c.userId === currentUid));
    if (cached) return cached;

    try {
      const docRef = doc(db, 'clients', id);
      const snapshot = await getDoc(docRef);

      if (snapshot.exists()) {
        const data = snapshot.data();
        if (data.userId === currentUid) {
          return {
            id: snapshot.id,
            userId: data.userId,
            name: data.name || '',
            email: data.email || '',
            phone: data.phone || '',
            cases: data.cases || 0,
            tags: data.tags || [],
            revenue: data.revenue || '$0.00',
            lastDate: data.lastDate || 'Recent',
            status: data.status || 'Active',
            type: data.type || 'individual',
          };
        }
      }
    } catch (err) {
      console.warn('Firestore client lookup error:', err);
    }

    return undefined;
  },

  /**
   * Creates a new client record in Firestore owned by current advocate
   */
  async createClient(data: {
    firstName: string;
    lastName: string;
    email: string;
    phone: string;
    clientType: string;
    status: 'Active' | 'Lead' | 'Inactive';
    tags?: string[];
  }): Promise<ClientRecord> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('You must be signed in to add a client.');
    }

    if (!data.firstName || !data.lastName || !data.email || !data.phone) {
      throw new Error('First name, last name, email, and phone are required.');
    }

    const existingDuplicate = await this.findDuplicateClient(data.email, data.phone);
    if (existingDuplicate) {
      throw new Error(
        `A client with this phone number or email already exists (${existingDuplicate.name}).`
      );
    }

    const baseTypeTag = (data.clientType || 'individual').toUpperCase();
    const extraTags = Array.isArray(data.tags)
      ? data.tags.map((t) => t.trim().toUpperCase()).filter(Boolean)
      : [];
    const tags = Array.from(new Set([baseTypeTag, ...extraTags]));

    const payload = {
      userId: currentUid,
      name: `${data.firstName.trim()} ${data.lastName.trim()}`,
      email: data.email.trim(),
      phone: data.phone.trim(),
      cases: 0,
      tags,
      revenue: '$0.00',
      lastDate: 'Recent',
      status: data.status,
      type: data.clientType.toLowerCase() as 'individual' | 'corporate' | 'government',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const docRef = await addDoc(collection(db, 'clients'), payload);

    const createdRecord: ClientRecord = {
      ...payload,
      id: docRef.id,
    };

    sessionClientsCache = [createdRecord, ...sessionClientsCache];
    return createdRecord;
  },

  /**
   * Updates an existing client record in Firestore
   */
  async updateClient(id: string, updates: Partial<ClientRecord>): Promise<ClientRecord> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('You must be signed in to update a client.');
    }

    const docRef = doc(db, 'clients', id);
    await updateDoc(docRef, {
      ...updates,
      updatedAt: serverTimestamp(),
    });

    const index = sessionClientsCache.findIndex((c) => c.id === id);
    if (index !== -1) {
      sessionClientsCache[index] = { ...sessionClientsCache[index], ...updates };
      return sessionClientsCache[index];
    }

    const fresh = await this.getClientById(id);
    if (!fresh) {
      throw new Error('Client not found');
    }
    return fresh;
  },

  /**
   * Deletes a client record from Firestore
   */
  async deleteClient(id: string): Promise<void> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('You must be signed in to delete a client.');
    }

    const docRef = doc(db, 'clients', id);
    await deleteDoc(docRef);

    sessionClientsCache = sessionClientsCache.filter((c) => c.id !== id);
  },

  /**
   * Clears in-memory session cache on logout
   */
  clearCache() {
    sessionClientsCache = [];
  },

  resetToDefault() {
    sessionClientsCache = [];
  },

  /**
   * Test helper to seed test fixtures in unit tests
   */
  setSessionClients(clients: ClientRecord[]) {
    sessionClientsCache = [...clients];
  },
};
