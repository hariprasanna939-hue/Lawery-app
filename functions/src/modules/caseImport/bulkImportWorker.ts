import * as admin from "firebase-admin";
import { fetchCaseByCnr, searchCasesV2 } from "../../integrations/ecourts/ecourtsEndpoints";
import { normalizeCnr } from "../../integrations/ecourts/ecourtsMapper";
import {
  findExistingCaseByCnr,
  saveImportedCaseTransactional,
} from "./importRepository";

export type BulkImportMethod = "cnr" | "case_number";

export interface BulkRowInput {
  rowNumber: number;
  cnr?: string;
  state?: string;
  district?: string;
  court?: string;
  caseType?: string;
  caseNumber?: string;
  filingYear?: string;
}

const MAX_ROWS_PER_JOB = 250;
const CONCURRENCY = 3;

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

export async function createBulkImportJob(
  uid: string,
  params: {
    fileName: string;
    importMethod: BulkImportMethod;
    rows: BulkRowInput[];
  }
) {
  if (!Array.isArray(params.rows) || params.rows.length === 0) {
    throw new Error("Import file contains no rows.");
  }
  if (params.rows.length > MAX_ROWS_PER_JOB) {
    throw new Error(`Maximum ${MAX_ROWS_PER_JOB} rows allowed per bulk import job.`);
  }

  const db = admin.firestore();
  const jobRef = db
    .collection("users")
    .doc(uid)
    .collection("bulkImportJobs")
    .doc();

  const seenRefs = new Set<string>();
  let validRows = 0;
  let invalidRows = 0;
  let duplicateRows = 0;
  let existingRows = 0;

  const preparedRows = await Promise.all(
    params.rows.map(async (row) => {
      const rowId = `row_${String(row.rowNumber).padStart(4, "0")}`;
      let validationStatus: "valid" | "invalid" | "duplicate" | "already_exists" = "valid";
      let reason = "";
      let normalizedCnr = "";
      let inputRef = "";

      if (params.importMethod === "cnr") {
        normalizedCnr = normalizeCnr(row.cnr || "");
        inputRef = normalizedCnr || (row.cnr || "").trim();
        if (normalizedCnr.length < 10 || normalizedCnr.length > 24) {
          validationStatus = "invalid";
          reason = "Invalid CNR format";
        } else if (seenRefs.has(normalizedCnr)) {
          validationStatus = "duplicate";
          reason = "Duplicate CNR in uploaded file";
        } else {
          seenRefs.add(normalizedCnr);
          const existing = await findExistingCaseByCnr(uid, normalizedCnr);
          if (existing) {
            validationStatus = "already_exists";
            reason = `Already exists as ${existing.caseNumber}`;
          }
        }
      } else {
        const key = `${row.state || ""}|${row.court || ""}|${row.caseType || ""}|${row.caseNumber || ""}|${row.filingYear || ""}`.toUpperCase();
        inputRef = `${row.caseType || ""} ${row.caseNumber || ""}/${row.filingYear || ""}`.trim();
        if (!row.court?.trim() || !row.caseNumber?.trim() || !row.filingYear?.trim()) {
          validationStatus = "invalid";
          reason = "Court, case number, and filing year are required";
        } else if (seenRefs.has(key)) {
          validationStatus = "duplicate";
          reason = "Duplicate case search in uploaded file";
        } else {
          seenRefs.add(key);
        }
      }

      if (validationStatus === "valid") validRows += 1;
      else if (validationStatus === "invalid") invalidRows += 1;
      else if (validationStatus === "duplicate") duplicateRows += 1;
      else if (validationStatus === "already_exists") existingRows += 1;

      return {
        rowId,
        rowNumber: row.rowNumber,
        inputRef,
        cnrNumber: normalizedCnr,
        state: row.state?.trim() || "",
        district: row.district?.trim() || "",
        court: row.court?.trim() || "",
        caseType: row.caseType?.trim() || "",
        caseNumber: row.caseNumber?.trim() || "",
        filingYear: row.filingYear?.trim() || "",
        validationStatus,
        reason,
        importStatus: validationStatus === "valid" ? "ready" : "skipped",
        caseId: null as string | null,
        parties: "",
      };
    })
  );

  const jobDoc = {
    ownerId: uid,
    fileName: params.fileName.slice(0, 120),
    importMethod: params.importMethod,
    status: "awaiting_confirmation",
    totalRows: params.rows.length,
    validRows,
    invalidRows,
    duplicateRows,
    existingRows,
    successfulRows: 0,
    failedRows: 0,
    processedRows: 0,
    estimatedLookups: validRows,
    createdAt: admin.firestore.FieldValue.serverTimestamp(),
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  };

  await jobRef.set(jobDoc);

  // Batch write rows (chunks of 400)
  for (let i = 0; i < preparedRows.length; i += 400) {
    const batch = db.batch();
    for (const r of preparedRows.slice(i, i + 400)) {
      batch.set(jobRef.collection("rows").doc(r.rowId), r);
    }
    await batch.commit();
  }

  return {
    jobId: jobRef.id,
    ...jobDoc,
    rows: preparedRows,
  };
}

export async function processBulkImportJob(
  uid: string,
  jobId: string,
  options: { selectedRowIds?: string[]; retryFailedOnly?: boolean } = {}
) {
  const db = admin.firestore();
  const jobRef = db.collection("users").doc(uid).collection("bulkImportJobs").doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new Error("Bulk import job not found.");

  const jobData = jobSnap.data() || {};
  if (jobData.ownerId !== uid) throw new Error("Forbidden.");
  if (jobData.status === "cancelled") {
    return { jobId, status: "cancelled" };
  }

  await jobRef.update({
    status: "processing",
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  const rowsSnap = await jobRef.collection("rows").orderBy("rowNumber", "asc").get();
  const targetDocs = rowsSnap.docs.filter((d) => {
    const r = d.data();
    if (options.retryFailedOnly) return r.importStatus === "failed";
    if (options.selectedRowIds && options.selectedRowIds.length > 0) {
      return options.selectedRowIds.includes(d.id) && r.importStatus !== "imported";
    }
    return r.validationStatus === "valid" && r.importStatus !== "imported";
  });

  let successfulRows = Number(jobData.successfulRows || 0);
  let failedRows = options.retryFailedOnly ? 0 : Number(jobData.failedRows || 0);
  let processedRows = Number(jobData.processedRows || 0);

  for (let i = 0; i < targetDocs.length; i += CONCURRENCY) {
    const freshJob = await jobRef.get();
    if (freshJob.data()?.status === "cancelled") break;

    const chunk = targetDocs.slice(i, i + CONCURRENCY);
    await Promise.all(
      chunk.map(async (rowDoc) => {
        const r = rowDoc.data();
        try {
          let targetCnr = String(r.cnrNumber || "");

          if (jobData.importMethod === "case_number" && !targetCnr) {
            const searchRes = await searchCasesV2({
              stateCode: r.state || undefined,
              districtCode: r.district || undefined,
              courtCode: r.court || undefined,
              caseType: r.caseType || undefined,
              caseNumber: r.caseNumber || undefined,
              filingYear: r.filingYear || undefined,
              pageSize: 5,
            });
            if (searchRes.results.length === 0) {
              throw new Error("No matching case found for search criteria");
            }
            if (searchRes.results.length > 1) {
              throw new Error(
                `Ambiguous match (${searchRes.results.length} cases found); import individually`
              );
            }
            targetCnr = searchRes.results[0].cnrNumber;
          }

          const normalized = await fetchCaseByCnr(targetCnr);
          const saved = await saveImportedCaseTransactional(uid, normalized);

          await rowDoc.ref.update({
            cnrNumber: normalized.cnrNumber,
            caseNumber: normalized.caseNumber,
            court: normalized.courtName,
            parties: `${normalized.petitioners[0] || "Petitioner"} vs ${normalized.respondents[0] || "Respondent"}`,
            importStatus: saved.duplicate ? "already_exists" : "imported",
            caseId: saved.caseId,
            reason: saved.duplicate ? "Already existed in portfolio" : "Imported",
          });
          if (!saved.duplicate) successfulRows += 1;
        } catch (err: unknown) {
          failedRows += 1;
          await rowDoc.ref.update({
            importStatus: "failed",
            reason: err instanceof Error ? err.message : "Import failed",
          });
        } finally {
          processedRows += 1;
        }
      })
    );

    await jobRef.update({
      processedRows,
      successfulRows,
      failedRows,
      updatedAt: admin.firestore.FieldValue.serverTimestamp(),
    });

    if (i + CONCURRENCY < targetDocs.length) {
      await sleep(250);
    }
  }

  const finalSnap = await jobRef.get();
  const finalStatus =
    finalSnap.data()?.status === "cancelled"
      ? "cancelled"
      : failedRows > 0 && successfulRows > 0
      ? "partially_completed"
      : failedRows > 0 && successfulRows === 0
      ? "failed"
      : "completed";

  await jobRef.update({
    status: finalStatus,
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });

  return {
    jobId,
    status: finalStatus,
    successfulRows,
    failedRows,
    processedRows,
  };
}

export async function getBulkImportJob(uid: string, jobId: string) {
  const db = admin.firestore();
  const jobRef = db.collection("users").doc(uid).collection("bulkImportJobs").doc(jobId);
  const jobSnap = await jobRef.get();
  if (!jobSnap.exists) throw new Error("Bulk import job not found.");

  const rowsSnap = await jobRef.collection("rows").orderBy("rowNumber", "asc").get();
  return {
    jobId: jobSnap.id,
    ...jobSnap.data(),
    rows: rowsSnap.docs.map((d) => ({ rowId: d.id, ...d.data() })),
  };
}

export async function cancelBulkImportJob(uid: string, jobId: string) {
  const db = admin.firestore();
  const jobRef = db.collection("users").doc(uid).collection("bulkImportJobs").doc(jobId);
  await jobRef.update({
    status: "cancelled",
    updatedAt: admin.firestore.FieldValue.serverTimestamp(),
  });
  return { jobId, status: "cancelled" };
}
