# Instagram API with Unified Login

StoryStudio signs people in with **Instagram API with Unified Login** (Meta's current
official flow for Instagram professional accounts). Authorization, account selection,
token storage, and account switching are handled by the backend. The browser never
receives an Instagram access token.

## What was added

| Area | Path |
| --- | --- |
| Landing page (`/`) | `src/pages/LandingPage.jsx` |
| Account chooser (`/connect`) | `src/pages/ConnectPage.jsx` |
| Editor route (`/editor`) | `src/main.jsx`, `src/App.jsx` |
| Auth context / route guard | `src/auth/AuthProvider.jsx`, `src/auth/RequireAuth.jsx` |
| Navbar account menu | `src/components/TopNavbar.jsx` |
| Export/publish dialog | `src/components/ExportDialog.jsx` |
| Session + cookie helpers | `backend/session.js` |
| Unified Login service | `backend/services/instagramAuth.js` |
| Graph publish client | `backend/services/instagramApi.js` |
| Publish pipeline | `backend/services/instagramPublishing.js` |
| API routes | `backend/app.js` |

## Required environment

Copy `backend/.env.example` to `backend/.env` and fill in:

```dotenv
SESSION_SECRET=<long random string, required in production>

META_APP_ID=<Meta app id>
META_APP_SECRET=<Meta app secret>
INSTAGRAM_CONFIG_ID=<Facebook Login for Business configuration id>
INSTAGRAM_REDIRECT_URI=https://<your-render-service>.onrender.com/api/auth/instagram/callback
INSTAGRAM_GRAPH_API_VERSION=v27.0

# At least one is required. Account IDs are preferred; usernames are a fallback.
INSTAGRAM_ALLOWED_ACCOUNT_IDS=<comma-separated Instagram professional account ids>
INSTAGRAM_ALLOWED_USERNAMES=<comma-separated usernames, @ optional>

STORY_STUDIO_ORIGIN=https://<your-vercel-domain>
```

The backend fails closed: if no allowlist is configured, login is refused. If a
signed-in business has no allowlisted Instagram account, authorization is refused.

## Vercel and Render deployment

Set these variables for the production deployment (replace the example hosts with
the exact deployed origins; do not add a trailing slash):

**Vercel project → Settings → Environment Variables**

```dotenv
VITE_API_BASE_URL=https://<your-render-service>.onrender.com
```

Apply it to Production (and Preview too, if Preview deployments should connect to
that backend), then redeploy. This URL is public and contains no credentials. Add
each Preview deployment's exact origin to Render's `STORY_STUDIO_ALLOWED_ORIGINS`
if it also needs API access.

**Render service → Environment**

```dotenv
NODE_ENV=production
STORY_STUDIO_ORIGIN=https://<your-vercel-domain>
# Optional: comma-separated exact origins for additional Vercel Preview domains.
STORY_STUDIO_ALLOWED_ORIGINS=https://<your-preview-domain>
INSTAGRAM_REDIRECT_URI=https://<your-render-service>.onrender.com/api/auth/instagram/callback
SESSION_SECRET=<long-random-secret>
META_APP_ID=<Meta-app-id>
META_APP_SECRET=<Meta-app-secret>
INSTAGRAM_CONFIG_ID=<Login-for-Business-configuration-id>
INSTAGRAM_ALLOWED_ACCOUNT_IDS=<comma-separated-account-ids>
```

Keep the Meta app secret and `SESSION_SECRET` only in Render. The backend's CORS
allowlist and OAuth completion redirects use `STORY_STUDIO_ORIGIN`. OAuth itself
returns to the Render callback in `INSTAGRAM_REDIRECT_URI`; register that exact
callback URL in both Meta redirect-URI settings. In Meta, set the website/app domain
to the Vercel domain as appropriate.

Also configure `GEMINI_API_KEY` on Render if story/design generation is enabled.
`INSTAGRAM_GRAPH_API_VERSION` and `INSTAGRAM_ALLOWED_USERNAMES` are optional; the
backend defaults the Graph version and account IDs are preferred. Render must also
have a persistent/shared session store for multi-instance or restart-persistent
sessions; the default in-memory store is suitable only for a single live process.

## Temporary legacy local-development mode

The previous env-credential publishing path can be restored temporarily **only for
local development**:

```dotenv
ENABLE_LEGACY_INSTAGRAM_ACCESS=true
INSTAGRAM_USER_ID=<existing account id>
INSTAGRAM_ACCESS_TOKEN=<existing access token>
INSTAGRAM_USERNAME=<optional handle for the editor display>
```

Behavior:

- `/editor` opens directly without Instagram OAuth.
- `/api/generate`, `/api/design`, and publishing use the env credentials when there is
  **no** OAuth session.
- If an OAuth session exists — including an expired or invalid one — it is always used
  and never falls back to legacy credentials.
- The mode is ignored when `NODE_ENV=production`, or when `STORY_STUDIO_ORIGIN` /
  `STORY_STUDIO_ALLOWED_ORIGINS` contains a non-localhost origin. Keep the flag unset
  on every publicly accessible deployment.
- Set `ENABLE_LEGACY_INSTAGRAM_ACCESS=false` or remove it to require the normal Unified
  Login flow again. Restart the backend after changing it.

## Meta Dashboard setup

The exact setup path for the official flow is
**Use cases → Manage messaging & content on Instagram → Customize → API setup with
Unified login**. That tab only appears when the app is owned by a business portfolio
and uses Facebook Login for Business.

1. Open the existing Meta app in [App Dashboard](https://developers.facebook.com/apps/).
   It must be owned by a business portfolio and use **Facebook Login for Business**
   (new business-type apps do this automatically). If it still uses legacy Facebook
   Login, switch it to Facebook Login for Business first.
2. Open **Use cases → Manage messaging & content on Instagram → Customize**, then
   **API setup with Unified login**.
3. Select **Create new configuration** (or an existing Facebook Login for Business
   configuration that has the **Instagram Login Compatible** label).
   - Keep the Instagram account asset.
   - Edit permissions so the configuration requests `instagram_basic` and
     `instagram_content_publish`. The default configuration also requests
     `instagram_manage_messages`, comments, and ads permissions; remove what
     StoryStudio does not need.
   - Keep the access token type as **Business Integration System User Access Token**
     (shown as **System-user access token / SUAT** in the dashboard).
   - Under **Redirect URL**, enter the exact callback URL from
     `INSTAGRAM_REDIRECT_URI`, for example
     `https://studio.example.com/api/auth/instagram/callback`, and save.
   - Select **Use this configuration**, then copy its **Configuration ID** into
     `INSTAGRAM_CONFIG_ID`. The dashboard also shows a ready-made **Login URL**; it
     should match the URL the backend builds.
4. Also confirm the same callback URL is present under
   **Facebook Login for Business → Settings → Valid OAuth Redirect URIs**. The
   redirect URL saved in the configuration and the OAuth redirect URI must match the
   backend value exactly (scheme, host, path, no trailing slash differences).
5. Add the Instagram professional accounts to the business portfolio and share them
   with the app through the configuration. Put the same account IDs in
   `INSTAGRAM_ALLOWED_ACCOUNT_IDS` (usernames are supported as a fallback).
6. **Development mode:** add the test Instagram professional account as an
   **Instagram Tester** under **Generate access tokens**, then accept the invite in
   Instagram (**Settings → Website permissions → Apps and websites → Tester
   invites**). Standard Access only works for people with a role on the app.
7. **Live mode / other clients:** complete App Review to get **Advanced Access** for
   `instagram_basic` and `instagram_content_publish`, then switch the app Live. Existing
   Advanced Access from Instagram API with Facebook Login can be reused.

Do not use the legacy Instagram Login scopes (`instagram_business_*`) or the
deprecated Instagram Basic Display API for this flow.

### Redirect URI and local development

Meta documents the OAuth redirect URL as **HTTPS**. Use an HTTPS tunnel (for example a
Cloudflare tunnel or a local HTTPS reverse proxy) that points at the Vite dev server for
local testing, then set both `INSTAGRAM_REDIRECT_URI` and `STORY_STUDIO_ORIGIN` to that
HTTPS origin. The callback path is always:

```text
/api/auth/instagram/callback
```

If the dashboard rejects an `http://localhost` redirect URI, do not weaken the backend;
use the HTTPS tunnel instead. Vite may also need `server.allowedHosts` configured for the
tunnel hostname when running `npm run dev`.

## Local run

```powershell
# terminal 1
cd backend
npm install
npm run dev

# terminal 2 (repository root)
npm install
npm run dev
```

Open the Vite URL. The landing page is `/`, the editor is `/editor`, and the account
chooser is `/connect`. Leave `VITE_API_BASE_URL` unset locally to use the Vite
`/api` proxy; set it to the backend origin only when intentionally testing direct
cross-origin API requests.

## Security behavior

- OAuth `state` is random, stored in the server session, single-use, and expires after
  10 minutes. The callback uses a timing-safe comparison.
- Session IDs are regenerated after a successful authorization and when an account is
  selected.
- Session cookies are `HttpOnly` and `SameSite=Lax` in development; production
  cross-origin API calls use `SameSite=None; Secure`.
- State-changing endpoints (`/api/auth/instagram/select`, `/api/auth/logout`,
  `/api/instagram/publish-story`) require an allowed `Origin`.
- `/api/generate`, `/api/design`, and `/api/instagram/publish-story` require an active
  Instagram session.
- Access tokens stay in the server session. `/api/auth/session` returns only the account
  id, username, profile picture URL, and the allowed account list.
- Publishing credentials are passed explicitly from the session to the publisher; there
  is no environment fallback.
- Idempotency keys are scoped to the connected account so switching accounts cannot
  replay another account's result.

## Known limitations

- **Live authorization and publishing were not verified in this environment.** There
  are no real Meta app credentials, no HTTPS callback, and no Instagram professional
  account here. The code paths and error handling are covered by automated tests with
  stubbed Meta responses; a real end-to-end run still needs the setup above.
- Express uses the in-memory session store by default. Sessions survive page refreshes
  and last 30 rolling days, but they are lost on a backend restart and are not shared
  across multiple backend instances. For production, provide a shared session store
  (for example Redis) through `createSessionMiddleware({ store })`.
- Meta requires an HTTPS OAuth redirect URL. `http://localhost` redirect URIs may be
  rejected by the dashboard; use the HTTPS tunnel described above for local testing.
- The production JS bundle triggers Vite's >500 kB chunk-size warning. It is a warning,
  not a build failure, and no behaviour is affected.

## Tests

```powershell
npm test                 # frontend / shared tests
cd backend; npm test     # backend tests, including auth and publishing
npm run build
npm run lint
```

The tests do not perform a live Meta login or a live Instagram publish. A real end-to-end
test still requires the Meta app configuration, HTTPS callback, allowlist, and a real
Instagram professional account.
