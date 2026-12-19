# AdvocateCaseHub — Security Audit Report

**Project:** `advocatecase-614f9`  
**Audit Date:** 2026-12-19

## 1. Critical & High Findings Fixed

| ID | Severity | Component | Finding | Fix Applied & Verified |
|---|---|---|---|---|
| SEC-01 | **High** | `functions/src/index.ts` (`sendWhatsAppNotification`, `getWhatsAppDeliveryStatus`) | Unauthenticated HTTP `onRequest` endpoints allowed any caller with the URL to dispatch WhatsApp messages or read delivery statuses/phone numbers. | Added `verifyFirebaseCaller(req)` using `admin.auth().verifyIdToken()`, returning `401` if missing/invalid and `403` on non-owner status reads. Updated `src/services/whatsapp.service.ts` to send `Authorization: Bearer <idToken>`. |
| SEC-02 | **High** | `functions/src/whatsapp/sendMessage.ts` | Outgoing `whatsappMessages` documents omitted `userId`, preventing owner-scoped Firestore reads. | Persisted `userId: caller.uid` on `whatsappMessages/{messageId}` creation. |
| SEC-03 | **Medium** | `firestore.rules` | Newly added collections (`fees`, `fee_invoices`, `legal_drafts`, `whatsappMessages`, `whatsappInbox`, `whatsappConversations`) needed explicit schema & tenant rules (otherwise denied by default fallback). | Delegated to `firestore-rules-author`: added `isTenantOwner`, `isValidFee`, `isValidLegalDraft`, and `isWhatsAppOwner` rules; verified via `firebase deploy --only firestore:rules --dry-run`. |

## 2. Verified Security Controls
- **No secrets in client code:** Meta `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_APP_SECRET`, and `WHATSAPP_VERIFY_TOKEN` are confined to `functions/.secret.local` / Firebase Secret Manager (`defineSecret()`).
- **Webhook integrity:** `whatsappWebhook` verifies `X-Hub-Signature-256` HMAC-SHA256 using `WHATSAPP_APP_SECRET` (`functions/src/whatsapp/webhook.ts`).
- **Storage isolation:** `storage.rules` enforces `request.auth.uid == userId` on `/users/{userId}/documents/{allPaths=**}` (25 MB cap) and `/users/{userId}/avatar.jpg` (5 MB image cap).
- **Immutable audit logs:** `activities` and `caseActivities` deny client `update` and `delete`.
