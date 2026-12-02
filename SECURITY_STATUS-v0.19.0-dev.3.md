> Arsip historis. Runtime lama dihapus dari 0.23.0; lihat README.md, CHANGELOG.md, dan RELEASE_STATUS_0.25.0.md untuk status terbaru.

# AccuPro v0.19.0-dev.3 — SECURITY PREVIEW, NOT A RELEASE

**Do not treat this source or any APK built from it as an encrypted security release.**

## Implemented in this preview
- Offline license must be active before local security setup/unlock and data commands.
- PIN is OPTIONAL. A valid offline license opens the app directly until the user enables PIN in Settings > Security. Afterwards native Rust and Termux backends reject protected commands while locked; a blue/white PIN gate appears. The user may disable PIN (and biometrics) with the current PIN, without deleting accounting data.
- 6–12 digit PIN (Argon2id password hash, per-record random salt) and a one-time 144-bit random recovery code (stored as Argon2 hash). Backend rate-limits PIN attempts and allows PIN reset via recovery code.
- Native Android biometric availability/prompt is invoked from Rust, not trusted from JavaScript. Android manifest receives `USE_BIOMETRIC` during `npm run android:prepare`; PIN remains fallback. Feature has NOT been verified on a real device.
- In-memory unlock session locks on window focus loss and web visibility change; restoring SQLite also locks the session. Restore requires PIN again ONLY when PIN is enabled and preserves the current device's license/PIN/recovery state. JSON-browser reset/restore has an application-level PIN recheck when PIN is enabled.
- Working SQLite backup folder is private `app_data_dir/backups`, with old external backups copied, not deleted.

## NOT implemented — v0.19 release blockers
1. **Live SQLite and its WAL, pre-migration snapshot, SQLite backups and browser JSON are all PLAINTEXT.** Private storage and a PIN hash do not provide encryption at rest.
2. Android Keystore-bound key management, SQLCipher/encrypted-database migration, rollback/verification, secure treatment of leftover plaintext copies: NOT IMPLEMENTED.
3. Recovery-code-encrypted **portable** backup export/import across devices, Android SAF file handling, restore onto a newly licensed phone: NOT IMPLEMENTED.
4. APK build and physical-device biometric/PIN/restore testing: NOT CONFIRMED.
5. Browser localStorage data remains outside the backend command gate. UI PIN checks are not equivalent to encrypted data or a tamper-proof erase gate.

## Verification available in this sandbox
- `cargo test --no-default-features --lib`: 10/10 passed (including PIN/recovery/rate limit, legacy migration, restore preserving local PIN/license).
- `cargo check --no-default-features --features dev-server --bin dev_server`: passed.
- Frontend: 22/22 tests, ESLint, Vite build passed.
- Native desktop `cargo check --features native --lib` could not run: missing Linux system library `gdk-3.0.pc`. Android APK remains untested.
- GitHub Actions now builds, signs with the configured permanent keystore, and uploads the APK as an Actions artifact named `AccuPro-0.19.0-dev.3-signed`. Dev previews are NOT published as GitHub Releases. This sandbox has not built or tested an APK; a successful CI run and configured signing secrets are required before any downloadable APK exists. Never label it a final security release before finishing encryption, migration and device tests.
