import { defineSecret } from "firebase-functions/params";

export const WHATSAPP_ACCESS_TOKEN = defineSecret("WHATSAPP_ACCESS_TOKEN");
export const WHATSAPP_PHONE_NUMBER_ID = defineSecret("WHATSAPP_PHONE_NUMBER_ID");
export const WHATSAPP_VERIFY_TOKEN = defineSecret("WHATSAPP_VERIFY_TOKEN");
export const WHATSAPP_APP_SECRET = defineSecret("WHATSAPP_APP_SECRET");
export const ECI_API_KEY = defineSecret("ECI_API_KEY");

export const ECI_API_BASE_URL =
  process.env.ECI_API_BASE_URL || "https://webapi.ecourtsindia.com";

export const ALL_WHATSAPP_SECRETS = [
  WHATSAPP_ACCESS_TOKEN,
  WHATSAPP_PHONE_NUMBER_ID,
  WHATSAPP_VERIFY_TOKEN,
  WHATSAPP_APP_SECRET,
];

/**
 * Safely resolves secret value from defineSecret or process.env (for local emulator/tests)
 */
export function resolveSecretValue(
  secretParam: ReturnType<typeof defineSecret>,
  fallbackEnvKey: string
): string {
  try {
    const val = secretParam.value();
    if (val && typeof val === "string" && val.trim().length > 0) {
      return val.trim();
    }
  } catch {
    // Secret not available via Cloud Secret Manager context, fallback to process.env
  }

  const envVal = process.env[fallbackEnvKey];
  return (envVal && typeof envVal === "string") ? envVal.trim() : "";
}
