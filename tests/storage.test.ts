import { storageService } from '@/services/storage';
import * as SecureStore from 'expo-secure-store';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Platform } from 'react-native';

describe('Universal Storage Service', () => {
  beforeEach(async () => {
    jest.clearAllMocks();
  });

  it('stores and retrieves values via SecureStore on native platforms', async () => {
    const key = 'test_counsel_token';
    const value = 'token_abc_123';

    await storageService.setItem(key, value);
    expect(SecureStore.setItemAsync).toHaveBeenCalledWith(key, value);

    const retrieved = await storageService.getItem(key);
    expect(SecureStore.getItemAsync).toHaveBeenCalledWith(key);
    expect(retrieved).toBe(value);

    await storageService.deleteItem(key);
    expect(SecureStore.deleteItemAsync).toHaveBeenCalledWith(key);
  });

  it('falls back to AsyncStorage when Platform.OS is web without invoking nonexistent SecureStore methods', async () => {
    const originalOS = Platform.OS;
    try {
      // Simulate Web environment
      Platform.OS = 'web';

      const key = 'web_session_key';
      const val = 'web_val_789';

      await storageService.setItem(key, val);
      // SecureStore native methods should NOT be called on Web
      expect(SecureStore.setItemAsync).not.toHaveBeenCalled();
      expect(AsyncStorage.setItem).toHaveBeenCalledWith(key, val);

      await storageService.getItem(key);
      expect(SecureStore.getItemAsync).not.toHaveBeenCalled();
      expect(AsyncStorage.getItem).toHaveBeenCalledWith(key);

      await storageService.deleteItem(key);
      expect(SecureStore.deleteItemAsync).not.toHaveBeenCalled();
      expect(AsyncStorage.removeItem).toHaveBeenCalledWith(key);
    } finally {
      Platform.OS = originalOS;
    }
  });
});
