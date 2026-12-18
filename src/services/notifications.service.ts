import {
  collection,
  doc,
  getDocs,
  updateDoc,
  query,
  where,
} from 'firebase/firestore';
import { db, auth } from './firebase';
import { storageService } from './storage';
import { Platform } from 'react-native';
import { NotificationRecord } from '@/types';

// Lazy-loaded reference to expo-notifications with graceful fallback for Expo Go on Android
let expoNotifications: typeof import('expo-notifications') | null = null;
let isNativeModuleChecked = false;

function getExpoNotifications(): typeof import('expo-notifications') | null {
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
      // Ignored if foreground handler registration is unavailable in this environment
    }
    expoNotifications = mod;
  } catch {
    expoNotifications = null;
  } finally {
    isNativeModuleChecked = true;
  }

  return expoNotifications;
}

const PUSH_TOKEN_STORAGE_KEY = 'advocatecasehub_push_token';

// In-memory cache scoped strictly to current session; cleared on logout
let sessionNotificationsCache: NotificationRecord[] = [];

export interface NotificationPayload {
  caseId?: string;
  url?: string;
  type?: 'hearing' | 'bench_change' | 'client' | 'system';
}

export const notificationsService = {
  /**
   * Requests system push notification permissions and retrieves token
   */
  async registerForPushNotifications(): Promise<string | null> {
    try {
      const Notifications = getExpoNotifications();
      if (!Notifications) {
        return null;
      }

      const { status: existingStatus } = await Notifications.getPermissionsAsync();
      let finalStatus = existingStatus;

      if (existingStatus !== 'granted') {
        const { status } = await Notifications.requestPermissionsAsync();
        finalStatus = status;
      }

      if (finalStatus !== 'granted') {
        return null;
      }

      // Android requires high-importance notification channel for court proceedings
      if (Platform.OS === 'android') {
        await Notifications.setNotificationChannelAsync('court_proceedings', {
          name: 'Court Proceedings & Hearings',
          importance: Notifications.AndroidImportance.MAX,
          vibrationPattern: [0, 250, 250, 250],
          lightColor: '#292531',
        });
      }

      const tokenData = await Notifications.getExpoPushTokenAsync();
      const token = tokenData.data;

      // Securely store token locally
      await storageService.setItem(PUSH_TOKEN_STORAGE_KEY, token);

      return token;
    } catch {
      return null;
    }
  },

  /**
   * Retrieves the locally registered push token
   */
  async getStoredPushToken(): Promise<string | null> {
    try {
      return await storageService.getItem(PUSH_TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  },

  /**
   * Cleans up token and local notifications upon logout
   */
  async unregisterOnLogout(): Promise<void> {
    try {
      await storageService.deleteItem(PUSH_TOKEN_STORAGE_KEY);
      const Notifications = getExpoNotifications();
      if (Notifications) {
        await Notifications.cancelAllScheduledNotificationsAsync();
      }
    } catch {
      // Non-blocking cleanup
    }
  },

  /**
   * Sanitizes notification text to guarantee confidential details are NEVER exposed
   */
  sanitizeNotification(caseNumber: string, courtName: string, eventDate: string): string {
    return `Matter ${caseNumber} is listed before ${courtName} on ${eventDate}. Check portfolio dossier for proceedings schedule.`;
  },

  /**
   * Parses deep-link target from push notification response
   */
  parseDeepLink(data?: Record<string, unknown>): string {
    if (!data) return '/(app)/(tabs)/index';
    if (data.caseId) {
      return `/(app)/cases/${data.caseId}`;
    }
    if (data.type === 'hearing') {
      return '/(app)/(tabs)/calendar';
    }
    if (data.type === 'bench_change') {
      return '/(app)/cause-list';
    }
    return '/(app)/(tabs)/index';
  },

  /**
   * Fetches real notification feed for the advocate from Firestore
   */
  async getNotifications(): Promise<NotificationRecord[]> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      return [];
    }

    try {
      const q = query(
        collection(db, 'notifications'),
        where('userId', '==', currentUid)
      );

      const snapshot = await getDocs(q);
      const list: NotificationRecord[] = [];

      snapshot.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          userId: data.userId || currentUid,
          title: data.title || '',
          message: data.message || '',
          time: data.time || 'Recent',
          type: data.type || 'system',
          isRead: Boolean(data.isRead),
        });
      });

      if (list.length > 0) {
        sessionNotificationsCache = list;
      }
    } catch (err) {
      console.warn('Firestore notifications fetch error:', err);
      return sessionNotificationsCache;
    }

    return sessionNotificationsCache;
  },

  /**
   * Marks a notification as read
   */
  async markAsRead(id: string): Promise<void> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) return;

    try {
      const docRef = doc(db, 'notifications', id);
      await updateDoc(docRef, { isRead: true });
    } catch (err) {
      console.warn('Error updating notification in Firestore:', err);
    }

    sessionNotificationsCache = sessionNotificationsCache.map((n) =>
      n.id === id ? { ...n, isRead: true } : n
    );
  },

  /**
   * Marks all notifications as read
   */
  async markAllAsRead(): Promise<void> {
    sessionNotificationsCache = sessionNotificationsCache.map((n) => ({ ...n, isRead: true }));
  },

  /**
   * Clears in-memory session cache on logout
   */
  clearCache() {
    sessionNotificationsCache = [];
  },

  resetToDefault() {
    sessionNotificationsCache = [];
  },

  /**
   * Test helper to seed test fixtures in unit tests
   */
  setSessionNotifications(notifs: NotificationRecord[]) {
    sessionNotificationsCache = [...notifs];
  },
};
