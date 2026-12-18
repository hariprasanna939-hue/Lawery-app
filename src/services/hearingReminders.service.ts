import { Platform } from 'react-native';
import { CaseRecord, HearingReminderPreferences } from '@/types';
import { parseHearingDateToIso } from '@/utils/date';
import { storageService } from './storage';
import { auth, db } from './firebase';
import { doc, updateDoc, serverTimestamp } from 'firebase/firestore';

// Lazy-loaded reference to expo-notifications with robust fallback
let expoNotifications: typeof import('expo-notifications') | null = null;
let isNativeModuleChecked = false;

export function getExpoNotifications(): typeof import('expo-notifications') | null {
  if (isNativeModuleChecked) {
    return expoNotifications;
  }

  try {
    const mod = require('expo-notifications');
    try {
      mod.setNotificationHandler({
        handleNotification: async () => ({
          shouldShowAlert: true,
          shouldPlaySound: true,
          shouldSetBadge: true,
          shouldShowBanner: true,
          shouldShowList: true,
        }),
      });
    } catch {
      // Ignored if handler registration is unavailable in this environment
    }
    expoNotifications = mod;
  } catch {
    expoNotifications = null;
  } finally {
    isNativeModuleChecked = true;
  }

  return expoNotifications;
}

const ANDROID_CHANNEL_ID = 'court_hearings';
const REMINDERS_PREFS_KEY = 'advocatecasehub_hearing_reminder_prefs';

export const DEFAULT_REMINDER_PREFERENCES: HearingReminderPreferences = {
  masterEnabled: true,
  oneDayBefore: true,
  twoHoursBefore: true,
  thirtyMinutesBefore: true,
};

export interface ReminderTriggerInfo {
  type: '1day' | '2hours' | '30mins';
  label: string;
  triggerDate: Date;
  title: string;
  body: string;
}

/**
 * Parses hearing date string and optional time string into a valid local Date object.
 * Returns null if the hearing date cannot be parsed.
 */
export function parseHearingDateTime(hearingDate: string, hearingTime?: string): Date | null {
  const isoDate = parseHearingDateToIso(hearingDate);
  if (!isoDate) {
    return null;
  }

  const [yearStr, monthStr, dayStr] = isoDate.split('-');
  const year = parseInt(yearStr, 10);
  const month = parseInt(monthStr, 10) - 1; // 0-based
  const day = parseInt(dayStr, 10);

  let hours = 10;
  let minutes = 0;

  if (hearingTime && typeof hearingTime === 'string') {
    const trimmedTime = hearingTime.trim();
    // 12-hour format e.g. "10:30 AM", "02:15 PM"
    const match12 = trimmedTime.match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (match12) {
      let h = parseInt(match12[1], 10);
      const m = parseInt(match12[2], 10);
      const meridiem = match12[3]?.toUpperCase();

      if (meridiem === 'PM' && h < 12) h += 12;
      if (meridiem === 'AM' && h === 12) h = 0;

      hours = h;
      minutes = m;
    } else {
      // 24-hour format e.g. "14:30"
      const match24 = trimmedTime.match(/^(\d{1,2}):(\d{2})$/);
      if (match24) {
        hours = parseInt(match24[1], 10);
        minutes = parseInt(match24[2], 10);
      }
    }
  }

  const result = new Date(year, month, day, hours, minutes, 0, 0);
  return isNaN(result.getTime()) ? null : result;
}

export const hearingRemindersService = {
  /**
   * Configures Android notification channel with high priority for courtroom proceedings
   */
  async setupNotificationChannel(): Promise<void> {
    const Notifications = getExpoNotifications();
    if (!Notifications || Platform.OS !== 'android') {
      return;
    }

    try {
      await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
        name: 'Court Hearing Reminders',
        description: 'Crucial notifications for upcoming court hearings and proceedings schedule',
        importance: Notifications.AndroidImportance.MAX,
        vibrationPattern: [0, 250, 250, 250],
        lightColor: '#292531',
        enableVibrate: true,
        showBadge: true,
      });
    } catch (err) {
      console.warn('Could not setup Android notification channel:', err);
    }
  },

  /**
   * Retrieves notification permissions status
   */
  async getPermissionStatus(): Promise<'granted' | 'denied' | 'undetermined'> {
    const Notifications = getExpoNotifications();
    if (!Notifications) {
      return 'undetermined';
    }

    try {
      const { status } = await Notifications.getPermissionsAsync();
      return status;
    } catch {
      return 'undetermined';
    }
  },

  /**
   * Requests system notification permissions with pre-check and channel setup
   */
  async requestPermissions(): Promise<boolean> {
    const Notifications = getExpoNotifications();
    if (!Notifications) {
      return false;
    }

    try {
      await this.setupNotificationChannel();
      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      if (existingStatus === 'granted') {
        return true;
      }

      const { status } = await Notifications.requestPermissionsAsync();
      return status === 'granted';
    } catch (err) {
      console.warn('Error requesting notification permissions:', err);
      return false;
    }
  },

  /**
   * Loads current advocate's reminder preferences from local storage and user profile
   */
  async getReminderPreferences(): Promise<HearingReminderPreferences> {
    try {
      const stored = await storageService.getItem(REMINDERS_PREFS_KEY);
      if (stored) {
        return {
          ...DEFAULT_REMINDER_PREFERENCES,
          ...JSON.parse(stored),
        };
      }
    } catch {
      // Fallback to default
    }
    return { ...DEFAULT_REMINDER_PREFERENCES };
  },

  /**
   * Saves updated reminder preferences and persists them to Cloud Firestore
   */
  async updateReminderPreferences(
    prefs: Partial<HearingReminderPreferences>
  ): Promise<HearingReminderPreferences> {
    const current = await this.getReminderPreferences();
    const updated: HearingReminderPreferences = {
      ...current,
      ...prefs,
    };

    try {
      await storageService.setItem(REMINDERS_PREFS_KEY, JSON.stringify(updated));
    } catch (err) {
      console.warn('Error storing reminder preferences locally:', err);
    }

    const currentUid = auth.currentUser?.uid;
    if (currentUid) {
      try {
        const userDocRef = doc(db, 'users', currentUid);
        await updateDoc(userDocRef, {
          'preferences.hearingReminders': updated.masterEnabled,
          'preferences.reminder1DayBefore': updated.oneDayBefore,
          'preferences.reminder2HoursBefore': updated.twoHoursBefore,
          'preferences.reminder30MinutesBefore': updated.thirtyMinutesBefore,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        console.warn('Firestore preferences update notice:', err);
      }
    }

    return updated;
  },

  /**
   * Computes the scheduled reminder triggers for a case based on hearing date/time and active preferences.
   * Only returns future trigger dates (triggerDate > now).
   */
  computeReminderTriggers(
    caseItem: CaseRecord,
    prefs: HearingReminderPreferences,
    now: Date = new Date()
  ): ReminderTriggerInfo[] {
    if (!prefs.masterEnabled) {
      return [];
    }

    const hearingDateTime = parseHearingDateTime(caseItem.hearing, caseItem.hearingTime);
    if (!hearingDateTime) {
      return [];
    }

    // If the hearing itself is in the past, do not schedule any notifications
    if (hearingDateTime.getTime() <= now.getTime()) {
      return [];
    }

    const hasExplicitTime = Boolean(caseItem.hearingTime && caseItem.hearingTime.trim());
    const courtStr = caseItem.court ? ` before ${caseItem.court}` : '';
    const caseRef = caseItem.number || caseItem.title || 'Legal Proceeding';

    const triggers: ReminderTriggerInfo[] = [];

    // 1. 1 Day Before (24 hours prior)
    if (prefs.oneDayBefore) {
      const triggerDate = new Date(hearingDateTime.getTime() - 24 * 60 * 60 * 1000);
      if (triggerDate.getTime() > now.getTime()) {
        triggers.push({
          type: '1day',
          label: '1 Day Before',
          triggerDate,
          title: 'Upcoming Court Hearing',
          body: hasExplicitTime
            ? `Your hearing for ${caseRef} is tomorrow at ${caseItem.hearingTime}${courtStr}.`
            : `Your hearing for ${caseRef} is scheduled for tomorrow${courtStr}.`,
        });
      }
    }

    // 2. 2 Hours Before (only if explicit hearing time is set)
    if (prefs.twoHoursBefore && hasExplicitTime) {
      const triggerDate = new Date(hearingDateTime.getTime() - 2 * 60 * 60 * 1000);
      if (triggerDate.getTime() > now.getTime()) {
        triggers.push({
          type: '2hours',
          label: '2 Hours Before',
          triggerDate,
          title: 'Upcoming Court Hearing',
          body: `Your hearing for ${caseRef} is in 2 hours at ${caseItem.hearingTime}${courtStr}.`,
        });
      }
    }

    // 3. 30 Minutes Before (only if explicit hearing time is set)
    if (prefs.thirtyMinutesBefore && hasExplicitTime) {
      const triggerDate = new Date(hearingDateTime.getTime() - 30 * 60 * 1000);
      if (triggerDate.getTime() > now.getTime()) {
        triggers.push({
          type: '30mins',
          label: '30 Minutes Before',
          triggerDate,
          title: 'Upcoming Court Hearing',
          body: `Your hearing for ${caseRef} begins in 30 minutes at ${caseItem.hearingTime}${courtStr}.`,
        });
      }
    }

    return triggers;
  },

  /**
   * Cancels all scheduled reminder notifications associated with a specific case ID.
   * Completely idempotent and safe against missing notifications.
   */
  async cancelHearingReminders(caseId: string): Promise<void> {
    if (!caseId) return;

    const Notifications = getExpoNotifications();
    if (!Notifications) return;

    try {
      const scheduled = await Notifications.getAllScheduledNotificationsAsync();
      for (const item of scheduled) {
        const notifData = item.content.data as Record<string, unknown> | undefined;
        if (
          notifData?.caseId === caseId &&
          (notifData?.type === 'hearing_reminder' || notifData?.reminderType)
        ) {
          await Notifications.cancelScheduledNotificationAsync(item.identifier);
        }
      }
    } catch (err) {
      console.warn(`Error canceling notifications for case ${caseId}:`, err);
    }
  },

  /**
   * Schedules court hearing reminders for a case.
   * Automatically cancels existing notifications first to prevent duplicates.
   * Only future reminders are scheduled.
   */
  async scheduleHearingReminders(
    caseItem: CaseRecord,
    options?: { customPreferences?: HearingReminderPreferences; now?: Date }
  ): Promise<string[]> {
    if (!caseItem || !caseItem.id) {
      return [];
    }

    // 1. Always cancel existing reminders for this case to prevent duplicates
    await this.cancelHearingReminders(caseItem.id);

    // If no hearing date or cleared, return empty
    if (
      !caseItem.hearing ||
      caseItem.hearing.trim() === '' ||
      caseItem.hearing.trim().toLowerCase() === 'none'
    ) {
      return [];
    }

    const prefs = options?.customPreferences || (await this.getReminderPreferences());
    if (!prefs.masterEnabled) {
      return [];
    }

    const Notifications = getExpoNotifications();
    if (!Notifications) {
      return [];
    }

    // Verify permission
    const permStatus = await this.getPermissionStatus();
    if (permStatus !== 'granted') {
      // Gracefully exit without crashing or blocking case creation
      return [];
    }

    await this.setupNotificationChannel();

    const triggers = this.computeReminderTriggers(caseItem, prefs, options?.now);
    if (triggers.length === 0) {
      return [];
    }

    const scheduledIds: string[] = [];

    for (const trig of triggers) {
      try {
        const id = await Notifications.scheduleNotificationAsync({
          content: {
            title: trig.title,
            body: trig.body,
            sound: true,
            priority: Notifications.AndroidNotificationPriority?.MAX || 'max',
            data: {
              caseId: caseItem.id,
              caseNumber: caseItem.number,
              court: caseItem.court,
              reminderType: trig.type,
              type: 'hearing_reminder',
              targetRoute: `/(app)/cases/${caseItem.id}`,
            },
            ...(Platform.OS === 'android' ? { channelId: ANDROID_CHANNEL_ID } : {}),
          },
          trigger: {
            type: Notifications.SchedulableTriggerInputTypes?.DATE || 'date',
            date: trig.triggerDate,
          } as any,
        });
        scheduledIds.push(id);
      } catch (err) {
        console.warn(`Error scheduling ${trig.type} reminder for case ${caseItem.id}:`, err);
      }
    }

    // Associate scheduled notification identifiers on Firestore case doc if signed in
    const currentUid = caseItem.userId || auth.currentUser?.uid;
    if (currentUid && scheduledIds.length > 0) {
      try {
        const caseRef = doc(db, 'cases', caseItem.id);
        await updateDoc(caseRef, {
          scheduledReminderIds: scheduledIds,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        // Non-blocking firestore update
        console.warn('Notice updating scheduledReminderIds on case:', err);
      }
    }

    return scheduledIds;
  },

  /**
   * Resynchronizes reminders for a list of active cases
   */
  async resyncAllCaseReminders(
    cases: CaseRecord[],
    prefs?: HearingReminderPreferences
  ): Promise<number> {
    const effectivePrefs = prefs || (await this.getReminderPreferences());
    let totalScheduled = 0;

    for (const c of cases) {
      if (c.status === 'archived' || c.status === 'disposed') {
        await this.cancelHearingReminders(c.id);
        continue;
      }
      const ids = await this.scheduleHearingReminders(c, { customPreferences: effectivePrefs });
      totalScheduled += ids.length;
    }

    return totalScheduled;
  },

  /**
   * Sets up notification response listeners for handling taps in foreground, background, or cold start.
   * Navigates safely to /(app)/cases/[caseId] when a hearing reminder is tapped.
   */
  setupNotificationNavigation(navigate: (route: string) => void): () => void {
    const Notifications = getExpoNotifications();
    if (!Notifications) {
      return () => {};
    }

    // 1. Cold start / terminated state: check if app was launched via notification tap
    try {
      Notifications.getLastNotificationResponseAsync?.().then((response) => {
        if (response?.notification) {
          const data = response.notification.request.content.data as Record<string, unknown> | undefined;
          if (data?.caseId && typeof data.caseId === 'string') {
            navigate(`/(app)/cases/${data.caseId}`);
          }
        }
      });
    } catch {
      // Ignored if cold start hook not supported
    }

    // 2. Foreground / background tap listener
    let subscription: { remove: () => void } | null = null;
    try {
      subscription = Notifications.addNotificationResponseReceivedListener((response) => {
        const data = response.notification.request.content.data as Record<string, unknown> | undefined;
        if (data?.caseId && typeof data.caseId === 'string') {
          navigate(`/(app)/cases/${data.caseId}`);
        }
      });
    } catch (err) {
      console.warn('Error setting up notification response listener:', err);
    }

    return () => {
      if (subscription?.remove) {
        subscription.remove();
      }
    };
  },
};
