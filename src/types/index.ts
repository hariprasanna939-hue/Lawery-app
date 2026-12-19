/**
 * Domain types for AdvocateCaseHub Mobile Application
 */

export interface HearingReminderPreferences {
  masterEnabled: boolean;
  oneDayBefore: boolean;
  twoHoursBefore: boolean;
  thirtyMinutesBefore: boolean;
}

export interface UserProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  role: 'partner' | 'associate' | 'paralegal';
  firm: string;
  avatarUrl?: string;
  preferences: {
    hearingReminders: boolean;
    reminder1DayBefore?: boolean;
    reminder2HoursBefore?: boolean;
    reminder30MinutesBefore?: boolean;
    causeListUpdates: boolean;
    benchChanges: boolean;
    clientMessages: boolean;
    documentUploads: boolean;
    weeklyDigest: boolean;
    biometricsEnabled?: boolean;
  };
  subscription: {
    plan: 'starter' | 'pro' | 'premium';
    status: 'active' | 'past_due' | 'canceled';
    validUntil: string;
    storageUsedBytes: number;
    storageLimitBytes: number;
  };
}

export interface AuthSession {
  token: string;
  refreshToken?: string;
  user: UserProfile;
}

export interface CaseRecord {
  id: string;
  userId?: string;
  number: string;
  title: string;
  type: string;
  court: string;
  judge: string;
  judgeInit: string;
  hearing: string;
  hearingTime?: string;
  urgent?: boolean;
  parties?: {
    petitioner: string;
    respondent: string;
  };
  stage?: string;
  priority?: 'Regular' | 'High' | 'Urgent';
  status?: 'active' | 'pending' | 'disposed' | 'archived' | string;
  scheduledReminderIds?: string[];
  personalNotes?: string;
  notes?: string;
  clientId?: string;
  clientName?: string;
  clientPhone?: string;
  cnrNumber?: string;
  courtHall?: string;
  advocateName?: string;
  source?: 'manual' | 'ecourts' | 'bulk_import';
  lastSyncedAt?: string;
}

export interface CaseDiaryEntry {
  id: string;
  caseId: string;
  userId?: string;
  date: string;
  stage: string;
  purpose: string;
  business: string;
  judge?: string;
  nextHearingDate?: string;
  adjourned?: boolean;
  notes?: string;
  source?: 'manual' | 'ecourts';
  createdAt: string;
}

export type FeeStatus = 'paid' | 'partial' | 'pending' | 'overdue';

export interface FeeRecord {
  id: string;
  userId?: string;
  caseId?: string;
  caseNumber?: string;
  clientId?: string;
  clientName: string;
  title: string;
  totalAmount: number;
  paidAmount: number;
  status: FeeStatus;
  dueDate: string;
  paidDate?: string;
  receiptNumber?: string;
  notes?: string;
  createdAt: string;
}

export type DraftCategory =
  | 'Interlocutory Application'
  | 'Affidavit'
  | 'Notice'
  | 'Petition'
  | 'Written Statement'
  | 'Application'
  | 'Other';

export interface LegalDraftRecord {
  id: string;
  userId?: string;
  caseId?: string;
  caseNumber?: string;
  title: string;
  category: DraftCategory;
  content: string;
  status: 'draft' | 'reviewed' | 'finalized';
  createdAt: string;
  updatedAt: string;
}

export interface WhatsAppMessageLog {
  id: string;
  direction: 'outgoing' | 'incoming';
  recipientPhone?: string;
  senderPhone?: string;
  clientId?: string;
  clientName?: string;
  caseId?: string;
  caseNumber?: string;
  templateName?: string;
  body: string;
  status: 'accepted' | 'sent' | 'delivered' | 'read' | 'failed' | 'received';
  errorMessage?: string;
  timestamp: string;
}

export interface ECourtsLookupResult {
  status: 'found' | 'pending_integration' | 'not_found' | 'error';
  source: string;
  lastSyncedAt: string;
  message: string;
  data?: {
    cnrNumber?: string;
    caseNumber?: string;
    title?: string;
    court?: string;
    judge?: string;
    stage?: string;
    nextHearingDate?: string;
    parties?: {
      petitioner: string;
      respondent: string;
    };
    orders?: { date: string; title: string; url?: string }[];
  };
}

export interface BulkImportRow {
  rowNumber: number;
  number: string;
  title: string;
  type: string;
  court: string;
  judge: string;
  hearing: string;
  cnrNumber?: string;
  petitioner?: string;
  respondent?: string;
  priority?: 'Regular' | 'High' | 'Urgent';
  errors: string[];
  isDuplicate: boolean;
}

export interface ClientRecord {
  id: string;
  userId?: string;
  name: string;
  email: string;
  phone: string;
  cases: number;
  tags: string[];
  revenue: string;
  lastDate: string;
  status: 'Active' | 'Lead' | 'Inactive';
  type?: 'individual' | 'corporate' | 'government';
}

export interface CalendarEvent {
  id: string;
  userId?: string;
  title: string;
  type: 'hearing' | 'meeting' | 'deadline';
  time: string;
  date: string;
  relatedCaseId?: string;
  caseId?: string;
  caseNumber?: string;
  court?: string;
  judge?: string;
  notes?: string;
  scheduledReminderIds?: string[];
  personalNotes?: string;
}

export interface CauseListingRecord {
  id: string;
  userId?: string;
  caseNumber: string;
  court: string;
  parties: {
    petitioner: string;
    respondent: string;
  };
  courtHall: string;
  hallDetail?: string;
  item: string;
  bench: string;
  status: 'LISTED' | 'BENCH CHANGED' | 'DISPOSED' | string;
  date?: string;
}

export type DocumentVerificationStatus = 'Verified' | 'Needs rectification' | 'Not reviewed';

export interface DocumentRecord {
  id: string;
  userId?: string;
  name: string;
  type: 'PDF' | 'DOCX' | 'JPG' | 'PNG' | string;
  case: string;
  caseId?: string;
  client: string;
  size: string;
  date: string;
  category: string;
  fileUri?: string;
  storagePath?: string;
  verificationStatus?: DocumentVerificationStatus;
}

export interface NotificationRecord {
  id: string;
  userId?: string;
  title: string;
  message: string;
  time: string;
  type: 'hearing' | 'bench_change' | 'client' | 'system';
  isRead: boolean;
}

export interface StatMetric {
  title: string;
  value: string;
  trend?: string;
  trendType?: 'positive' | 'negative' | 'neutral';
  description?: string;
}
