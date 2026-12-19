import { collection, getDocs, limit, orderBy, query, where } from 'firebase/firestore';
import { auth, db } from './firebase';
import { WhatsAppMessageLog } from '@/types';

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required to view messages.');
  return uid;
}

export const communicationService = {
  async getWhatsAppLogs(): Promise<WhatsAppMessageLog[]> {
    const uid = requireUid();
    const logs: WhatsAppMessageLog[] = [];

    try {
      const outQuery = query(
        collection(db, 'whatsappMessages'),
        where('userId', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(50)
      );
      const outSnap = await getDocs(outQuery);
      for (const d of outSnap.docs) {
        const data = d.data() as Record<string, unknown>;
        logs.push({
          id: d.id,
          direction: 'outgoing',
          recipientPhone: data.to ? String(data.to) : undefined,
          clientId: data.clientId ? String(data.clientId) : undefined,
          clientName: data.clientName ? String(data.clientName) : undefined,
          caseId: data.caseId ? String(data.caseId) : undefined,
          caseNumber: data.caseNumber ? String(data.caseNumber) : undefined,
          templateName: data.templateName ? String(data.templateName) : undefined,
          body: String(data.body || data.templateName || 'WhatsApp reminder dispatched'),
          status: (data.status as WhatsAppMessageLog['status']) || 'accepted',
          errorMessage: data.errorMessage ? String(data.errorMessage) : undefined,
          timestamp: String(data.updatedAt || data.createdAt || ''),
        });
      }
    } catch {
      // Collection or composite index may not exist yet; fail gracefully
    }

    try {
      const inQuery = query(
        collection(db, 'whatsappInbox'),
        where('lawyerId', '==', uid),
        orderBy('receivedAt', 'desc'),
        limit(50)
      );
      const inSnap = await getDocs(inQuery);
      for (const d of inSnap.docs) {
        const data = d.data() as Record<string, unknown>;
        logs.push({
          id: d.id,
          direction: 'incoming',
          senderPhone: data.from ? String(data.from) : undefined,
          clientId: data.clientId ? String(data.clientId) : undefined,
          clientName: data.clientName ? String(data.clientName) : undefined,
          body: String(data.text || data.body || 'Incoming WhatsApp message'),
          status: 'received',
          timestamp: String(data.receivedAt || data.createdAt || ''),
        });
      }
    } catch {
      // Fail gracefully if inbox has no indexed items yet
    }

    return logs.sort((a, b) => b.timestamp.localeCompare(a.timestamp));
  },
};
