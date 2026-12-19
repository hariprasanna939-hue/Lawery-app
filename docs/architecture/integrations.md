# AdvocateCaseHub — External Integrations

| Integration | Adapter / Backend | Auth Method | Status | Notes |
|---|---|---|---|---|
| **Meta WhatsApp Cloud API (v26.0)** | `functions/src/whatsapp/` + `src/services/whatsapp.service.ts` | Backend `defineSecret()` Bearer token + Firebase ID Token on client HTTP calls + HMAC-SHA256 webhook verification | Implemented (Emulator / Blaze pending deploy) | Zero Meta tokens in mobile app. |
| **eCourts Services** | `src/services/ecourts.service.ts` (`ECourtsProvider`) | Configurable `EXPO_PUBLIC_ECOURTS_API_URL` | Pending Authorized API | Validates 16-char CNR; never scrapes or fabricates records. |
| **Expo Notifications** | `src/services/hearingReminders.service.ts` + `notifications.service.ts` | Local OS scheduling + Expo Push token | Active | Schedules 1d, 2h, 30m local alerts; cancels/replaces on reschedule. |
| **Firebase Auth / Firestore / Storage** | `src/services/firebase.ts` | Firebase Web SDK + `firestore.rules` + `storage.rules` | Active (`advocatecase-614f9`) | Multi-tenant UID isolation enforced. |
