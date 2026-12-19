import * as admin from "firebase-admin";
import {
  WHATSAPP_ACCESS_TOKEN,
  WHATSAPP_PHONE_NUMBER_ID,
  resolveSecretValue,
} from "../config/secrets";
import {
  SendWhatsAppMessageOptions,
  WhatsAppSendResult,
} from "./types";

const GRAPH_API_VERSION = "v26.0";
const GRAPH_API_BASE = "https://graph.facebook.com";

/**
 * Safely masks a phone number for diagnostic logs (e.g. +91*****5202)
 */
export function maskPhone(phone: string): string {
  if (!phone || typeof phone !== "string") return "[unknown]";
  const clean = phone.replace(/\D/g, "");
  if (clean.length < 7) return "***";
  const start = clean.slice(0, 2);
  const end = clean.slice(-4);
  return `+${start}*****${end}`;
}

/**
 * Normalizes and validates a recipient phone number (digits only, e.g. 919843505202)
 */
export function sanitizeRecipientPhone(rawPhone: string): string {
  if (!rawPhone || typeof rawPhone !== "string") {
    throw new Error("Recipient phone number is required");
  }
  const digits = rawPhone.replace(/\D/g, "");
  if (digits.length < 10 || digits.length > 15) {
    throw new Error(`Invalid phone number length (${digits.length} digits). Must be valid international format.`);
  }
  return digits;
}

/**
 * Sends an outgoing WhatsApp Cloud API message using Meta Graph API v26.0
 * Note: An HTTP 200 response from Meta indicates the message was ACCEPTED and QUEUED for dispatch.
 * Final delivery status (sent, delivered, read, failed) is confirmed asynchronously via webhook.
 */
export async function sendWhatsAppMessage(
  options: SendWhatsAppMessageOptions,
  userId?: string
): Promise<WhatsAppSendResult> {
  const accessToken = resolveSecretValue(WHATSAPP_ACCESS_TOKEN, "WHATSAPP_ACCESS_TOKEN");
  const phoneNumberId = resolveSecretValue(WHATSAPP_PHONE_NUMBER_ID, "WHATSAPP_PHONE_NUMBER_ID");

  if (!accessToken) {
    console.error("[WhatsApp Outgoing] Missing configuration: WHATSAPP_ACCESS_TOKEN is not set.");
    return {
      success: false,
      error: "WhatsApp Access Token is not configured",
    };
  }

  if (!phoneNumberId) {
    console.error("[WhatsApp Outgoing] Missing configuration: WHATSAPP_PHONE_NUMBER_ID is not set.");
    return {
      success: false,
      error: "WhatsApp Phone Number ID is not configured",
    };
  }

  let recipient: string;
  try {
    recipient = sanitizeRecipientPhone(options.to);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "Invalid phone number";
    return { success: false, error: msg };
  }

  const payload: Record<string, unknown> = {
    messaging_product: "whatsapp",
    recipient_type: "individual",
    to: recipient,
    type: options.type,
  };

  if (options.type === "template") {
    if (!options.template || !options.template.name) {
      return { success: false, error: "Template payload with name is required" };
    }
    payload.template = options.template;
  } else if (options.type === "text") {
    if (!options.text || !options.text.body) {
      return { success: false, error: "Text payload with body is required" };
    }
    payload.text = options.text;
  } else {
    return { success: false, error: `Unsupported message type: ${options.type}` };
  }

  const url = `${GRAPH_API_BASE}/${GRAPH_API_VERSION}/${phoneNumberId}/messages`;

  try {
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Authorization": `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(payload),
    });

    const data = await response.json() as Record<string, unknown>;

    if (!response.ok) {
      const errorObj = (data.error && typeof data.error === "object")
        ? data.error as { message?: string; type?: string; code?: number }
        : null;
      const errorMsg = errorObj?.message || `HTTP ${response.status}: Failed to dispatch WhatsApp message`;
      const errorCode = errorObj?.code;

      console.error(
        `[WhatsApp Outgoing Error] HTTP ${response.status} for recipient ${maskPhone(recipient)}. ` +
        `Code: ${errorCode || "none"}, Type: ${errorObj?.type || "unknown"}, Message: ${errorMsg}`
      );

      return {
        success: false,
        error: errorMsg,
        errorCode,
      };
    }

    const messages = Array.isArray(data.messages) ? data.messages : [];
    const firstMsg = messages[0] as { id?: string } | undefined;
    const messageId = firstMsg?.id;

    const contacts = Array.isArray(data.contacts)
      ? data.contacts as Array<{ input: string; wa_id: string }>
      : [];

    console.log(
      `[WhatsApp Outgoing] Meta accepted message request. messageId=${messageId || "unknown"} ` +
      `recipient=${maskPhone(recipient)} type=${options.type}`
    );

    // Save outgoing dispatch record to Cloud Firestore for lifecycle tracking
    if (messageId) {
      try {
        const db = admin.firestore();
        const isoNow = new Date().toISOString();
        await db.collection("whatsappMessages").doc(messageId).set({
          messageId,
          userId: userId || null,
          recipientPhone: recipient,
          type: options.type,
          templateName: options.type === "template" ? options.template?.name : null,
          templateLanguage: options.type === "template" ? options.template?.language?.code : null,
          status: "accepted",
          statusHistory: [
            {
              status: "accepted",
              timestamp: isoNow,
              details: "Accepted by Meta Cloud API and enqueued for delivery",
            },
          ],
          metaAcceptedAt: admin.firestore.FieldValue.serverTimestamp(),
          deliveredAt: null,
          readAt: null,
          failedAt: null,
          error: null,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp(),
        }, { merge: true });
      } catch (dbErr) {
        console.warn(`[WhatsApp Outgoing] Warning: Could not persist initial message record to Firestore:`, dbErr);
      }
    }

    return {
      success: true,
      messageId,
      status: "accepted",
      deliveryStage: "queued_with_meta",
      contacts,
    };
  } catch (err: unknown) {
    const errMessage = err instanceof Error ? err.message : "Network error during WhatsApp API dispatch";
    console.error(`[WhatsApp Outgoing Exception] ${errMessage}`);
    return {
      success: false,
      error: errMessage,
    };
  }
}
