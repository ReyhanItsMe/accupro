# AccuPro 0.17 — Google-only OAuth & offline profile

**Google is the sole active provider.** Email/password, email links and phone OTP are disabled and marked “Coming Soon” in the UI. A Gmail address is part of a Google account, but `gmail.com` alone is not an address. Offline mode requires one *previously completed online Google sign-in* on the same installation.

## Configure Google sign-in (the Supabase project is NOT included)

1. Create a Supabase project. Copy its **Project URL** and **publishable/anon key** from Project Settings → API into a root `.env` copied from `.env.example`. Never put service-role keys, Google client secrets, passwords or refresh tokens into `VITE_*` variables or the ZIP.
2. Enable **Google** in Supabase Authentication → Providers. Create a Google OAuth client in Google Cloud. Configure the authorized redirect URI there as the **Supabase** callback `https://<project-ref>.supabase.co/auth/v1/callback`, as shown by Supabase. Store the Google client ID and client secret **only in Supabase**, not in this project.
3. In Supabase Authentication → URL Configuration → Additional Redirect URLs, add `accupro://auth/callback` for the APK, `http://localhost:5173/auth/callback` and `http://127.0.0.1:5173/auth/callback` for Termux Chrome. The Tauri config registers the `accupro` scheme. Use explicit URLs, not broad production wildcards.
4. With Termux, run the backend (`cd src-tauri && cargo run --features dev-server --bin dev_server`) and Vite (`npm ci && npm run dev`, from project root) in separate sessions. Visit `http://localhost:5173` on the **same Android phone**. For the APK build use `--features native`; Android OAuth needs a real APK/deep-link test. No live OAuth test was possible here without credentials or a device.

The frontend uses PKCE and opens the Google flow in the system browser on Tauri. After Supabase verifies the user online, the frontend stores **only** `user_id`, `email`, `full_name`, `avatar_url`, provider=`google`, and timestamp in the single-row SQLite `local_session`. After loss of network, it can show that saved profile and open the UI. Signing out clears the SQLite row (or prevents offline fallback if the local dev backend is temporarily unavailable). The profile itself is not a credential or proof of identity.

## Security boundary — not production multiuser auth

- `save_local_session` **does not validate a Supabase JWT**. HTTP dev server is loopback-only and Tauri commands are still accessible without server-side authorization. Anyone with access to the local DB/API can write a Google-shaped profile; offline profile display is **not secure authentication**. Financial rows are not isolated by user. Do not enter sensitive accounting data or distribute this as a secure multiuser app until backend token verification, user-specific databases/authorization, encrypted credential storage, and migration policies are implemented and tested.
- Supabase JS handles its own web session in browser/WebView storage; access/refresh tokens are **not** written to `local_session`, copied to JSON backup, or sent to the Termux HTTP adapter. A production APK needs secure native token storage/XSS hardening; do not equate the local profile cache with an encrypted token vault.
- Google sign-in does **not** grant access to Google Drive. Cloud backup, account deletion and identity linking are not implemented. Email and phone options do not submit anything.

## SQLite data & backup

The backend schema v2 creates 8 Indonesian default accounts in an empty database. When opening a v0.15 schema (`user_version=1`), it first creates a SQLite-consistent `*.v1-pre-migration.db` snapshot, then migrates prior accounts and journals transactionally; legacy account codes map to 11xx/12xx/21xx/etc. Database backup and restore use SQLite's online backup API; restore validates the candidate and makes a pre-restore snapshot. Backup JSON in the existing UI is **browser-only**, distinct from the SQLite backup section. Stop the app/server before manually moving a SQLite file and protect the backup folder from other applications. Android's external-files path is obtained through `Context.getExternalFilesDir(null)` in a Tauri-only JNI adapter; this path and APK have **not** been verified on a physical Android device.
