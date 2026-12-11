# AccuPro v1.0.0 — UI platform-control audit

**Release version remains 1.0.0.** This audit updates the app-owned UI without changing the Android build/release flow.

## App-owned UI now rendered by AccuPro

- Replaced all 10 `window.confirm` calls (across 9 pages) with the shared `ConfirmDialog` / `Overlay` flow. Coverage: Settings (including the activation-removal prompt shown in the supplied screenshot), Inventory, Tax, Payroll, Fixed Assets (purchase and depreciation), Banking, Journal Adjustment, Period Close, and Fiscal settings.
- Date and month controls use the existing AccuPro calendar/month dialogs; the reminder-time field now uses a custom 24-hour picker. Select fields use the AccuPro searchable option sheet, not an HTML `<select>`.
- Checkbox and cashier-mode switch visuals now use AccuPro styling while retaining native input semantics for accessibility.
- File-upload entry points use an AccuPro-styled button and show the selected filename. Required fields that are handled in application code use `noValidate`, avoiding browser validation bubbles.
- Text, numeric, password, and multiline fields retain app styling; numeric entries remain text inputs with a numeric keyboard, avoiding WebView number spinners and validation bubbles.

## Platform-owned flows retained (not app dialogs)

These are intentionally left to Android/the browser for security or file-system integration; AccuPro can brand the initiating control, but cannot safely replace the OS surface:

- Fingerprint/face authentication uses Android `BiometricPrompt` and the Android Keystore.
- Notification permission requests and exact-alarm settings use Android permission/settings screens.
- Backup/restore and legacy-migration file selection/save use Android's document picker (Storage Access Framework), or the browser's file picker on web.
- Opening WhatsApp, GitHub, and external links hands off to the browser or another installed app.

These are the only native-looking exceptions identified in the UI audit; they are OS/browser-owned rather than app-owned confirmation or form controls.

## Release automation

`.github/workflows/build-apk.yml` is unchanged. It still signs and verifies the APK, uploads it as a workflow artifact, and on a matching `v*` tag creates a **draft GitHub release** with `AccuPro-${version}-go-capacitor.apk` attached.
