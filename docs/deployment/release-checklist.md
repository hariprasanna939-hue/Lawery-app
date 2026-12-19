# AdvocateCaseHub — Release Checklist

- [x] `tsc --noEmit` passes with 0 errors
- [x] `npm run lint` passes with 0 errors
- [x] `npm test` passes (17/17 suites, 115/115 tests)
- [x] `npx expo export --platform android` succeeds
- [x] `firestore.rules` dry-run compiles cleanly
- [x] `functions/` TypeScript build compiles with Cloud Functions auth hardening
- [x] No secrets or Meta tokens in React Native client bundle
- [x] EAS Android `preview` APK build configured (`eas.json` -> `preview.android.buildType: "apk"`)
- [ ] Upgrade Firebase project `advocatecase-614f9` to Blaze to deploy `functions/` and `firestore.rules` to production
- [ ] Configure `EXPO_PUBLIC_ECOURTS_API_URL` when an authorized eCourts partner API is provisioned
