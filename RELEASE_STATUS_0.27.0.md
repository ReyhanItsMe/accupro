# AccuPro 0.27.0 — source checkpoint

**Status: feature implementation is in the source tree; not an APK or production release.** Android metadata: `applicationId com.prixmastudio.accupro`, `versionName 0.27.0`, `versionCode 270000`.

## Scope implemented

- Added a Settings → **Sampah** screen with animated entry/removal, restore, per-item permanent deletion, and an explicit empty-trash confirmation. Retention uses the app's custom picker rather than Android's native select popup.
- Added retention choices of 3, 7, 15, or 30 days (30-day default). Each trashed item retains its own purge date; expiry cleanup runs transactionally when the unlocked backend is used again.
- Added trash actions for journals, AR/AP open items (invoices and bills with payments), payroll runs and employees, UMKM turnover/tax, inventory products and movements, fixed assets and depreciation, petty-cash events, budgets, and bank reconciliations. Related journals and subledger records move/restore as a unit. Closed-period, posted-opening-balance, and still-locked bank transactions are guarded.
- Trashed journals and domain records are excluded from active lists, journal balances, ledger/report queries, and relevant operational history; restoring removes the trash marker and returns the records to normal queries.
- Bumped encrypted snapshot format to v26 to include trash settings, items, and journal links. Import accepts v25/v24/v23 and v0.20; older snapshots initialize Trash retention at 30 days.
- Added short route/tour-step transitions and an ordered Back-action stack. Android Back/Escape dismisses the most recent UI action first, then navigates history or returns to the home route rather than unexpectedly exiting.

## Validation completed

- Frontend tests: **41/41 passed**.
- ESLint: passed.
- Vite production build: passed; Vite reports the main JS chunk is approximately **510.89 kB** (over its 500 kB advisory threshold).
- `npx cap sync android`: passed; Android sync detected `@capacitor/app@7.1.2` and the other installed Capacitor plugins.
- `git diff --check`: passed.

## Validation still required

- Go build and Go tests, including the new transactional trash and snapshot compatibility tests: **not run locally**; Go is not installed in this environment. The first GitHub Actions run did execute Go tests and exposed four test failures: three migration assertions still expected schema v14 after the v15 bump, and the new inventory trash test incorrectly used the receivable control account. Those test fixtures/assertions have been corrected (including dropping v15 tables when reconstructing old schemas); the workflow must be rerun to confirm.
- Gradle/APK signing, Android-device testing, and a real backup restore: pending.
- Local Node is 20.20.2, below the repository requirement `>=22.22.0`; frontend checks passed on this runtime but should be repeated on the declared toolchain.
- Dependency installation previously reported one high-severity npm advisory; it has not been investigated with `npm audit`.

Do not treat this source checkpoint as a signed APK or production release. Before deployment, run Go tests and builds on Go 1.25.x, repeat frontend checks with the supported Node version, sync Capacitor, build/sign/install the APK, and verify Trash restore/purge plus v25 and v26 backup round trips on Android.
