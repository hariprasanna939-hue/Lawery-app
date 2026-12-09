import * as crypto from "crypto";
import * as admin from "firebase-admin";
import { Request, Response } from "express";
import {
  WHATSAPP_VERIFY_TOKEN,
  WHATSAPP_APP_SECRET,
  resolveSecretValue,
} from "../config/secrets";
import {
  WebhookIncomingMessage,
  WebhookStatusUpdate,
} from "./types";
import { maskPhone } from "./sendMessage";

/**
 * Timing-safe string equality comparison to prevent timing attacks
 */
export function timingSafeCompare(a: string, b: string): boolean {
  if (typeof a !== "string" || typeof b !== "string") {
    return false;
  }
  const bufA = Buffer.from(a, "utf8");
  const bufB = Buffer.from(b, "utf8");
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Validates Meta's X-Hub-Signature-256 header using raw request buffer
 */
export function verifyMetaSignature(
  rawBody: Buffer | string | undefined,
  signatureHeader: string | undefined,
  appSecret: string
): boolean {
  if (!signatureHeader || !appSecret) {
    return false;
  }

  const expectedPrefix = "sha256=";
  if (!signatureHeader.startsWith(expectedPrefix)) {
    return false;
  }

  const receivedSignature = signatureHeader.slice(expectedPrefix.length);
  const payloadBuffer = Buffer.isBuffer(rawBody)
    ? rawBody
    : Buffer.from(typeof rawBody === "string" ? rawBody : JSON.stringify(rawBody || {}), "utf8");

  const computedSignature = crypto
    .createHmac("sha256", appSecret)
    .update(payloadBuffer)
    .digest("hex");

  return timingSafeCompare(receivedSignature, computedSignature);
}

/**
 * Normalizes phone numbers for matching against lawyer client records
 */
function normalizePhoneForLookup(rawPhone: string): string {
  return rawPhone.replace(/\D/g, "");
}

/**
 * Handles Meta Webhook Verification GET requests
 */
export function handleWebhookVerification(req: Request, res: Response): void {
  const mode = req.query["hub.mode"] as string;
  const token = req.query["hub.verify_token"] as string;
  const challenge = req.query["hub.challenge"] as string;

  const configuredToken = resolveSecretValue(WHATSAPP_VERIFY_TOKEN, "WHATSAPP_VERIFY_TOKEN");

  if (mode === "subscribe" && token && configuredToken) {
    if (timingSafeCompare(token.trim(), configuredToken.trim())) {
      console.log("[WhatsApp Webhook] Verification successful for Meta challenge.");
      res.status(200).setHeader("Content-Type", "text/plain").send(String(challenge));
      return;
    }
  }

  console.warn("[WhatsApp Webhook] Verification failed: Token mismatch or invalid mode.");
  res.status(403).send("Forbidden: Invalid verification token");
}

/**
 * Handles incoming Meta WhatsApp Webhook POST events
 */
export async function handleWebhookEvent(
  req: Request & { rawBody?: Buffer },
  res: Response
): Promise<void> {
  const appSecret = resolveSecretValue(WHATSAPP_APP_SECRET, "WHATSAPP_APP_SECRET");
  const signature = req.headers["x-hub-signature-256"] as string | undefined;

  // Signature validation: In production with appSecret configured, verify HMAC
  if (appSecret) {
    const isSignatureValid = verifyMetaSignature(req.rawBody, signature, appSecret);
    if (!isSignatureValid) {
      console.warn("[WhatsApp Webhook] Signature verification failed: Rejecting unauthorized POST event.");
      res.status(401).send("Unauthorized: Invalid signature");
      return;
    }
  }

  const body = req.body as Record<string, unknown>;

  if (body.object !== "whatsapp_business_account") {
    res.status(404).send("Not Found");
    return;
  }

  // Acknowledge receipt to Meta immediately within required SLA
  res.status(200).send("EVENT_RECEIVED");

  try {
    const db = admin.firestore();
    const entries = Array.isArray(body.entry) ? body.entry : [];

    for (const entry of entries) {
      const changes = Array.isArray(entry.changes) ? entry.changes : [];
      for (const change of changes) {
        const val = change.value as Record<string, unknown>;
        if (!val) continue;

        // 1. Process Incoming Messages from Clients
        if (Array.isArray(val.messages)) {
          for (const rawMsg of val.messages) {
            const msg = rawMsg as WebhookIncomingMessage;
            if (!msg.id || !msg.from) continue;

            const messageDocRef = db.collection("whatsappInbox").doc(msg.id);
            const existingDoc = await messageDocRef.get();
            if (existingDoc.exists) {
              // Deduplicated: message already ingested
              continue;
            }

            const senderDigits = normalizePhoneForLookup(msg.from);
            const last10 = senderDigits.slice(-10);

            // Lookup client association across lawyer portfolios
            let lawyerId: string | null = null;
            let clientId: string | null = null;
            let clientName: string | null = null;

            try {
              const clientSnap = await db
                .collection("clients")
                .where("phone", "==", msg.from)
                .limit(1)
                .get();

              if (!clientSnap.empty) {
                const cDoc = clientSnap.docs[0];
                const cData = cDoc.data();
                lawyerId = cData.userId || null;
                clientId = cDoc.id;
                clientName = cData.name || null;
              } else if (last10.length === 10) {
                const allClients = await db.collection("clients").limit(50).get();
                for (const cDoc of allClients.docs) {
                  const cData = cDoc.data();
                  const cPhoneDigits = normalizePhoneForLookup(cData.phone || "");
                  if (cPhoneDigits.endsWith(last10)) {
                    lawyerId = cData.userId || null;
                    clientId = cDoc.id;
                    clientName = cData.name || null;
                    break;
                  }
                }
              }
            } catch {
              // Non-blocking lookup fallback
            }

            const messageText = msg.text?.body || (msg.type ? `[${msg.type} message]` : "");

            console.log(
              `[WhatsApp Webhook Incoming] Received message from ${maskPhone(msg.from)} (id=${msg.id})`
            );

            // Save incoming message in whatsappInbox
            await messageDocRef.set({
              messageId: msg.id,
              from: msg.from,
              senderPhone: senderDigits,
              text: messageText,
              type: msg.type || "text",
              rawTimestamp: msg.timestamp,
              lawyerId,
              clientId,
              clientName,
              createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });

            // Update conversations thread
            const convKey = `${lawyerId || "unassigned"}_${senderDigits}`;
            const convRef = db.collection("whatsappConversations").doc(convKey);
            await convRef.set(
              {
                conversationId: convKey,
                lawyerId,
                clientId,
                clientPhone: msg.from,
                clientName: clientName || "Client " + msg.from,
                lastMessage: messageText,
                lastMessageTime: admin.firestore.FieldValue.serverTimestamp(),
                unreadCount: admin.firestore.FieldValue.increment(1),
                updatedAt: admin.firestore.FieldValue.serverTimestamp(),
              },
              { merge: true }
            );

            // Notify advocate in-app if client was matched to a lawyer
            if (lawyerId) {
              await db.collection("notifications").add({
                userId: lawyerId,
                title: `WhatsApp: ${clientName || msg.from}`,
                message: messageText.length > 80 ? messageText.slice(0, 77) + "..." : messageText,
                time: "Just now",
                type: "client",
                isRead: false,
                createdAt: admin.firestore.FieldValue.serverTimestamp(),
              });
            }
          }
        }

        // 2. Process Delivery Status Updates (sent, delivered, read, failed)
        if (Array.isArray(val.statuses)) {
          for (const rawStatus of val.statuses) {
            const statusUpdate = rawStatus as WebhookStatusUpdate;
            if (!statusUpdate.id || !statusUpdate.status) continue;

            const messageId = statusUpdate.id;
            const newStatus = statusUpdate.status;
            const recipientId = statusUpdate.recipient_id || "";
            const rawTimestamp = statusUpdate.timestamp || String(Math.floor(Date.now() / 1000));
            const statusIso = new Date(Number(rawTimestamp) * 1000).toISOString();

            // Extract detailed error information if present
            let errorSummary: {
              code: number;
              title: string;
              message?: string;
              details?: string;
            } | null = null;

            if (Array.isArray(statusUpdate.errors) && statusUpdate.errors.length > 0) {
              const firstErr = statusUpdate.errors[0];
              errorSummary = {
                code: firstErr.code,
                title: firstErr.title || "Delivery Failed",
                message: firstErr.message || firstErr.title || "Meta undeliverable notice",
                details: firstErr.error_data?.details || undefined,
              };
            }

            // Safe diagnostic logging (No secrets or tokens logged)
            if (newStatus === "failed") {
              console.warn(
                `[WhatsApp Webhook Status] Message ${messageId} to ${maskPhone(recipientId)} FAILED. ` +
                `Meta Error Code: ${errorSummary?.code} (${errorSummary?.title}) - ${errorSummary?.message || ""} ` +
                `${errorSummary?.details ? `Details: ${errorSummary.details}` : ""}`
              );
            } else {
              console.log(
                `[WhatsApp Webhook Status] Message ${messageId} to ${maskPhone(recipientId)}: ${newStatus.toUpperCase()} at ${statusIso}`
              );
            }

            // Idempotent write #1: Status audit trail in whatsappMessageStatus/{messageId}_{status}
            const statusDocRef = db
              .collection("whatsappMessageStatus")
              .doc(`${messageId}_${newStatus}`);

            await statusDocRef.set({
              messageId,
              status: newStatus,
              recipientId,
              timestamp: rawTimestamp,
              isoTimestamp: statusIso,
              errors: statusUpdate.errors || null,
              errorSummary,
              createdAt: admin.firestore.FieldValue.serverTimestamp(),
            });

            // Idempotent write #2: Primary document in whatsappMessages/{messageId}
            const messageRef = db.collection("whatsappMessages").doc(messageId);
            const updatePayload: Record<string, unknown> = {
              messageId,
              status: newStatus,
              recipientPhone: recipientId,
              lastStatusTimestamp: statusIso,
              updatedAt: admin.firestore.FieldValue.serverTimestamp(),
              statusHistory: admin.firestore.FieldValue.arrayUnion({
                status: newStatus,
                timestamp: statusIso,
                error: errorSummary,
              }),
            };

            if (newStatus === "sent") {
              updatePayload.sentAt = admin.firestore.FieldValue.serverTimestamp();
            } else if (newStatus === "delivered") {
              updatePayload.deliveredAt = admin.firestore.FieldValue.serverTimestamp();
            } else if (newStatus === "read") {
              updatePayload.readAt = admin.firestore.FieldValue.serverTimestamp();
            } else if (newStatus === "failed") {
              updatePayload.failedAt = admin.firestore.FieldValue.serverTimestamp();
              updatePayload.error = errorSummary;
            }

            await messageRef.set(updatePayload, { merge: true });
          }
        }
      }
    }
  } catch (err) {
    console.error("[WhatsApp Webhook Error] Error processing webhook batch:", err);
  }
}
