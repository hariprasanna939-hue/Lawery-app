import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

let isSecureStoreAvailable: boolean | null = null;

async function checkSecureStore(): Promise<boolean> {
  // SecureStore is exclusively supported on Android and iOS native platforms
  if (Platform.OS === 'web') {
    return false;
  }

  if (isSecureStoreAvailable !== null) {
    return isSecureStoreAvailable;
  }

  try {
    isSecureStoreAvailable = await SecureStore.isAvailableAsync();
  } catch {
    isSecureStoreAvailable = false;
  }

  return isSecureStoreAvailable;
}

/**
 * Universal safe storage service for AdvocateCaseHub.
 * On Android and iOS: leverages hardware-backed SecureStore (Keystore/Keychain).
 * On Web: uses AsyncStorage / browser storage to prevent runtime errors like
 * "ExpoSecureStore.default.setValueWithKeyAsync is not a function".
 */
export const storageService = {
  async getItem(key: string): Promise<string | null> {
    try {
      const available = await checkSecureStore();
      if (available) {
        return await SecureStore.getItemAsync(key);
      }
      return await AsyncStorage.getItem(key);
    } catch {
      try {
        return await AsyncStorage.getItem(key);
      } catch {
        return null;
      }
    }
  },

  async setItem(key: string, value: string): Promise<void> {
    try {
      const available = await checkSecureStore();
      if (available) {
        await SecureStore.setItemAsync(key, value);
        return;
      }
      await AsyncStorage.setItem(key, value);
    } catch {
      try {
        await AsyncStorage.setItem(key, value);
      } catch (err) {
        console.warn('Failed to persist to AsyncStorage fallback:', err);
      }
    }
  },

  async deleteItem(key: string): Promise<void> {
    try {
      const available = await checkSecureStore();
      if (available) {
        await SecureStore.deleteItemAsync(key);
      }
    } catch {
      // Non-blocking cleanup
    }

    try {
      await AsyncStorage.removeItem(key);
    } catch {
      // Non-blocking cleanup
    }
  },
};
