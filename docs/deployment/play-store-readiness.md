# AdvocateCaseHub — Google Play Store Production Readiness

- **Package ID:** `in.advocatecasehub.app` (`app.config.ts`)
- **App Name:** `AdvocateCaseHub`
- **Version / Version Code:** `1.0.0` (EAS `autoIncrement: true` on `production` AAB profile)
- **Android Build Profiles (`eas.json`):**
  - `preview`: Internal APK (`https://expo.dev/artifacts/eas/WJUqjj2CiVPWiBPDhDqNStyDnhJiAs9_awr-3w3c-WI.apk`)
  - `production`: Play Store AAB (`android.buildType: "app-bundle"`)
- **Permissions (`app.config.ts`):** `RECEIVE_BOOT_COMPLETED`, `VIBRATE`, `POST_NOTIFICATIONS` (minimal, least-privilege)
- **Branding & Icons:** `#292531` adaptive icon background, splash screen, and notification accent color (`./assets/images/icon.png`, `./assets/images/android-icon-foreground.png`, `./assets/images/splash-icon.png`)
- **Account Deletion Policy Compliance:** In-app `Delete Account` (`deleteUser(auth.currentUser)`) and `Update Password` (`reauthenticateWithCredential` + `updatePassword`) implemented in `app/(app)/settings.tsx`.

## Remaining External Play Console Requirements
1. Publish a public **Privacy Policy URL** and complete the **Data Safety** & **App Content** declarations in Google Play Console.
2. Upload the `production` AAB (`npx eas-cli build --platform android --profile production`) and Play Store screenshots / feature graphic.
3. Upgrade Firebase `advocatecase-614f9` to Blaze to deploy `firestore.rules` and `functions/`.
