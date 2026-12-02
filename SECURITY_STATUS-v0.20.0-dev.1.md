> Arsip historis. Runtime lama dihapus dari 0.23.0; lihat README.md, CHANGELOG.md, dan RELEASE_STATUS_0.25.0.md untuk status terbaru.

# AccuPro 0.20.0-dev.1 — PREVIEW, not a verified Android security release

User report: Android 14–15 biometric prompt succeeds but the app stays locked; PIN works.

## Implemented in source
- SQLCipher compiled into the Rust core. New native/Termux databases are encrypted with a random 256-bit key; Android wraps the key with AES-GCM in AndroidKeyStore and keeps only the wrapped bytes in private SharedPreferences. Desktop/Termux development uses a 0600 key file, **not** Keystore protection.
- Plaintext SQLite v1–v4 migration uses SQLCipher export into an encrypted candidate, checks schema/integrity, swaps with rollback and interrupted-swap recovery. Rust tests prove header no longer begins with `SQLite format 3`, journal rows survive, and wrong keys fail.
- New private `.apbak` backups contain only AES-256-GCM ciphertext derived from the device key. Restore validates AEAD before writing, creates an encrypted safety backup, copies financial rows transactionally, and preserves local license/PIN/recovery/clock. Wrong key/tampering tests pass.
- Separate portable encrypted export/import uses a fresh 144-bit recovery code per export and Argon2 + AES-256-GCM, does not import the old device's license/PIN, and passes a cross-key Rust test. On Android the frontend now uses the system SAF create/open document picker through `tauri-plugin-android-fs` 31.0.1; writes and reads back the `.apbak` before displaying its recovery code. Other platforms use browser file picker/download. **Actual Android SAF save/open is not device-verified.**
- Newly exported browser JSON is an encrypted `.apjson` envelope using WebCrypto PBKDF2-SHA256 + AES-256-GCM and a fresh 144-bit code. Android save/open uses SAF, with read-back verification after save. Old plaintext JSON can still be imported; live browser localStorage is still plaintext.
- Rust no longer locks on loss of focus while the system biometric Activity is authenticating, with a short post-return focus grace. Frontend does not lock on visibility transitions while a biometric command is in flight or during its one-second focus grace. Backend checks successful biometric result before unlocking. Enabling biometrics first checks the current PIN and requires a successful Android biometric authentication before persisting the setting; cancelling leaves it disabled. PIN remains optional/fallback.
- GitHub Actions continues to build, sign (with repository secrets), and upload a versioned APK artifact; `-dev` does not create an official GitHub Release.

## Release blockers / risk
1. **No physical Android APK build or Android 14–15 device test has been completed.** Kotlin/JNI AndroidKeyStore bridge, SQLCipher Android build, biometric lifecycle and file export must be verified before calling this patch complete.
2. Old plaintext `.db` backups, pre-migration snapshots, external historical copies and older JSON exports may remain. The app does not securely erase historical flash remnants. Do not uninstall or delete old data until a portable encrypted export is successfully saved and restored on another device.
3. Browser localStorage is outside database-at-rest encryption. Export encryption is not live browser data encryption.
4. The new SAF picker and read-back path is source-integrated but unbuilt and untested on Android. It may not create or reopen a usable file on the user's phone. Internal backups are device-bound and disappear on uninstall. Cross-device crypto tests alone do not prove the Android file workflow.
5. The local/offline license and PIN checks in a modifiable APK cannot prevent a determined modder from altering the binary.

## Verified locally
- `cargo fmt --all -- --check`, `cargo test --no-default-features --lib` (19/19), `cargo check --no-default-features --features dev-server --bin dev_server`.
- Frontend tests (24/24), ESLint, Vite build.
- Native desktop `cargo check --features native` cannot finish here because system `gdk-3.0.pc` is unavailable; no Android SDK/NDK for an APK build in this workspace.
