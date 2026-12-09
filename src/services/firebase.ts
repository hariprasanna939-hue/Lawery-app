import { initializeApp, getApps, getApp, FirebaseApp } from 'firebase/app';
import { getFirestore } from 'firebase/firestore';
import {
  getAuth,
  initializeAuth,
  Auth,
} from 'firebase/auth';
import * as FirebaseAuth from 'firebase/auth';
import { getStorage } from 'firebase/storage';
import { Platform } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';

const extra = Constants.expoConfig?.extra || {};

export const firebaseConfig = {
  apiKey: extra.firebaseApiKey || process.env.EXPO_PUBLIC_FIREBASE_API_KEY || 'AIzaSyBQmGvvuzf2HzkQxkKP67dTVQT87DjM8KI',
  authDomain: extra.firebaseAuthDomain || process.env.EXPO_PUBLIC_FIREBASE_AUTH_DOMAIN || 'advocatecase-614f9.firebaseapp.com',
  projectId: extra.firebaseProjectId || process.env.EXPO_PUBLIC_FIREBASE_PROJECT_ID || 'advocatecase-614f9',
  storageBucket: extra.firebaseStorageBucket || process.env.EXPO_PUBLIC_FIREBASE_STORAGE_BUCKET || 'advocatecase-614f9.firebasestorage.app',
  messagingSenderId: extra.firebaseMessagingSenderId || process.env.EXPO_PUBLIC_FIREBASE_MESSAGING_SENDER_ID || '1013234957592',
  appId: extra.firebaseAppId || process.env.EXPO_PUBLIC_FIREBASE_APP_ID || '1:1013234957592:android:59e89c64d70e06da21326d',
};

// Initialize Firebase App only once
export const app: FirebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);

/**
 * Initializes Firebase Authentication safely across native and web platforms.
 * Uses AsyncStorage with getReactNativePersistence on native platforms,
 * and standard browser persistence on web without double initialization.
 */
function initAuth(firebaseApp: FirebaseApp): Auth {
  // Check if getReactNativePersistence is exported by the runtime bundle
  const getPersistence = (FirebaseAuth as Record<string, unknown>).getReactNativePersistence as
    | ((storage: typeof AsyncStorage) => unknown)
    | undefined;

  if (Platform.OS !== 'web' && typeof getPersistence === 'function') {
    try {
      return initializeAuth(firebaseApp, {
        persistence: getPersistence(AsyncStorage) as never,
      });
    } catch {
      // In case already initialized (e.g. during fast refresh), fall through to getAuth
    }
  }

  return getAuth(firebaseApp);
}

export const auth: Auth = initAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);
