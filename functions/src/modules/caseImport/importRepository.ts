import * as admin from "firebase-admin";
import { NormalizedECourtsCase } from "../../integrations/ecourts/ecourtsTypes";
import { normalizeCnr } from "../../integrations/ecourts/ecourtsMapper";

export interface CaseOverrides {
  title?: string;
  caseNumber?: string;
  caseType?: string;
  courtName?: string;
  judge?: string;
  nextHearingDate?: string | null;
  petitioner?: string;
  respondent?: string;
  clientId?: string;
  clientName?: string;
  clientPhone?: string;
}

export async function findExistingCaseByCnr(
  uid: string,
  rawCnr: string
): Promise<{ id: string; caseNumber: string; title: string } | null> {
  const cnr = normalizeCnr(rawCnr);
  if (!cnr) return null;

  const db = admin.firestore();
  const snap = await db
    .collection("cases")
    .where("userId", "==", uid)
    .where("cnrNumber", "==", cnr)
    .limit(1)
    .get();

  if (snap.empty) return null;
  const doc = snap.docs[0];
  const data = doc.data() || {};
  return {
    id: doc.id,
    caseNumber: String(data.number || data.caseNumber || cnr),
    title: String(data.title || ""),
  };
}

export async function saveImportedCaseTransactional(
  uid: string,
  normalized: NormalizedECourtsCase,
  overrides: CaseOverrides = {}
): Promise<{ caseId: string; duplicate: boolean; existingCaseId?: string }> {
  const db = admin.firestore();
  const cnr = normalizeCnr(normalized.cnrNumber);

  const petitioner =
    overrides.petitioner?.trim() ||
    normalized.petitioners[0] ||
    "Petitioner (Not available)";
  const respondent =
    overrides.respondent?.trim() ||
    normalized.respondents[0] ||
    "Respondent (Not available)";
  const title =
    overrides.title?.trim() || `${petitioner} vs ${respondent}`;
  const caseNumber =
    overrides.caseNumber?.trim() || normalized.caseNumber || cnr;
  const caseType =
    overrides.caseType?.trim() || normalized.caseType || "Civil Litigation";
  const courtName =
    overrides.courtName?.trim() || normalized.courtName || "Court";
  const judge =
    overrides.judge?.trim() || normalized.judge || "Presiding Judge";
  const nextHearing =
    overrides.nextHearingDate !== undefined
      ? overrides.nextHearingDate || "None"
      : normalized.nextHearingDate || "None";

  const result = await db.runTransaction(async (tx) => {
    const dupQuery = db
      .collection("cases")
      .where("userId", "==", uid)
      .where("cnrNumber", "==", cnr)
      .limit(1);
    const dupSnap = await tx.get(dupQuery);

    if (!dupSnap.empty) {
      return {
        caseId: dupSnap.docs[0].id,
        duplicate: true,
        existingCaseId: dupSnap.docs[0].id,
      };
    }

    const caseRef = db.collection("cases").doc();
    const nowIso = new Date().toISOString();
    const statusLower = normalized.caseStatus.toLowerCase();
    const appStatus = statusLower.includes("dispos")
      ? "disposed"
      : statusLower.includes("pend")
      ? "pending"
      : "active";

    tx.set(caseRef, {
      userId: uid,
      createdBy: uid,
      number: caseNumber,
      caseNumber,
      cnrNumber: cnr,
      title,
      type: caseType,
      caseType,
      court: courtName,
      courtName,
      courtCode: normalized.courtCode,
      state: normalized.state,
      district: normalized.district,
      judge,
      judgeInit: judge.charAt(0).toUpperCase() || "J",
      hearing: nextHearing,
      nextHearingDate: nextHearing,
      hearingTime: nextHearing !== "None" ? "10:00 AM" : "",
      status: appStatus,
      caseStatus: normalized.caseStatus,
      stage: normalized.stage || normalized.caseStatus,
      priority: "Regular",
      urgent: false,
      parties: {
        petitioner,
        respondent,
      },
      petitioners: normalized.petitioners,
      respondents: normalized.respondents,
      advocates: normalized.advocates,
      filingDate: normalized.filingDate,
      registrationDate: normalized.registrationDate,
      orders: normalized.orders,
      clientId: overrides.clientId || "",
      clientName: overrides.clientName || "",
      clientPhone: overrides.clientPhone || "",
      source: "ecourtsindia",
      sourceLastFetchedAt: normalized.sourceLastFetchedAt,
      sourceRequestId: normalized.sourceRequestId,
      createdAt: nowIso,
      updatedAt: nowIso,
    });

    const auditRef = db
      .collection("users")
      .doc(uid)
      .collection("caseImports")
      .doc();
    tx.set(auditRef, {
      ownerId: uid,
      caseId: caseRef.id,
      cnrNumber: cnr,
      caseNumber,
      source: "ecourtsindia",
      sourceRequestId: normalized.sourceRequestId,
      importedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    return { caseId: caseRef.id, duplicate: false };
  });

  // Persist hearing history entries into cases/{caseId}/diary outside transaction
  if (!result.duplicate && normalized.hearingHistory.length > 0) {
    const batch = db.batch();
    const diaryCol = db.collection("cases").doc(result.caseId).collection("diary");
    const nowIso = new Date().toISOString();
    for (const entry of normalized.hearingHistory.slice(0, 40)) {
      const ref = diaryCol.doc();
      batch.set(ref, {
        caseId: result.caseId,
        userId: uid,
        date: entry.date,
        stage: entry.stage || "Hearing",
        purpose: entry.purpose || "",
        business: entry.business || entry.purpose || "",
        judge: entry.judge || "",
        adjourned: false,
        source: "ecourts",
        createdAt: nowIso,
      });
    }
    await batch.commit();
  }

  return result;
}
