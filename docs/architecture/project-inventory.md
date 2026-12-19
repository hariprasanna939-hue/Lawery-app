# AdvocateCaseHub — Project Inventory & Route Audit

**Firebase Project:** `advocatecase-614f9`  
**Stack:** Expo SDK 58 · React Native 0.88.0 · Expo Router ~58.0.26 · TypeScript ~6.0.3 · Firebase JS SDK 12.10.0 · Cloud Functions v2 (Node 22)

## 1. Route & Screen Audit

| Route | Screen File | Auth Required | Primary Data Source | Status |
|---|---|---|---|---|
| `/` | `app/index.tsx` | No (redirects) | `AuthContext` | Verified |
| `/(auth)/login` | `app/(auth)/login.tsx` | Public | `authService` | Verified |
| `/(app)/(tabs)` | `app/(app)/(tabs)/index.tsx` | Yes | `casesService`, `AuthContext` | Verified |
| `/(app)/(tabs)/cases` | `app/(app)/(tabs)/cases.tsx` | Yes | `casesService` | Verified |
| `/(app)/(tabs)/clients` | `app/(app)/(tabs)/clients.tsx` | Yes | `clientsService`, `casesService` | Verified |
| `/(app)/(tabs)/calendar` | `app/(app)/(tabs)/calendar.tsx` | Yes | `calendarService` | Verified |
| `/(app)/(tabs)/profile` | `app/(app)/(tabs)/profile.tsx` | Yes | `AuthContext`, `casesService` | Verified |
| `/(app)/cases/new` | `app/(app)/cases/new.tsx` | Yes | `casesService`, `clientsService` | Verified |
| `/(app)/cases/[caseId]` | `app/(app)/cases/[caseId].tsx` | Yes | `casesService`, `caseDiaryService`, `clientsService`, `documentsService` | Verified |
| `/(app)/clients/new` | `app/(app)/clients/new.tsx` | Yes | `clientsService` | Verified |
| `/(app)/clients/[clientId]` | `app/(app)/clients/[clientId].tsx` | Yes | `clientsService`, `casesService` | Verified |
| `/(app)/cause-list` | `app/(app)/cause-list.tsx` | Yes | `causeListService`, `reportsService` | Verified |
| `/(app)/documents` | `app/(app)/documents.tsx` | Yes | `documentsService` | Verified |
| `/(app)/fees` | `app/(app)/fees.tsx` | Yes | `feesService` | Verified |
| `/(app)/reports` | `app/(app)/reports.tsx` | Yes | `reportsService`, `casesService`, `clientsService`, `feesService`, `causeListService` | Verified |
| `/(app)/drafts` | `app/(app)/drafts.tsx` | Yes | `draftsService`, `reportsService` | Verified |
| `/(app)/communication` | `app/(app)/communication.tsx` | Yes | `communicationService`, `whatsappService` | Verified |
| `/(app)/import-cases` | `app/(app)/import-cases.tsx` | Yes | `ecourtsService`, `bulkImportService`, `casesService` | Verified |
| `/(app)/notifications` | `app/(app)/notifications.tsx` | Yes | `notificationsService` | Verified |
| `/(app)/settings` | `app/(app)/settings.tsx` | Yes | `AuthContext` | Verified |
| `/(app)/settings/reminders` | `app/(app)/settings/reminders.tsx` | Yes | `hearingRemindersService` | Verified |

## 2. Services Inventory (`src/services/`)
- `firebase.ts`, `queryClient.ts`, `storage.ts`
- `auth.service.ts`
- `cases.service.ts`, `caseDiary.service.ts`
- `clients.service.ts`, `activities.service.ts`
- `calendar.service.ts`, `causelist.service.ts`
- `documents.service.ts`, `drafts.service.ts`
- `fees.service.ts`, `reports.service.ts`
- `hearingReminders.service.ts`, `notifications.service.ts`
- `whatsapp.service.ts`, `communication.service.ts`
- `bulkImport.service.ts`, `ecourts.service.ts`

## 3. Cloud Functions Inventory (`functions/src/`)
- `whatsappWebhook` (`onRequest`, GET verification + POST HMAC-SHA256 verified Meta webhook)
- `sendWhatsAppNotification` (`onRequest`, Firebase ID Token verified, calls Meta Graph API v26.0)
- `getWhatsAppDeliveryStatus` (`onRequest`, Firebase ID Token + owner verified, reads `whatsappMessages`)
