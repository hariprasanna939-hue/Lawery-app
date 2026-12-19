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
import { FeeRecord, FeeStatus } from '@/types';

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Authentication required to manage fees.');
  return uid;
}

function computeStatus(
  totalAmount: number,
  paidAmount: number,
  dueDate: string
): FeeStatus {
  if (paidAmount >= totalAmount && totalAmount > 0) return 'paid';
  if (dueDate) {
    const due = new Date(`${dueDate}T23:59:59`);
    if (!Number.isNaN(due.getTime()) && due.getTime() < Date.now()) {
      return 'overdue';
    }
  }
  if (paidAmount > 0) return 'partial';
  return 'pending';
}

function mapFeeDoc(id: string, data: Record<string, unknown>): FeeRecord {
  const totalAmount = Number(data.totalAmount || 0);
  const paidAmount = Number(data.paidAmount || 0);
  const dueDate = String(data.dueDate || '');
  const status = (data.status as FeeStatus) || computeStatus(totalAmount, paidAmount, dueDate);

  return {
    id,
    userId: String(data.userId || ''),
    caseId: data.caseId ? String(data.caseId) : undefined,
    caseNumber: data.caseNumber ? String(data.caseNumber) : undefined,
    clientId: data.clientId ? String(data.clientId) : undefined,
    clientName: String(data.clientName || 'Client'),
    title: String(data.title || 'Legal Fee'),
    totalAmount,
    paidAmount,
    status: computeStatus(totalAmount, paidAmount, dueDate) === 'overdue' && status !== 'paid'
      ? 'overdue'
      : status,
    dueDate,
    paidDate: data.paidDate ? String(data.paidDate) : undefined,
    receiptNumber: data.receiptNumber ? String(data.receiptNumber) : undefined,
    notes: data.notes ? String(data.notes) : undefined,
    createdAt: String(data.createdAt || ''),
  };
}

export const feesService = {
  async getFees(): Promise<FeeRecord[]> {
    const uid = requireUid();
    const q = query(collection(db, 'fees'), where('userId', '==', uid));
    const snap = await getDocs(q);
    return snap.docs
      .map((d) => mapFeeDoc(d.id, d.data() as Record<string, unknown>))
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
  },

  async getFeesByCase(caseId: string): Promise<FeeRecord[]> {
    const all = await this.getFees();
    return all.filter((f) => f.caseId === caseId);
  },

  async getFeesByClient(clientId: string): Promise<FeeRecord[]> {
    const all = await this.getFees();
    return all.filter((f) => f.clientId === clientId);
  },

  async createFee(input: {
    title: string;
    clientName: string;
    clientId?: string;
    caseId?: string;
    caseNumber?: string;
    totalAmount: number;
    paidAmount?: number;
    dueDate: string;
    notes?: string;
  }): Promise<FeeRecord> {
    const uid = requireUid();
    const paidAmount = Math.max(0, Number(input.paidAmount || 0));
    const totalAmount = Math.max(0, Number(input.totalAmount));
    const status = computeStatus(totalAmount, paidAmount, input.dueDate);
    const createdAt = new Date().toISOString();
    const receiptNumber =
      paidAmount > 0
        ? `RCP-${Date.now().toString().slice(-6)}`
        : undefined;

    const payload = {
      userId: uid,
      createdBy: uid,
      title: input.title.trim(),
      clientName: input.clientName.trim(),
      clientId: input.clientId || '',
      caseId: input.caseId || '',
      caseNumber: input.caseNumber || '',
      totalAmount,
      paidAmount,
      status,
      dueDate: input.dueDate,
      paidDate: paidAmount > 0 ? createdAt.slice(0, 10) : '',
      receiptNumber: receiptNumber || '',
      notes: input.notes?.trim() || '',
      createdAt,
    };

    const docRef = await addDoc(collection(db, 'fees'), payload);
    return mapFeeDoc(docRef.id, payload);
  },

  async recordPayment(
    fee: FeeRecord,
    additionalPaid: number
  ): Promise<FeeRecord> {
    requireUid();
    const nextPaid = Math.min(
      fee.totalAmount,
      Math.max(0, fee.paidAmount + additionalPaid)
    );
    const nextStatus = computeStatus(fee.totalAmount, nextPaid, fee.dueDate);
    const paidDate = new Date().toISOString().slice(0, 10);
    const receiptNumber =
      fee.receiptNumber || `RCP-${Date.now().toString().slice(-6)}`;

    await updateDoc(doc(db, 'fees', fee.id), {
      paidAmount: nextPaid,
      status: nextStatus,
      paidDate,
      receiptNumber,
    });

    return {
      ...fee,
      paidAmount: nextPaid,
      status: nextStatus,
      paidDate,
      receiptNumber,
    };
  },

  async deleteFee(feeId: string): Promise<void> {
    requireUid();
    await deleteDoc(doc(db, 'fees', feeId));
  },
};
