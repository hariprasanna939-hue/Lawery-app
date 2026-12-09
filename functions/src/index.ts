import * as admin from "firebase-admin";
import { onRequest } from "firebase-functions/v2/https";
import { ALL_WHATSAPP_SECRETS } from "./config/secrets";
import {
  handleWebhookVerification,
  handleWebhookEvent,
} from "./whatsapp/webhook";
import {
  sendWhatsAppMessage,
} from "./whatsapp/sendMessage";
import { SendWhatsAppMessageOptions } from "./whatsapp/types";

// Initialize Firebase Admin SDK
if (!admin.apps.length) {
  admin.initializeApp();
}

/**
 * Meta WhatsApp Cloud API Webhook endpoint (GET for verification, POST for events)
 */
export const whatsappWebhook = onRequest(
  {
    secrets: ALL_WHATSAPP_SECRETS,
    cors: true,
  },
  async (req, res) => {
    if (req.method === "GET") {
      handleWebhookVerification(req, res);
      return;
    }

    if (req.method === "POST") {
      await handleWebhookEvent(req, res);
      return;
    }

    res.status(405).send("Method Not Allowed");
  }
);

/**
 * HTTPS endpoint to dispatch an outgoing WhatsApp message
 */
export const sendWhatsAppNotification = onRequest(
  {
    secrets: ALL_WHATSAPP_SECRETS,
    cors: true,
  },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method Not Allowed" });
      return;
    }

    try {
      const options = req.body as SendWhatsAppMessageOptions;
      if (!options || !options.to || !options.type) {
        res.status(400).json({ error: "Missing required fields: to, type" });
        return;
      }

      const result = await sendWhatsAppMessage(options);
      if (result.success) {
        res.status(200).json(result);
      } else {
        res.status(400).json(result);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Internal error";
      res.status(500).json({ error: msg });
    }
  }
);

/**
 * HTTPS endpoint to check live WhatsApp message delivery status from Firestore
 */
export const getWhatsAppDeliveryStatus = onRequest(
  {
    cors: true,
  },
  async (req, res) => {
    const rawId = (req.query.messageId as string) || (req.body?.messageId as string);
    if (!rawId || typeof rawId !== "string") {
      res.status(400).json({ error: "Missing required parameter: messageId" });
      return;
    }

    try {
      const db = admin.firestore();
      const docSnap = await db.collection("whatsappMessages").doc(rawId.trim()).get();

      if (!docSnap.exists) {
        res.status(404).json({
          found: false,
          messageId: rawId.trim(),
          status: "unknown",
          note: "Message ID not found in database or not yet ingested from Meta webhook.",
        });
        return;
      }

      const data = docSnap.data();
      res.status(200).json({
        found: true,
        messageId: rawId.trim(),
        status: data?.status || "accepted",
        recipientPhone: data?.recipientPhone,
        error: data?.error || null,
        statusHistory: data?.statusHistory || [],
        timestamps: {
          accepted: data?.createdAt,
          sent: data?.sentAt,
          delivered: data?.deliveredAt,
          read: data?.readAt,
          failed: data?.failedAt,
        },
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Internal error";
      res.status(500).json({ error: msg });
    }
  }
);

// Re-export services for programmatic use within functions
export { sendWhatsAppMessage, maskPhone } from "./whatsapp/sendMessage";
export {
  handleWebhookVerification,
  handleWebhookEvent,
  verifyMetaSignature,
  timingSafeCompare,
} from "./whatsapp/webhook";
