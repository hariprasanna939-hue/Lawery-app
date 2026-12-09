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
