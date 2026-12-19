import { Platform } from 'react-native';
import { auth } from './firebase';

const BASE_URL =
  process.env.EXPO_PUBLIC_WHATSAPP_ENDPOINT
    ? process.env.EXPO_PUBLIC_WHATSAPP_ENDPOINT.replace(/\/sendWhatsAppNotification\/?$/, '')
    : 'https://karaoke-density-headset.ngrok-free.dev/advocatecase-614f9/us-central1';

export type WhatsAppDeliveryStatus = 'accepted' | 'sent' | 'delivered' | 'read' | 'failed' | 'unknown';

export interface WhatsAppSendResult {
  success: boolean;
  messageId?: string;
  status?: WhatsAppDeliveryStatus;
  deliveryStage?: 'queued_with_meta' | 'delivered' | 'failed';
  error?: string;
  errorCode?: number;
}

export interface WhatsAppStatusResult {
  found: boolean;
  messageId: string;
  status: WhatsAppDeliveryStatus;
  recipientPhone?: string;
  error?: {
    code: number;
    title: string;
    message?: string;
    details?: string;
  } | null;
  statusHistory?: Array<{
    status: WhatsAppDeliveryStatus;
    timestamp: string;
    details?: string;
    error?: unknown;
  }>;
  timestamps?: {
    accepted?: unknown;
    sent?: unknown;
    delivered?: unknown;
    read?: unknown;
    failed?: unknown;
  };
}

export const whatsappService = {
  /**
   * Resolves the proper Cloud Function base URL based on runtime environment
   */
  getBaseUrl(): string {
    if (Platform.OS === 'web' && typeof window !== 'undefined' && window.location.hostname === 'localhost') {
      return 'http://127.0.0.1:5001/advocatecase-614f9/us-central1';
    }
    return BASE_URL;
  },

  /**
   * Dispatches a test WhatsApp reminder through the secure Cloud Functions backend.
   * NOTE: An immediate success return value means the message was ACCEPTED by Meta's Cloud API
   * and enqueued for delivery. Actual delivery to the device is verified asynchronously via webhook.
   */
  async sendTestReminder(recipientPhone: string = '919843505202'): Promise<WhatsAppSendResult> {
    const cleanPhone = recipientPhone.replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      throw new Error('Please enter a valid 10-12 digit WhatsApp phone number.');
    }

    const endpoint = `${this.getBaseUrl()}/sendWhatsAppNotification`;

    try {
      const idToken = await auth.currentUser?.getIdToken().catch(() => undefined);
      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
        body: JSON.stringify({
          to: cleanPhone,
          type: 'template',
          template: {
            name: 'hello_world',
            language: { code: 'en_US' },
          },
        }),
      });

      const data = await response.json() as {
        success?: boolean;
        messageId?: string;
        status?: WhatsAppDeliveryStatus;
        deliveryStage?: 'queued_with_meta' | 'delivered' | 'failed';
        error?: string;
        errorCode?: number;
      };

      if (!response.ok || !data.success) {
        return {
          success: false,
          error: data.error || `HTTP ${response.status}: Failed to dispatch WhatsApp message`,
          errorCode: data.errorCode,
        };
      }

      return {
        success: true,
        messageId: data.messageId,
        status: data.status || 'accepted',
        deliveryStage: data.deliveryStage || 'queued_with_meta',
      };
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Network error communicating with WhatsApp backend';
      return {
        success: false,
        error: msg,
      };
    }
  },

  /**
   * Fetches real-time delivery status for a specific WhatsApp message ID (wamid)
   */
  async getMessageStatus(messageId: string): Promise<WhatsAppStatusResult> {
    if (!messageId || !messageId.trim()) {
      return {
        found: false,
        messageId: '',
        status: 'unknown',
      };
    }

    const endpoint = `${this.getBaseUrl()}/getWhatsAppDeliveryStatus?messageId=${encodeURIComponent(messageId.trim())}`;

    try {
      const idToken = await auth.currentUser?.getIdToken().catch(() => undefined);
      const response = await fetch(endpoint, {
        method: 'GET',
        headers: {
          'Accept': 'application/json',
          ...(idToken ? { Authorization: `Bearer ${idToken}` } : {}),
        },
      });

      const data = await response.json() as WhatsAppStatusResult;
      return data;
    } catch (err: unknown) {
      return {
        found: false,
        messageId,
        status: 'unknown',
        error: {
          code: 0,
          title: 'Network Error',
          message: err instanceof Error ? err.message : 'Could not query delivery status',
        },
      };
    }
  },
};
