/* eslint-disable @typescript-eslint/no-explicit-any */
// Jest environment setup for AdvocateCaseHub Mobile tests

// In-memory mock for expo-secure-store (prefixed with 'mock' for Jest babel hoist compatibility)
const mockMemoryStore = new Map<string, string>();

jest.mock('expo-secure-store', () => ({
  isAvailableAsync: jest.fn(async () => true),
  getItemAsync: jest.fn(async (key: string) => mockMemoryStore.get(key) || null),
  setItemAsync: jest.fn(async (key: string, value: string) => {
    mockMemoryStore.set(key, value);
  }),
  deleteItemAsync: jest.fn(async (key: string) => {
    mockMemoryStore.delete(key);
  }),
  WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WHEN_UNLOCKED_THIS_DEVICE_ONLY',
}));

// Mock @react-native-async-storage/async-storage
jest.mock('@react-native-async-storage/async-storage', () =>
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

// Mock expo-router
jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
  }),
  useSegments: () => [],
  useLocalSearchParams: () => ({}),
  Link: 'Link',
}));

// Mock react-native-safe-area-context
jest.mock('react-native-safe-area-context', () => {
  const React = require('react');
  const { View } = require('react-native');
  return {
    SafeAreaProvider: ({ children }: any) => React.createElement(View, null, children),
    SafeAreaView: ({ children, ...props }: any) => React.createElement(View, props, children),
    useSafeAreaInsets: () => ({ top: 44, bottom: 34, left: 0, right: 0 }),
    useSafeAreaFrame: () => ({ x: 0, y: 0, width: 390, height: 844 }),
  };
});

// Mock Modal so visible modals render their children in Jest tests
jest.mock('react-native/Libraries/Modal/Modal', () => {
  const React = require('react');
  const { View } = require('react-native');
  const MockModal = ({ children, visible }: any) => {
    return visible ? React.createElement(View, { testID: 'mock-modal-wrapper' }, children) : null;
  };
  return {
    __esModule: true,
    default: MockModal,
  };
});

// Mock lucide-react-native
jest.mock('lucide-react-native', () => {
  const React = require('react');
  const { View } = require('react-native');
  return new Proxy(
    {},
    {
      get: (_target, prop) => {
        const MockIcon = (props: any) =>
          React.createElement(View, { ...props, testID: `icon-${String(prop)}` });
        MockIcon.displayName = String(prop);
        return MockIcon;
      },
    }
  );
});

// Mock expo-document-picker
jest.mock('expo-document-picker', () => ({
  getDocumentAsync: jest.fn(async () => ({
    canceled: false,
    assets: [
      {
        uri: 'file:///mock/path/Vakalatnama.pdf',
        name: 'Vakalatnama.pdf',
        mimeType: 'application/pdf',
        size: 1024 * 1024 * 2,
      },
    ],
  })),
}));

// Mock expo-sharing
jest.mock('expo-sharing', () => ({
  isAvailableAsync: jest.fn(async () => true),
  shareAsync: jest.fn(async () => {}),
}));

// Mock expo-notifications
export interface MockScheduledNotification {
  identifier: string;
  content: {
    title: string;
    body: string;
    data?: any;
    sound?: boolean;
  };
  trigger: any;
}

let mockScheduledList: MockScheduledNotification[] = [];
let mockNotifPermissionStatus: 'granted' | 'denied' | 'undetermined' = 'granted';
let mockNotificationResponseListener: ((response: any) => void) | null = null;

export function getMockScheduledNotifications(): MockScheduledNotification[] {
  return [...mockScheduledList];
}

export function clearMockScheduledNotifications(): void {
  mockScheduledList = [];
}

export function setMockNotificationPermission(status: 'granted' | 'denied' | 'undetermined') {
  mockNotifPermissionStatus = status;
}

export function triggerMockNotificationResponse(response: any) {
  if (mockNotificationResponseListener) {
    mockNotificationResponseListener(response);
  }
}

jest.mock('expo-notifications', () => ({
  getPermissionsAsync: jest.fn(async () => ({
    status: mockNotifPermissionStatus,
    granted: mockNotifPermissionStatus === 'granted',
  })),
  requestPermissionsAsync: jest.fn(async () => {
    mockNotifPermissionStatus = 'granted';
    return { status: 'granted', granted: true };
  }),
  getExpoPushTokenAsync: jest.fn(async () => ({ data: 'ExponentPushToken[mock-device-token-12345]' })),
  setNotificationHandler: jest.fn(),
  setNotificationChannelAsync: jest.fn(async () => {}),
  AndroidImportance: { MAX: 5, HIGH: 4, DEFAULT: 3 },
  AndroidNotificationPriority: { MAX: 'max', HIGH: 'high', DEFAULT: 'default' },
  addNotificationReceivedListener: jest.fn(() => ({ remove: jest.fn() })),
  addNotificationResponseReceivedListener: jest.fn((listener: any) => {
    mockNotificationResponseListener = listener;
    return {
      remove: jest.fn(() => {
        if (mockNotificationResponseListener === listener) {
          mockNotificationResponseListener = null;
        }
      }),
    };
  }),
  getLastNotificationResponseAsync: jest.fn(async () => null),
  removeNotificationSubscription: jest.fn(),
  scheduleNotificationAsync: jest.fn(async ({ content, trigger }: any) => {
    const identifier = 'mock_notif_' + Math.random().toString(36).substr(2, 9);
    mockScheduledList.push({ identifier, content, trigger });
    return identifier;
  }),
  cancelScheduledNotificationAsync: jest.fn(async (identifier: string) => {
    mockScheduledList = mockScheduledList.filter((n) => n.identifier !== identifier);
  }),
  cancelAllScheduledNotificationsAsync: jest.fn(async () => {
    mockScheduledList = [];
  }),
  getAllScheduledNotificationsAsync: jest.fn(async () => [...mockScheduledList]),
}));

// Mock expo-file-system
jest.mock('expo-file-system', () => ({
  documentDirectory: 'file:///mock/documents/',
  cacheDirectory: 'file:///mock/cache/',
  writeAsStringAsync: jest.fn(async () => {}),
  readAsStringAsync: jest.fn(async () => 'mock content'),
  getInfoAsync: jest.fn(async () => ({ exists: true, size: 2048 })),
  downloadAsync: jest.fn(async () => ({ uri: 'file:///mock/documents/downloaded.pdf' })),
}));

// Mock firebase/auth
jest.mock('firebase/auth', () => ({
  signInWithEmailAndPassword: jest.fn(async () => {
    const err: any = new Error('Firebase configuration not found on remote project');
    err.code = 'auth/configuration-not-found';
    throw err;
  }),
  createUserWithEmailAndPassword: jest.fn(async (_auth: any, email: string) => {
    return {
      user: {
        uid: 'user_created_mock_123',
        email,
        displayName: 'Registered Advocate',
        getIdToken: jest.fn(async () => 'sec_token_mock_123'),
      },
    };
  }),
  updateProfile: jest.fn(async () => {}),
  signOut: jest.fn(async () => {}),
  onAuthStateChanged: jest.fn((_auth: any, callback: any) => {
    callback(null);
    return () => {};
  }),
}));

// Mock firebase app & firestore
jest.mock('firebase/app', () => ({
  initializeApp: jest.fn(() => ({})),
  getApps: jest.fn(() => [{}]),
  getApp: jest.fn(() => ({})),
}));

const mockFirestoreData = new Map<string, Map<string, any>>();
(globalThis as any).__mockFirestoreData = mockFirestoreData;

export function resetMockFirestore(): void {
  mockFirestoreData.clear();
}

export let mockTestUser: any = {
  uid: 'test_advocate_uid_101',
  email: 'vikram.mehta@lawfirm.com',
  displayName: 'Advocate Vikram Mehta',
};

export function setMockCurrentUser(user: any) {
  mockTestUser = user;
}

jest.mock('firebase/firestore', () => {
  const store = (globalThis as any).__mockFirestoreData || new Map<string, Map<string, any>>();

  const getCol = (name: string) => {
    if (!store.has(name)) store.set(name, new Map<string, any>());
    return store.get(name)!;
  };

  return {
    getFirestore: jest.fn(() => ({})),
    collection: jest.fn((_db, name) => ({ _col: name })),
    doc: jest.fn((...args: any[]) => {
      if (args.length === 3) {
        return { _col: args[1], id: args[2] };
      }
      if (args.length === 2) {
        const col = typeof args[0] === 'string' ? args[0] : args[0]._col || 'default';
        return { _col: col, id: args[1] };
      }
      return { _col: 'default', id: 'id_' + Math.random().toString(36).substr(2, 6) };
    }),
    getDoc: jest.fn(async (docRef: any) => {
      const col = getCol(docRef._col);
      const data = col.get(docRef.id);
      return {
        exists: () => !!data,
        id: docRef.id,
        data: () => (data ? { ...data } : undefined),
      };
    }),
    getDocs: jest.fn(async (target: any) => {
      const colName = target.colRef ? target.colRef._col : target._col || 'default';
      const col = getCol(colName);
      let items = Array.from(col.entries()).map(([id, d]: any) => ({ id, ...d }));

      if (target.clauses) {
        for (const c of target.clauses) {
          if (c.op === '==' && c.field && c.val !== undefined) {
            items = items.filter((item: any) => item[c.field] === c.val);
          }
        }
      }

      const docs = items.map((item: any) => ({
        id: item.id,
        data: () => ({ ...item }),
      }));

      return {
        docs,
        size: docs.length,
        empty: docs.length === 0,
        forEach: (cb: any) => docs.forEach(cb),
      };
    }),
    addDoc: jest.fn(async (colRef: any, data: any) => {
      const colName = colRef._col || 'default';
      const col = getCol(colName);
      const id = 'mock_doc_' + Math.random().toString(36).substr(2, 8);
      const saved = { ...data, id };
      col.set(id, saved);
      return { id };
    }),
    setDoc: jest.fn(async (docRef: any, data: any, opts: any) => {
      const col = getCol(docRef._col);
      const existing = col.get(docRef.id) || {};
      const merged = opts?.merge ? { ...existing, ...data } : { ...data };
      col.set(docRef.id, merged);
    }),
    updateDoc: jest.fn(async (docRef: any, data: any) => {
      const col = getCol(docRef._col);
      const existing = col.get(docRef.id) || {};
      col.set(docRef.id, { ...existing, ...data });
    }),
    deleteDoc: jest.fn(async (docRef: any) => {
      const col = getCol(docRef._col);
      col.delete(docRef.id);
    }),
    serverTimestamp: jest.fn(() => new Date().toISOString()),
    query: jest.fn((colRef: any, ...clauses: any[]) => ({ _type: 'query', colRef, clauses })),
    where: jest.fn((field: string, op: string, val: any) => ({ field, op, val })),
    orderBy: jest.fn(),
    onSnapshot: jest.fn(),
  };
});

// Mock firebase/storage
jest.mock('firebase/storage', () => ({
  getStorage: jest.fn(() => ({})),
  ref: jest.fn(() => ({})),
  uploadBytes: jest.fn(async () => ({})),
  getDownloadURL: jest.fn(async () => 'https://firebasestorage.googleapis.com/mock-doc-url'),
  deleteObject: jest.fn(async () => {}),
}));

jest.mock('@/services/firebase', () => ({
  app: {},
  get auth() {
    return { currentUser: mockTestUser };
  },
  db: {},
  storage: {},
}));
