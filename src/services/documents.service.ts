import {
  collection,
  doc,
  getDocs,
  getDoc,
  addDoc,
  updateDoc,
  deleteDoc,
  query,
  where,
  serverTimestamp,
} from 'firebase/firestore';
import { ref, uploadBytes, getDownloadURL, deleteObject } from 'firebase/storage';
import * as FileSystem from 'expo-file-system/legacy';
import * as Sharing from 'expo-sharing';
import { Platform, Linking } from 'react-native';
import { db, auth, storage } from './firebase';
import { DocumentRecord, DocumentVerificationStatus } from '@/types';

const MAX_FILE_SIZE_BYTES = 25 * 1024 * 1024; // 25 MB
const ALLOWED_EXTENSIONS = ['PDF', 'DOCX', 'DOC', 'JPG', 'JPEG', 'PNG'];

function getMimeType(type: string): string {
  switch (type.toUpperCase()) {
    case 'PDF':
      return 'application/pdf';
    case 'PNG':
      return 'image/png';
    case 'JPG':
    case 'JPEG':
      return 'image/jpeg';
    case 'DOC':
      return 'application/msword';
    case 'DOCX':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    default:
      return 'application/octet-stream';
  }
}

function getUTI(type: string): string | undefined {
  switch (type.toUpperCase()) {
    case 'PDF':
      return 'com.adobe.pdf';
    case 'PNG':
      return 'public.png';
    case 'JPG':
    case 'JPEG':
      return 'public.jpeg';
    case 'DOC':
      return 'com.microsoft.word.doc';
    case 'DOCX':
      return 'org.openxmlformats.wordprocessingml.document';
    default:
      return undefined;
  }
}

/**
 * Resolves an active download URL from Firebase Storage or local cache
 */
async function resolveDocumentUrl(docRecord: DocumentRecord): Promise<string> {
  // 1. If storagePath exists, try to get fresh download URL from Firebase Storage
  if (docRecord.storagePath) {
    try {
      const storageRef = ref(storage, docRecord.storagePath);
      const url = await getDownloadURL(storageRef);
      if (url) {
        docRecord.fileUri = url;
        return url;
      }
    } catch (err: unknown) {
      console.warn('Could not refresh Firebase Storage URL:', err);
    }
  }

  // 2. If existing fileUri is present and valid
  if (docRecord.fileUri && docRecord.fileUri.trim()) {
    return docRecord.fileUri;
  }

  throw new Error(`Document "${docRecord.name}" does not have an accessible file location.`);
}

// In-memory cache scoped strictly to current session; cleared on logout
let sessionDocumentsCache: DocumentRecord[] = [];

export const documentsService = {
  /**
   * Fetches document records owned by the authenticated advocate from Firestore
   */
  async getDocuments(
    categoryFilter?: string,
    searchQuery?: string,
    caseId?: string
  ): Promise<DocumentRecord[]> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      return [];
    }

    try {
      const q = query(
        collection(db, 'documents'),
        where('userId', '==', currentUid)
      );

      const snapshot = await getDocs(q);
      const list: DocumentRecord[] = [];

      snapshot.forEach((d) => {
        const data = d.data();
        const rawStatus = data.verificationStatus;
        const verificationStatus: DocumentVerificationStatus =
          rawStatus === 'Verified' || rawStatus === 'Needs rectification'
            ? rawStatus
            : 'Not reviewed';

        list.push({
          id: d.id,
          userId: data.userId || currentUid,
          name: data.name || '',
          type: data.type || 'PDF',
          caseId: data.caseId || undefined,
          case: data.case || '',
          client: data.client || '',
          size: data.size || '0 KB',
          date: data.date || '',
          category: data.category || 'General',
          fileUri: data.fileUri,
          storagePath: data.storagePath,
          verificationStatus,
        });
      });

      sessionDocumentsCache = list;
    } catch (err) {
      console.warn('Firestore documents fetch error:', err);
      return sessionDocumentsCache;
    }

    let list = [...sessionDocumentsCache];

    if (caseId) {
      list = list.filter((d) => d.caseId === caseId);
    }

    if (categoryFilter && categoryFilter !== 'All Files') {
      if (categoryFilter === 'PDFs') {
        list = list.filter((d) => d.type.toUpperCase() === 'PDF');
      } else if (categoryFilter === 'Documents') {
        list = list.filter((d) => ['DOCX', 'DOC'].includes(d.type.toUpperCase()));
      } else if (categoryFilter === 'Images') {
        list = list.filter((d) => ['JPG', 'JPEG', 'PNG'].includes(d.type.toUpperCase()));
      } else {
        list = list.filter((d) => d.category.toLowerCase() === categoryFilter.toLowerCase());
      }
    }

    if (searchQuery && searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(
        (d) =>
          d.name.toLowerCase().includes(q) ||
          d.case.toLowerCase().includes(q) ||
          d.client.toLowerCase().includes(q) ||
          d.category.toLowerCase().includes(q)
      );
    }

    return list;
  },

  /**
   * Fetches documents linked exclusively to a specific case
   */
  async getDocumentsByCase(caseId: string): Promise<DocumentRecord[]> {
    return this.getDocuments(undefined, undefined, caseId);
  },

  /**
   * Uploads and registers a verified legal document in Firebase Storage & Firestore
   */
  async uploadDocument(file: {
    uri?: string;
    fileUri?: string;
    name: string;
    size?: number;
    fileSize?: number;
    mimeType?: string;
    caseId?: string;
    caseNumber?: string;
    clientName?: string;
    category?: string;
  }): Promise<DocumentRecord> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('You must be signed in to upload documents.');
    }

    const effectiveUri = file.uri || file.fileUri;
    if (!file.name || !effectiveUri) {
      throw new Error('Document name and file URI are required.');
    }

    const effectiveSize = file.size ?? file.fileSize;
    if (effectiveSize && effectiveSize > MAX_FILE_SIZE_BYTES) {
      throw new Error(`File size exceeds 25 MB legal filing repository limit.`);
    }

    const extension = file.name.split('.').pop()?.toUpperCase() || 'FILE';
    if (!ALLOWED_EXTENSIONS.includes(extension)) {
      throw new Error(
        `Unsupported format ".${extension}". Permitted formats: ${ALLOWED_EXTENSIONS.join(', ')}`
      );
    }

    const safeStoragePath = `users/${currentUid}/documents/${Date.now()}_${file.name}`;
    let remoteDownloadUrl = effectiveUri;

    // Upload to Firebase Storage if in browser/blob environment
    try {
      const response = await fetch(effectiveUri);
      const blob = await response.blob();
      const storageRef = ref(storage, safeStoragePath);
      await uploadBytes(storageRef, blob);
      remoteDownloadUrl = await getDownloadURL(storageRef);
    } catch {
      // In local Expo offline mode, keep local URI as fallback
    }

    const formattedSize = effectiveSize
      ? effectiveSize > 1024 * 1024
        ? `${(effectiveSize / (1024 * 1024)).toFixed(1)} MB`
        : `${Math.round(effectiveSize / 1024)} KB`
      : '1.2 MB';

    const payload = {
      userId: currentUid,
      name: file.name,
      type: extension,
      caseId: file.caseId || null,
      case: file.caseNumber || 'General Proceeding',
      client: file.clientName || 'General',
      size: formattedSize,
      date: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }),
      category: file.category || 'Legal Filing',
      fileUri: remoteDownloadUrl,
      storagePath: safeStoragePath,
      verificationStatus: 'Not reviewed' as DocumentVerificationStatus,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    const docRef = await addDoc(collection(db, 'documents'), payload);

    const createdRecord: DocumentRecord = {
      ...payload,
      caseId: file.caseId,
      id: docRef.id,
    };

    sessionDocumentsCache = [createdRecord, ...sessionDocumentsCache];
    return createdRecord;
  },

  /**
   * Updates verification status ('Verified' | 'Needs rectification' | 'Not reviewed')
   * directly in Cloud Firestore and synchronizes with local session cache.
   */
  async updateVerificationStatus(
    documentId: string,
    status: DocumentVerificationStatus
  ): Promise<DocumentRecord> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('You must be signed in to verify documents.');
    }

    if (!documentId) {
      throw new Error('Document ID is required to update verification status.');
    }

    const docRef = doc(db, 'documents', documentId);
    await updateDoc(docRef, {
      verificationStatus: status,
      verifiedByUserId: currentUid,
      updatedAt: serverTimestamp(),
    });

    const index = sessionDocumentsCache.findIndex((d) => d.id === documentId);
    if (index !== -1) {
      sessionDocumentsCache[index] = {
        ...sessionDocumentsCache[index],
        verificationStatus: status,
      };
      return sessionDocumentsCache[index];
    }

    const docSnap = await getDoc(docRef);
    if (!docSnap.exists()) {
      throw new Error(`Document with ID ${documentId} not found in repository.`);
    }

    const data = docSnap.data();
    const updated: DocumentRecord = {
      id: docSnap.id,
      userId: data.userId || currentUid,
      name: data.name || '',
      type: data.type || 'PDF',
      caseId: data.caseId || undefined,
      case: data.case || '',
      client: data.client || '',
      size: data.size || '0 KB',
      date: data.date || '',
      category: data.category || 'General',
      fileUri: data.fileUri,
      storagePath: data.storagePath,
      verificationStatus: status,
    };
    sessionDocumentsCache = [updated, ...sessionDocumentsCache];
    return updated;
  },

  /**
   * Opens and views the document using the platform-appropriate viewer
   */
  async viewDocument(docRecord: DocumentRecord): Promise<{ success: boolean; message: string; uri: string }> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('You must be signed in to view documents.');
    }

    if (docRecord.userId && docRecord.userId !== currentUid) {
      throw new Error('Unauthorized: You can only view documents in your practice vault.');
    }

    const fileUrl = await resolveDocumentUrl(docRecord);

    // On Web: Open in browser tab with native PDF/Image rendering
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && window.open) {
        window.open(fileUrl, '_blank', 'noopener,noreferrer');
        return {
          success: true,
          message: `Opened ${docRecord.name} in viewer.`,
          uri: fileUrl,
        };
      }
    }

    // On Native: Attempt to open directly via Linking if HTTP/HTTPS
    if (fileUrl.startsWith('http://') || fileUrl.startsWith('https://')) {
      try {
        const canOpen = await Linking.canOpenURL(fileUrl);
        if (canOpen) {
          await Linking.openURL(fileUrl);
          return {
            success: true,
            message: `Opened ${docRecord.name} in document viewer.`,
            uri: fileUrl,
          };
        }
      } catch (linkErr) {
        console.warn('Linking.openURL fallback to download/share:', linkErr);
      }
    }

    // Fallback on native: download to cache and share/view via native viewer
    return await this.downloadAndShareDocument(docRecord);
  },

  /**
   * Downloads the document to device cache and triggers the native share sheet
   */
  async downloadAndShareDocument(
    docRecord: DocumentRecord
  ): Promise<{ success: boolean; message: string; uri: string }> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('You must be signed in to download or share documents.');
    }

    if (docRecord.userId && docRecord.userId !== currentUid) {
      throw new Error('Unauthorized: You can only access documents in your practice vault.');
    }

    const fileUrl = await resolveDocumentUrl(docRecord);

    // On Web: Trigger browser file download
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && typeof document !== 'undefined') {
        const a = document.createElement('a');
        a.href = fileUrl;
        a.download = docRecord.name || 'document';
        a.target = '_blank';
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        return {
          success: true,
          message: `${docRecord.name} download initiated.`,
          uri: fileUrl,
        };
      }
    }

    // On Native (Android / iOS): Download to local cache and invoke Sharing
    const ext = docRecord.name.includes('.') ? '' : `.${(docRecord.type || 'pdf').toLowerCase()}`;
    const sanitizedName = docRecord.name.replace(/[^a-zA-Z0-9._-]/g, '_') + ext;
    const baseDir = FileSystem.cacheDirectory || FileSystem.documentDirectory || '';
    const localTargetUri = `${baseDir}${sanitizedName}`;

    let resolvedLocalUri = localTargetUri;

    // Avoid downloading again if a valid local copy already exists
    let shouldDownload = true;
    try {
      const fileInfo = await FileSystem.getInfoAsync(localTargetUri);
      if (fileInfo.exists && fileInfo.size && fileInfo.size > 0) {
        shouldDownload = false;
        resolvedLocalUri = localTargetUri;
      }
    } catch {
      shouldDownload = true;
    }

    if (shouldDownload) {
      if (fileUrl.startsWith('file://')) {
        resolvedLocalUri = fileUrl;
      } else {
        const downloadRes = await FileSystem.downloadAsync(fileUrl, localTargetUri);
        resolvedLocalUri = downloadRes.uri;
      }
    }

    const canShare = await Sharing.isAvailableAsync();
    if (canShare) {
      await Sharing.shareAsync(resolvedLocalUri, {
        mimeType: getMimeType(docRecord.type),
        dialogTitle: `Share ${docRecord.name}`,
        UTI: getUTI(docRecord.type),
      });
      return {
        success: true,
        message: `${docRecord.name} downloaded and opened in share sheet.`,
        uri: resolvedLocalUri,
      };
    }

    return {
      success: true,
      message: `${docRecord.name} saved to local device cache.`,
      uri: resolvedLocalUri,
    };
  },

  /**
   * Backwards compatible alias for downloadDocument
   */
  async downloadDocument(docRecord: DocumentRecord): Promise<{ success: boolean; message: string; uri?: string }> {
    return this.downloadAndShareDocument(docRecord);
  },

  /**
   * Deletes a legal document from Firestore and Firebase Storage
   */
  async deleteDocument(id: string): Promise<DocumentRecord> {
    const currentUid = auth.currentUser?.uid;
    if (!currentUid) {
      throw new Error('You must be signed in to delete documents.');
    }

    let target = sessionDocumentsCache.find((d) => d.id === id);
    if (!target) {
      const snap = await getDoc(doc(db, 'documents', id));
      if (snap.exists()) {
        const data = snap.data();
        target = {
          id: snap.id,
          userId: data.userId || currentUid,
          name: data.name || '',
          type: data.type || 'PDF',
          case: data.case || '',
          client: data.client || '',
          size: data.size || '0 KB',
          date: data.date || '',
          category: data.category || 'General',
          fileUri: data.fileUri,
          storagePath: data.storagePath,
        };
      }
    }

    if (!target) {
      throw new Error('Document record not found in repository.');
    }

    // Verify ownership
    if (target.userId && target.userId !== currentUid) {
      throw new Error('Unauthorized: You can only delete documents that belong to your account.');
    }

    // 1. Delete from Firebase Storage if storagePath exists
    if (target.storagePath) {
      try {
        const storageRef = ref(storage, target.storagePath);
        await deleteObject(storageRef);
      } catch (err: unknown) {
        const code = (err as { code?: string })?.code;
        if (code !== 'storage/object-not-found') {
          console.warn('Firebase Storage file deletion warning:', err);
        }
      }
    }

    // 2. Delete Firestore record
    const docRef = doc(db, 'documents', id);
    await deleteDoc(docRef);

    // 3. Remove from session cache
    sessionDocumentsCache = sessionDocumentsCache.filter((d) => d.id !== id);

    return target;
  },

  /**
   * Shares a legal document using native platform share sheet
   */
  async shareDocument(id: string): Promise<void> {
    const docItem = sessionDocumentsCache.find((d) => d.id === id);
    if (!docItem) {
      throw new Error('Document not found for sharing.');
    }
    await this.downloadAndShareDocument(docItem);
  },

  /**
   * Clears in-memory session cache on logout
   */
  clearCache() {
    sessionDocumentsCache = [];
  },

  resetToDefault() {
    sessionDocumentsCache = [];
  },

  /**
   * Test helper to seed test fixtures in unit tests
   */
  setSessionDocuments(docs: DocumentRecord[]) {
    sessionDocumentsCache = [...docs];
  },
};
