import {
  collection,
  addDoc,
  getDocs,
  query,
  where,
  limit,
  serverTimestamp,
} from 'firebase/firestore';
import { db, auth } from './firebase';

export interface ActivityRecord {
  id?: string;
  userId: string;
  actorName: string;
  actionType: 'case_created' | 'hearing_scheduled' | 'document_uploaded' | 'client_added' | 'status_updated';
  description: string;
  entityType: 'case' | 'client' | 'document' | 'event';
  icon: 'briefcase' | 'check' | 'users' | 'trending';
  createdAt?: unknown;
}

let sessionActivitiesCache: ActivityRecord[] = [];

export const activitiesService = {
  /**
   * Logs a new activity in Firestore
   */
  async logActivity(
    activity: Omit<ActivityRecord, 'id' | 'userId' | 'createdAt'>
  ): Promise<void> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) return;

    const payload = {
      ...activity,
      userId: currentUid,
      createdAt: serverTimestamp(),
    };

    try {
      const docRef = await addDoc(collection(db, 'caseActivities'), payload);
      sessionActivitiesCache = [{ id: docRef.id, ...payload }, ...sessionActivitiesCache];
    } catch (err) {
      console.warn('Could not persist activity log:', err);
    }
  },

  /**
   * Fetches recent activities for the current user from Firestore
   */
  async getRecentActivities(maxCount = 10): Promise<ActivityRecord[]> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      return [];
    }

    try {
      const q = query(
        collection(db, 'caseActivities'),
        where('userId', '==', currentUid),
        limit(maxCount)
      );

      const snap = await getDocs(q);
      const list: ActivityRecord[] = [];

      snap.forEach((d) => {
        const data = d.data();
        list.push({
          id: d.id,
          userId: data.userId || currentUid,
          actorName: data.actorName || 'Advocate',
          actionType: data.actionType || 'case_created',
          description: data.description || '',
          entityType: data.entityType || 'case',
          icon: data.icon || 'briefcase',
        });
      });

      if (list.length > 0) {
        sessionActivitiesCache = list;
      }
    } catch (err) {
      console.warn('Could not fetch activities from Firestore:', err);
      return sessionActivitiesCache;
    }

    return sessionActivitiesCache;
  },

  clearCache() {
    sessionActivitiesCache = [];
  },
};
