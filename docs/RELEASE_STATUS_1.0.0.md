# AccuPro 1.0.0 release status

**Status: source release candidate prepared; not yet a signed APK or production release.** Android metadata is `applicationId com.prixmastudio.accupro`, `versionName 1.0.0`, `versionCode 1000000`.

## Release scope

- Preserve the 0.27.0 Trash feature set: restore and permanent deletion, related-record handling, and custom AccuPro retention choices of 3, 7, 15, or 30 days (30-day default).
- Disable ordinary selection of app text and images, while allowing text entry, intentional copyable values, and explicit copy buttons.
- Remove em-dash punctuation from application source and displayed copy. Ordinary hyphens remain.
- Replace the cashier placeholder with a branded **COMING SOON** page that explains transactions are not available and links to currently usable pages.
- Embed the license public key in the Go mobile binary via GitHub Actions code generation, with per-byte XOR obfuscation. The public-key asset is removed, while the exported Go/JNI signatures remain unchanged.
- Replace app-owned native-looking confirmations and form controls with branded dialogs and pickers; retain OS-owned biometric, permission, document-picker, and external-app surfaces. See [UI_AUDIT_1.0.0.md](UI_AUDIT_1.0.0.md).

## Validation

- Frontend/contract tests: **53/53 passed** locally, including the UI audit and draft-release workflow assertions, exact Gomobile signatures, and key-generation workflow checks.
- ESLint: passed.
- Vite production build: passed; the main JavaScript chunk is **512.23 kB**, above Vite's 500 kB advisory threshold.
- `npx cap sync android`: passed after the UI changes; four Capacitor plugins were detected and Android web assets were refreshed.
- Updated source archive: `AccuPro-1.0.0-source.zip`; it includes the current key-embedding and UI-audit sources, excludes generated `key_generated.go`, local secrets, and build/dependency outputs, and passes ZIP integrity verification. Its SHA-256 is recorded in `AccuPro-1.0.0-source.sha256`.
- `git diff --check`: passed.
- Go build, tests, and generator execution: not yet confirmed locally because Go is unavailable in this environment. The prior CI run found four test-fixture/assertion failures that were edited in `backend-go/internal/services/period_test.go`, `tax_test.go`, and `trash_test.go`. The updated workflow now runs the generator and a release-tagged key-length smoke test before Gomobile binding; successful CI confirmation is required.
- Android Gradle build and signed APK: pending CI. The workflow builds on `main` or a `v*` tag, then attaches the successfully signed APK to a draft GitHub Release on version-tag builds; this attachment path is covered by a frontend contract test.
- Android installation, existing-data upgrade, Trash restore/purge, and backup round-trip tests: pending on a device.
- Local Node is 20.20.2, below the declared `>=22.22.0`; the local frontend checks passed, but supported-toolchain CI (Node 24) is still required.

## Release prerequisites

The CI repository must provide the public key as `vars.ACCU_PUBLIC_KEY_HEX` or `secrets.ACCU_PUBLIC_KEY_HEX`, plus Android signing secrets `ANDROID_KEYSTORE_BASE64`, `ANDROID_KEY_ALIAS`, and `ANDROID_KEY_PASSWORD`. The generator receives the public-key value as `ACCU_PUBLIC_KEY`, writes only the XOR-obfuscated Go source, and CI binds it with `accupro_release_key`. Do not place the private signing key or license seed in the source archive. Publish the draft release only after successful signed-APK installation and upgrade checks.
