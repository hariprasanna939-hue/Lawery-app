import { ECI_API_BASE_URL, ECI_API_KEY, resolveSecretValue } from "../../config/secrets";
import { EciApiEnvelope } from "./ecourtsTypes";

export class EciApiError extends Error {
  readonly statusCode: number;
  readonly requestId: string | null;
  readonly retryable: boolean;

  constructor(
    message: string,
    statusCode: number,
    requestId: string | null = null,
    retryable = false
  ) {
    super(message);
    this.name = "EciApiError";
    this.statusCode = statusCode;
    this.requestId = requestId;
    this.retryable = retryable;
  }
}

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export async function eciRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST";
    query?: Record<string, string | number | undefined>;
    timeoutMs?: number;
    maxRetries?: number;
  } = {}
): Promise<EciApiEnvelope<T>> {
  const apiKey = resolveSecretValue(ECI_API_KEY, "ECI_API_KEY");
  if (!apiKey) {
    throw new EciApiError(
      "eCourtsIndia API key is not configured on the backend.",
      503,
      null,
      false
    );
  }

  const method = options.method || "GET";
  const timeoutMs = options.timeoutMs ?? 15000;
  // Never auto-retry POST requests to avoid duplicate charges or duplicate queue actions
  const maxRetries = method === "GET" ? (options.maxRetries ?? 2) : 0;

  const url = new URL(path, ECI_API_BASE_URL);
  if (options.query) {
    for (const [k, v] of Object.entries(options.query)) {
      if (v !== undefined && String(v).trim() !== "") {
        url.searchParams.set(k, String(v).trim());
      }
    }
  }

  let lastError: EciApiError | null = null;

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const response = await fetch(url.toString(), {
        method,
        headers: {
          Authorization: `Bearer ${apiKey}`,
          Accept: "application/json",
          "Content-Type": "application/json",
        },
        signal: controller.signal,
      });

      clearTimeout(timer);

      let payload: Record<string, unknown> = {};
      const text = await response.text();
      if (text) {
        try {
          payload = JSON.parse(text) as Record<string, unknown>;
        } catch {
          throw new EciApiError(
            "Received malformed JSON response from court-data provider.",
            502,
            null,
            false
          );
        }
      }

      const meta = (payload.meta as Record<string, unknown> | undefined) || {};
      const requestId = meta.request_id ? String(meta.request_id) : null;

      if (!response.ok) {
        const retryable = response.status === 429 || response.status >= 500;
        console.warn(
          `[eCourtsIndia API] ${method} ${path} status=${response.status} requestId=${requestId || "none"}`
        );
        const safeMsg =
          response.status === 400
            ? "Invalid search parameters sent to court-data provider."
            : response.status === 401
            ? "Court-data provider authentication failed."
            : response.status === 403
            ? "Court-data provider permission or subscription issue."
            : response.status === 404
            ? "No matching resource found in court-data index."
            : response.status === 408
            ? "Court-data provider request timed out."
            : response.status === 429
            ? "Court-data provider rate limit exceeded. Please retry shortly."
            : `Court-data provider returned HTTP ${response.status}.`;

        const err = new EciApiError(safeMsg, response.status, requestId, retryable);
        if (retryable && attempt < maxRetries) {
          lastError = err;
          await delay(400 * Math.pow(2, attempt));
          continue;
        }
        throw err;
      }

      const data = (payload.data !== undefined ? payload.data : payload) as T;
      return {
        data,
        meta: {
          ...meta,
          request_id: requestId ?? undefined,
        },
      };
    } catch (err: unknown) {
      clearTimeout(timer);
      if (err instanceof EciApiError) {
        lastError = err;
        if (err.retryable && attempt < maxRetries) {
          await delay(400 * Math.pow(2, attempt));
          continue;
        }
        throw err;
      }
      const isAbort = err instanceof Error && err.name === "AbortError";
      const mapped = new EciApiError(
        isAbort
          ? "Court-data provider request timed out."
          : "Network error communicating with court-data provider.",
        isAbort ? 504 : 502,
        null,
        true
      );
      lastError = mapped;
      if (attempt < maxRetries) {
        await delay(400 * Math.pow(2, attempt));
        continue;
      }
      throw mapped;
    }
  }

  throw lastError || new EciApiError("Court-data request failed.", 502, null, false);
}
