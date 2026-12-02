# AccuPro 0.26.0 — source checkpoint

**Status: source implementation complete; no APK or production release has been built.** Android metadata is `applicationId com.prixmastudio.accupro`, `versionName 0.26.0`, `versionCode 260000`.

## Patch contents

- Expanded the first-launch tour from the initial 15-step example to 47 route-aware feature steps across the dashboard, journals, AR/AP and aging, reports, operations, calculators, settings, and help. The displayed step count and progress are derived from the step list; the overlay blocks background interaction, supports per-step Skip and Skip all, persists completion, and can be replayed from Help.
- Added configurable local Android reminders for open AR/AP items in SQLite, license expiry, and manual database backups. Defaults: 09:00 at H-1 and on the due date; H-3 and H-7 are available as user-selectable options. Users can adjust the reminder time, AR/AP types, license offsets, and manual-backup interval.
- Reminder text is generic while the AccuPro PIN gate is locked. When unlocked, reminders show a category/date/aggregate amount but no customer or supplier names. AccuPro clears delivered reminder cards when the app locks and redacts scheduled reminders. Notification taps still pass through the PIN/biometric gate.
- Local reminders require the Android notification permission. Exact-alarm access is optional; Android may defer notifications when it is not enabled. The backup notice only reminds users to create a manual backup; automatic backup is not implemented.
- The existing automatic biometric request on app reopen and PIN fallback remain in place.

## Validation performed

- `npm test`: **38/38 passing**.
- `npm run lint`: passed.
- `npm run build`: passed; Vite reported the existing large-bundle warning (main JavaScript chunk 508.85 kB, above the 500 kB advisory threshold).
- `npx cap sync android`: passed; Capacitor registered Local Notifications 7.0.7, Browser 7.0.5, and Filesystem 7.1.9.
- `git diff --check`: passed.

## Not verified / release limits

- No Android Gradle build, APK, signing verification, or device test was completed. This environment has OpenJDK 11 but no Android SDK/`sdkmanager`; earlier Gradle attempts also encountered Maven TLS/daemon failures. Do not treat this source ZIP as an APK.
- Local-notification delivery, exact-alarm behavior, app-lock redaction timing, and tap-through behavior have not been verified on a physical Android device.
- The tour has not been visually/browser tested.
- Go tests were not run because Go is unavailable in the local environment; no Go backend source was changed for this patch.
- The CI workflow can create a draft signed APK only when its public-key and Android-signing secrets are configured. No CI release was triggered or verified here.
- As documented in README, compatibility with the previous SQLCipher database format is not proven. Keep the old app/data and verify a `.apbak` restore before upgrading.
