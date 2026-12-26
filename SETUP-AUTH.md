# Progression accounts setup (private data + Google/Apple/Facebook login)

Decided Dec 23, 2026: GitHub, not GitLab. Use a **private GitHub repo** for people's data.
Users never get access to that repo. Only the site's server (Cloudflare Pages
Functions) reads/writes it with a secret token. Signing in with Google/Apple/
Facebook proves who someone is; it does not make their data public. Public
summary and data-sharing/sale stay separate opt-ins, off by default.

Never paste client secrets, tokens, or private keys into chat. They go only
into Cloudflare's encrypted environment variables.

## 1. Private data repo (Jared, ~5 min)

1. github.com → New repository → name `progression-private-data`.
2. Visibility: **Private**. Initialize with a README.
3. Settings → Developer settings → Fine-grained tokens → Generate:
   - Repository access: only `progression-private-data`.
   - Permissions: Contents = Read and write. Nothing else.
   - Expiration: 1 year (calendar reminder to rotate).
4. Cloudflare → Pages → `progressionapp` → Settings → Variables and Secrets
   → add encrypted `PRIVATE_DATA_TOKEN` = that token, and
   `PRIVATE_DATA_REPO` = `jburt137/progression-private-data`. Redeploy.
5. Repeat for the dev project with its own token if dev should write test data
   (better: a second private repo `progression-private-data-dev`).

Data layout Edison will build against it:
`users/<opaque-id>.json` — checklist, preferences, consent flags, timestamps.
Identity mapping (provider + provider user id → opaque id) stays in the same
private repo. No email/IP/full name in public summaries, ever.

## 2. Google login (free)

1. console.cloud.google.com → new project `Progression`.
2. APIs & Services → OAuth consent screen: External, app name Progression,
   support email, privacy policy URL (needed before public launch).
3. Credentials → Create OAuth client ID → Web application.
4. Authorized redirect URIs:
   - `https://progressionapp.pages.dev/api/auth/callback/google`
   - `https://progression-9ma.pages.dev/api/auth/callback/google`
5. Copy Client ID + Client secret into Cloudflare encrypted vars
   `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`. Redeploy.

## 3. Facebook login (free)

1. developers.facebook.com → My Apps → Create App → type: Consumer
   (or "Authenticate and request data from users with Facebook Login").
2. Add product: Facebook Login → Settings → Valid OAuth Redirect URIs:
   - `https://progressionapp.pages.dev/api/auth/callback/facebook`
   - `https://progression-9ma.pages.dev/api/auth/callback/facebook`
3. App settings → Basic: privacy policy URL, app icon, category.
4. Copy App ID + App secret into Cloudflare encrypted vars
   `FACEBOOK_CLIENT_ID`, `FACEBOOK_CLIENT_SECRET`. Redeploy.
5. Switch app from Development to Live when ready; email permission may need
   Meta app review — we can launch with public_profile only.

## 3b. Microsoft login (free — Microsoft Entra ID)

1. portal.azure.com → **Microsoft Entra ID** → **App registrations** → **New registration**.
2. Name: `Progression`.
3. Supported account types: **Accounts in any organizational directory (Any Microsoft Entra ID tenant - Multitenant) and personal Microsoft accounts (e.g. Skype, Xbox)** (uses the `common` endpoint).
4. Redirect URI (Platform: **Web**):
   - `https://progressionapp.pages.dev/api/auth/callback/microsoft`
   - `https://progression-9ma.pages.dev/api/auth/callback/microsoft`
5. Copy **Application (client) ID** into Cloudflare encrypted var `MICROSOFT_CLIENT_ID`.
6. Go to **Certificates & secrets** → **New client secret**, copy the **Value** into Cloudflare encrypted var `MICROSOFT_CLIENT_SECRET`.
7. (Optional) Set `MICROSOFT_TENANT_ID` (defaults to `common`; set `consumers` for personal Microsoft accounts only). Redeploy.

## 4. Apple login — DEFERRED Dec 24, 2026 (Jared: skip the $99/year fee for now; Google + Facebook only)

1. developer.apple.com → enroll (required for Sign in with Apple on the web).
2. Certificates, Identifiers & Profiles → Identifiers → App ID with
   "Sign in with Apple" enabled.
3. Identifiers → Services ID (e.g. `dev.pages.progressionapp.web`), enable
   Sign in with Apple, configure:
   - Domain: `progressionapp.pages.dev`
   - Return URL: `https://progressionapp.pages.dev/api/auth/callback/apple`
4. Keys → create a key with Sign in with Apple; download the `.p8` once.
5. Cloudflare encrypted vars: `APPLE_CLIENT_ID` (Services ID),
   `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` (.p8 contents).
   Redeploy. Note: Apple requires HTTPS + a verified domain; a custom domain
   makes this smoother than pages.dev.

## 5. What Edison builds once the above exist

- `/api/auth/start/<provider>` + `/api/auth/callback/<provider>` (OAuth code
  flow, state + PKCE where supported, server-side token verification).
- Session cookie: httpOnly, Secure, SameSite=Lax, rotating.
- Account linking only after explicit confirmation with a verified email.
- Sync: pull-merge-push with empty/stale overwrite guards (same as v15 fix),
  per-user optimistic concurrency, deletion + export endpoints.
- Consent flags stored per user: publicSummary, dataSharing — separate,
  revocable, never bundled with account creation.

## Order that makes sense

Private repo first (unblocks private sync design), Google second (free,
fastest), Facebook third (free). Apple deferred until/unless the $99/year is worth it. Each provider
can launch independently; buttons for unconfigured providers stay hidden.
