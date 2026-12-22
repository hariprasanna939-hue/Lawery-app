import * as admin from "firebase-admin";
import { onRequest } from "firebase-functions/v2/https";
import { ALL_WHATSAPP_SECRETS, ECI_API_KEY } from "./config/secrets";
import { EciApiError } from "./integrations/ecourts/ecourtsClient";
import {
  fetchCaseByCnr,
  fetchCourtReferenceData,
  queueCaseRefresh,
  searchCasesV2,
} from "./integrations/ecourts/ecourtsEndpoints";
import {
  findExistingCaseByCnr,
  saveImportedCaseTransactional,
} from "./modules/caseImport/importRepository";
import {
  cancelBulkImportJob,
  createBulkImportJob,
  getBulkImportJob,
  processBulkImportJob,
} from "./modules/caseImport/bulkImportWorker";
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

async function verifyFirebaseCaller(
  req: { headers?: { authorization?: string } }
): Promise<{ uid: string } | null> {
  const authHeader = req.headers?.authorization || "";
  if (!authHeader.startsWith("Bearer ")) {
    return null;
  }
  const idToken = authHeader.slice(7).trim();
  if (!idToken) return null;
  try {
    const decoded = await admin.auth().verifyIdToken(idToken);
    return { uid: decoded.uid };
  } catch {
    return null;
  }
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
      const caller = await verifyFirebaseCaller(req);
      if (!caller) {
        res.status(401).json({ error: "Unauthorized: Valid Firebase ID token required" });
        return;
      }

      const options = req.body as SendWhatsAppMessageOptions;
      if (!options || !options.to || !options.type) {
        res.status(400).json({ error: "Missing required fields: to, type" });
        return;
      }

      const result = await sendWhatsAppMessage(options, caller.uid);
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
      const caller = await verifyFirebaseCaller(req);
      if (!caller) {
        res.status(401).json({ error: "Unauthorized: Valid Firebase ID token required" });
        return;
      }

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
      if (data?.userId && data.userId !== caller.uid) {
        res.status(403).json({ error: "Forbidden: You do not own this message record" });
        return;
      }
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

// ===============================================================
// eCourtsIndia Partner API & Case Import Endpoints (Authenticated)
// ===============================================================

function handleEciError(res: { status: (code: number) => { json: (body: unknown) => void } }, err: unknown) {
  if (err instanceof EciApiError) {
    res.status(err.statusCode).json({
      error: err.message,
      requestId: err.requestId,
    });
    return;
  }
  res.status(500).json({
    error: err instanceof Error ? err.message : "Internal case-import error",
  });
}

export const eciGetCourtReferenceData = onRequest(
  { secrets: [ECI_API_KEY], cors: true },
  async (req, res) => {
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const level = ((req.query.level as string) || (req.body?.level as string) || "states") as
        | "states"
        | "districts"
        | "courts"
        | "case_types";
      const stateCode = (req.query.stateCode as string) || (req.body?.stateCode as string);
      const districtCode = (req.query.districtCode as string) || (req.body?.districtCode as string);
      const options = await fetchCourtReferenceData({ level, stateCode, districtCode });
      res.status(200).json({ options });
    } catch (err) {
      handleEciError(res, err);
    }
  }
);

export const eciSearchCases = onRequest(
  { secrets: [ECI_API_KEY], cors: true },
  async (req, res) => {
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const body = (req.body || {}) as Record<string, string | number | undefined>;
      const data = await searchCasesV2({
        stateCode: body.stateCode as string | undefined,
        districtCode: body.districtCode as string | undefined,
        courtCode: body.courtCode as string | undefined,
        caseType: body.caseType as string | undefined,
        caseNumber: body.caseNumber as string | undefined,
        filingYear: body.filingYear as string | undefined,
        query: body.query as string | undefined,
        pageSize: body.pageSize ? Number(body.pageSize) : 20,
        page: body.page ? Number(body.page) : 1,
      });
      res.status(200).json(data);
    } catch (err) {
      handleEciError(res, err);
    }
  }
);

export const eciGetCaseByCnr = onRequest(
  { secrets: [ECI_API_KEY], cors: true },
  async (req, res) => {
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const cnr = String((req.query.cnr as string) || (req.body?.cnr as string) || "");
      const [caseData, existing] = await Promise.all([
        fetchCaseByCnr(cnr),
        findExistingCaseByCnr(caller.uid, cnr),
      ]);
      res.status(200).json({
        caseData,
        existingCase: existing,
      });
    } catch (err) {
      handleEciError(res, err);
    }
  }
);

export const eciImportCase = onRequest(
  { secrets: [ECI_API_KEY], cors: true },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method Not Allowed" });
      return;
    }
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const { cnr, caseData, overrides } = (req.body || {}) as {
        cnr?: string;
        caseData?: Parameters<typeof saveImportedCaseTransactional>[1];
        overrides?: Parameters<typeof saveImportedCaseTransactional>[2];
      };
      const normalized = caseData || (cnr ? await fetchCaseByCnr(cnr) : null);
      if (!normalized) {
        res.status(400).json({ error: "Missing cnr or normalized caseData" });
        return;
      }
      const saved = await saveImportedCaseTransactional(caller.uid, normalized, overrides);
      res.status(200).json(saved);
    } catch (err) {
      handleEciError(res, err);
    }
  }
);

export const eciRefreshCase = onRequest(
  { secrets: [ECI_API_KEY], cors: true },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method Not Allowed" });
      return;
    }
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const cnr = String(req.body?.cnr || "");
      const result = await queueCaseRefresh(cnr);
      res.status(202).json(result);
    } catch (err) {
      handleEciError(res, err);
    }
  }
);

export const eciCreateBulkImportJob = onRequest(
  { cors: true },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method Not Allowed" });
      return;
    }
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const job = await createBulkImportJob(caller.uid, req.body);
      res.status(201).json(job);
    } catch (err) {
      handleEciError(res, err);
    }
  }
);

export const eciGetBulkImportJob = onRequest(
  { cors: true },
  async (req, res) => {
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const jobId = String((req.query.jobId as string) || (req.body?.jobId as string) || "");
      const job = await getBulkImportJob(caller.uid, jobId);
      res.status(200).json(job);
    } catch (err) {
      handleEciError(res, err);
    }
  }
);

export const eciProcessBulkImportJob = onRequest(
  { secrets: [ECI_API_KEY], cors: true, timeoutSeconds: 300 },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method Not Allowed" });
      return;
    }
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const { jobId, selectedRowIds } = req.body || {};
      const result = await processBulkImportJob(caller.uid, String(jobId), {
        selectedRowIds,
      });
      res.status(200).json(result);
    } catch (err) {
      handleEciError(res, err);
    }
  }
);

export const eciRetryBulkImportFailures = onRequest(
  { secrets: [ECI_API_KEY], cors: true, timeoutSeconds: 300 },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method Not Allowed" });
      return;
    }
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const { jobId } = req.body || {};
      const result = await processBulkImportJob(caller.uid, String(jobId), {
        retryFailedOnly: true,
      });
      res.status(200).json(result);
    } catch (err) {
      handleEciError(res, err);
    }
  }
);

export const eciCancelBulkImportJob = onRequest(
  { cors: true },
  async (req, res) => {
    if (req.method !== "POST") {
      res.status(405).json({ error: "Method Not Allowed" });
      return;
    }
    const caller = await verifyFirebaseCaller(req);
    if (!caller) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    try {
      const { jobId } = req.body || {};
      const result = await cancelBulkImportJob(caller.uid, String(jobId));
      res.status(200).json(result);
    } catch (err) {
      handleEciError(res, err);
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
