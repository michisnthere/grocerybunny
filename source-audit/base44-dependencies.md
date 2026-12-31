# Grocery Bunny — Base44 Dependencies

## 1. Summary

Grocery Bunny is deeply coupled to Base44 at build, runtime, data, auth, asset, and deployment layers. Removing Base44 is not a matter of deleting one SDK import: the Vite plugin supplies virtual modules and editor/analytics scripts, the Worker entry and error-capture files are Base44-managed, the server functions rely on Base44's request-derived service-role client, the data layer exists only as Base44 entity schemas, all auth boilerplate calls Base44 platform APIs/routes directly, and images are hosted on Base44's media CDN.

At the same time, **the active storefront does not use Base44 data at all** (it reads static `src/data/grocery.js` + `localStorage`), and **authentication is not wired**. The Base44 platform is therefore heavily present in the repository but functionally essential only to `/pipeline`, the scheduler route, media/fonts/telemetry, and build/deploy.

## 2. Base44 touchpoints

### 2.1 Packages and build-time integration

| Touchpoint | Location | What it does | Coupling |
| --- | --- | --- | --- |
| `@base44/sdk` (`^0.8.76`) | `package.json`, `src/api/base44Client.js`, `src/lib/app-params.js`, `src/lib/auth-middleware.js`, `src/lib/AuthContext.jsx`, auth helpers/components | Browser client creation, token storage/read, `auth.me/logout/redirectToLogin/setToken/loginWithProvider`, register/reset OTP APIs, MCP consent APIs, server `createClientFromRequest`. | Hard dependency for auth/session, entity access, and platform APIs. |
| `@base44/vite-plugin` (`^1.0.57`) | `vite.config.js` | Configured with `hmrNotifier`, `navigationNotifier`, `analyticsTracker`, `visualEditAgent`; serves virtual modules and Base44 editor/build wiring. | Build/dev must run through this plugin for Base44 editor features and virtual modules to resolve. |
| Virtual module `base44:document` | `src/routes/__root.jsx` — `import { Base44Scripts } from "base44:document"`, rendered before `<Scripts />` | Injects Base44 builder/editor/analytics/error hooks and supports `data-react-root` preview bridge. | Cannot resolve or function outside Base44's Vite plugin/platform; editor/analytics scripts are platform-hosted. |
| Virtual module `base44:runtime` | `src/routes/api/public-routes/scrape/run.js` — `import { secrets } from "base44:runtime"` | Reads `SCRAPE_RUN_TOKEN` via `secrets.get(...)` instead of `process.env`. | Base44 secret storage/runtime; replace with env/secret manager. |
| `cloudflare:workers` | `src/lib/error-capture.server.js` — `env`, `waitUntil` | Base44-managed error reporting uses Worker env and background tasks. | Base44-managed source file, though `cloudflare:workers` is a Cloudflare runtime module. |

### 2.2 Managed files and platform lifecycle

| File | Marker | Role / constraints |
| --- | --- | --- |
| `src/server.js` | "Base44 managed file: error-capture v1" | Custom Worker fetch wrapper around TanStack's `createStartHandler` / `defaultStreamHandler`; reports route loader/beforeLoad errors via `recordRouteError`. Must stay `main` in `wrangler.jsonc` on Base44; Base44 replaces it with newer versions. |
| `src/lib/error-capture.js` | "Base44 managed file: error-capture v1" | TanStack Start function/request middleware that captures non-control-flow errors and 5xx responses, reports to Base44, and rethrows/returns unchanged. Must remain first in `src/start.js` middleware arrays on Base44. |
| `src/lib/error-capture.server.js` | "Base44 managed file: error-capture v1" | Serializes sanitized errors (redacts configured secrets), posts `_b44_error` records to Base44's error tail using request context header `x-b44-feed-context` in production; uses Cloudflare `waitUntil`. |
| `src/start.js` | Ordering contract | Registers `[errorCaptureRequestMiddleware, base44RequestMiddleware]` and `[errorCaptureFunctionMiddleware, authMiddleware]`. |

These files are not portable as-is; an independent rebuild should replace error reporting with its own logging/monitoring or remove it, and can drop the managed wrappers while keeping equivalent TanStack Start request/function middleware as needed.

### 2.3 Authentication and identity

| Component / helper | Base44 API / route used | Notes |
| --- | --- | --- |
| `src/api/base44Client.js` | `createClient({ appId, token, functionsVersion, serverUrl: "", appBaseUrl })` | Reads `VITE_BASE44_APP_ID`, `VITE_BASE44_FUNCTIONS_VERSION`, `VITE_BASE44_APP_BASE_URL`; token from `getAccessToken()` / `app-params.js`. |
| `src/lib/app-params.js` | `getAccessToken()` from `@base44/sdk`; localStorage keys `base44_access_token` and `token`; query bootstrap `clear_access_token`, `functions_version` | Session token handling; platform launch/bootstrap query params. |
| `src/lib/AuthContext.jsx` | `base44.auth.hasToken()`, `base44.auth.me()`, `base44.auth.logout(window.location.origin)`, `base44.auth.redirectToLogin(currentUrl())` | Mounted globally; only calls `/me` if token exists. No UI consumes it in active routes. |
| `src/lib/auth-middleware.js` | `createClientFromRequest(request)`, `getAccessToken()` | Creates lazy `context.getBase44()` from platform request headers + optional visitor `Authorization` header; helpers `requireUser`, `requireUserRoute`, `verifyCaller`. |
| `src/lib/authMfa.js` | Direct `POST /api/apps/<appId>/auth/login`, `/mfa/handoff`; `GET /api/apps/public/login-info/by-id/<appId>`; `base44.auth.loginWithProvider`, `base44.auth.setToken` | Password/social/MFA sign-in; PKCE challenge; stores verifier in `sessionStorage` `app-mfa-pkce:<appId>`. |
| `src/lib/authMfaFlow.js` | Direct `/api/apps/<appId>/auth/mfa/*`, `/api/apps/<appId>/auth/sso/login`, `/api/apps/auth/{google,<provider>}/login`; `base44.auth.setToken/loginWithProvider`; `GET /api/apps/public/login-info/by-id/<appId>` | Full MFA challenge/enrollment/management and SSO/social flow. |
| `src/lib/authReturnTo.js` | No SDK calls | Same-origin return-to sanitizer; portable if auth is rebuilt. |
| `src/lib/passwordPolicy.js` | No SDK calls | Client mirror of server password policy; portable. |
| `src/components/auth/LoginPage.jsx` | Direct `/api/apps/<appId>/...`, `base44.auth.setToken`; uses `loginWithMfa`, `signInWithProvider` | Not imported by any route. |
| `src/components/auth/RegisterPage.jsx` | Direct `POST /api/apps/<appId>/access-requests`; `base44.auth.register`, `verifyOtp`, `resendOtp`, `setToken` | Register → email code → token; supports access request flow. |
| `src/components/auth/ForgotPasswordPage.jsx` | `base44.auth.resetPasswordRequest(email)` | Unwired. |
| `src/components/auth/ResetPasswordPage.jsx` | `base44.auth.resetPassword({ resetToken, newPassword })` | Reads `?token=`. |
| `src/components/auth/MfaPage.jsx` | Direct `/api/apps/<appId>/...`; `authMfaFlow`; `base44.auth` via helpers | Unwired. |
| `src/components/auth/ConsentPage.jsx` | `base44.mcp.getConsentInfo(ctx)`, `base44.mcp.respondToConsent(ctx, action)` | MCP OAuth consent UI; expects `/oauth/consent` route and `base44/mcp/config.json` consent path (not present in recovered tree). |
| `src/components/auth/UserNotRegistered.jsx` | `useAuth().logout()` | Invite-only "not registered" screen. |

**What is not wired:** none of `src/components/auth/*` is imported by routes; there is no `_authed` route or `AuthGate` usage; no sign-in/logout buttons. `base44/auth` platform login page would be used only if `navigateToLogin()` were called, which current UI never does. On a standalone rebuild, these auth components cannot work without reimplementing Base44's auth backend endpoints and token model (or replacing them with a real auth provider).

### 2.4 Entity storage and data model

Base44 entity files under `base44/entities/` define the database schema (JSONC metadata, no SQL migrations):

- `Deal.jsonc` — normalized deals with enums, match key, status/freshness, source kind.
- `ScrapeRun.jsonc` — run telemetry; `status` enum lacks `skipped` used by runner.
- `StoreSource.jsonc` — per-store source configuration + lock (`locked_until`).
- `User.jsonc` — Base44 app user with required `role` enum `admin|user` (unused in app code).

All four declare:

```jsonc
"rls": {
  "read": {},
  "create": false,
  "update": false,
  "delete": false
}
```

- Client SDK reads are unrestricted by RLS row filters (empty read rule) while client writes are denied, forcing server-side `asServiceRole` access for pipeline operations.
- Server-side entity methods used: `Deal.filter`, `Deal.count`, `Deal.bulkCreate`, `Deal.bulkUpdate`; `StoreSource.filter/list/create/update/updateMany`; `ScrapeRun.list/create`. These map to Base44's entity SDK API and need replacement with SQL/ORM/repository methods.
- **Important:** storefront pages never query `Deal`; the integration gap is functional, not just porting effort.

### 2.5 Server functions and service-role usage

`src/lib/server-fns.js`:

- `getPipelineStatus` → `context.getBase44().asServiceRole` → `pipelineSnapshot(...)`.
- `runScrapes` → `context.getBase44().asServiceRole` → `runStoreScrape` / `runAllScrapes`.
- `setStoreSource` → `context.getBase44().asServiceRole` → `saveSource(...)`.

`src/routes/api/public-routes/scrape/run.js` → `context.getBase44().asServiceRole` → `runAllScrapes(...)` after shared-secret verification.

All call `asServiceRole`, which bypasses RLS. Only the public route has any caller check (the `x-scrape-token` secret). The three server functions have **no** `requireUser` or role check — see the security findings in `architecture-report.md`.

### 2.6 AI gateway

`src/lib/ai.server.js`:

```js
const { baseURL, token, headers } = base44.asServiceRole.aiGateway.connection();
return openaiCompatibleText(model, { name: "base44", baseURL, apiKey: token, defaultHeaders: headers });
```

- Base44 AI gateway supplies OpenAI-compatible `baseURL`, token, and headers; no API key in source; usage billed to app AI credits.
- `model = "automatic"` default.
- Unused by current routes; no chat UI or AI endpoint. If retained, must be behind `requireUser`, validated, bounded, and replaced if not on Base44.

### 2.7 Media, assets, and editor hooks

| Touchpoint | Location | Details |
| --- | --- | --- |
| Base44 media CDN URLs | `src/data/grocery.js` (`HERO_IMAGE`, `SEASONAL_IMAGE`, `BUNNY_EMPTY_IMAGE`), `src/components/Bits.jsx` (`EMPTY_IMAGE`) | Four `https://media.base44.com/images/public/6b35a9394d62370af59e6d7f/..._generated_image.png` URLs; all imagery is remote, no local assets. |
| Base44/Wix image helper | `src/components/ui/image.jsx`, `responsive-image.jsx`, `image-helpers.js`, `use-responsive-image.jsx` | Parses `media.base44.com` (`/images/public/`) and `static.wixstatic.com` (`/media/`), plus optional `VITE_BASE44_MEDIA_HOST`; builds resize/crop/AVIF/WebP transform URLs; falls back to original then a `static.wixstatic.com` generic placeholder. |
| Visual editor hooks | `use-responsive-image.jsx` listens for `base44:image-replace`; `responsive-image.jsx` emits `data-base44-image`/`data-base44-image-src`; `__root.jsx` body has `data-react-root="true"` | Builder preview/edit integration; harmless metadata in production but dead weight outside Base44. |
| Google Fonts | `__root.jsx` | Not Base44-specific, but another remote runtime dependency to self-host or retain. |

### 2.8 Build, deploy, and environment

| Item | Base44-specific aspect | Rebuild replacement |
| --- | --- | --- |
| `base44/config.jsonc` | `name: "base44-app"`, site install/build/serve commands and `outputDirectory: "./dist"`. | Replace with chosen host's build config; remove Base44 CLI/config assumptions. |
| `wrangler.jsonc` | Worker name `base44-tanstack-app`, `main: "src/server.js"`, compatibility date/flags. | New Worker name/entry or different runtime; preserve `nodejs_compat` if on Workers and server code requires Node built-ins. |
| `vite.config.js` | `base44({...})` plugin first; plugin comments require order; Cloudflare SSR environment; SSR sourcemaps exclude sources for Base44 error stack mapping; PREBUNDLE auto-generated from all deps + `partysocket`/`socket.io-client` SDK transports. | Remove `base44()` and virtual modules; reconfigure Cloudflare/TanStack Start/React; prune `optimizeDeps`; add own error monitoring if desired. |
| Environment variables | `VITE_BASE44_APP_ID`, `VITE_BASE44_FUNCTIONS_VERSION`, `VITE_BASE44_APP_BASE_URL`, optional `VITE_BASE44_MEDIA_HOST` (all compiled into browser bundle via `import.meta.env`). | Replace with own public config/env (never secrets under `VITE_*`). Values for the recovered app were provided by host/build and are not in the recovered tree. |
| Secret | `SCRAPE_RUN_TOKEN` read from `base44:runtime` secrets; set via `base44 secrets set`; route returns 401 if unset. | Set via own secret manager/env (`wrangler secret`, etc.) and read inside handler; keep it out of client bundles. |
| Deployment | README workflow: `npm ci`, `base44 login`, `base44 link`, `base44 dev`, `npm run build`, `base44 deploy` / builder publish. | Standard npm install with lockfile + own CI/deploy; no `base44` CLI or builder dependency. |
| Documentation/agent files | `AGENTS.md`, `CLAUDE.md`, `README.md` describe Base44-specific conventions, managed files, security rules. | Keep as migration reference; do not ship as runtime deps. |

## 3. Base44-only vs portable inventory

### Base44-only (must be replaced or removed)

- `@base44/sdk`, `@base44/vite-plugin` dependencies and all SDK/plugin imports.
- `base44:document`, `base44:runtime` virtual imports.
- `src/server.js`, `src/lib/error-capture.js`, `src/lib/error-capture.server.js` managed code (replace telemetry/wrapping with own solution).
- `src/api/base44Client.js`, `src/lib/app-params.js`, `src/lib/AuthContext.jsx`, `src/lib/auth-middleware.js` request/client glue.
- All `src/lib/authMfa*.js` and `src/components/auth/*` flows that call `/api/apps/<appId>/...` or `base44.auth/mcp` APIs.
- `base44/config.jsonc` and Base44 entity metadata (port schema to own migrations/models).
- `asServiceRole` calls, Base44 AI gateway connection, Base44 media URLs/image-transform component/editor hooks.
- Base44 provider headers/token transport in `vite.config.js`/server runtime.

### Portable application code (keep/adapt)

- `src/data/grocery.js` (view model/sample content — map to new backend or keep as seed/demo data).
- Custom components: `Layout.jsx`, `Brand.jsx`, `Bits.jsx`, `DealCard.jsx`, `FoodIcon.jsx`, `NotFound.jsx`, `DefaultCatchBoundary.jsx`.
- Utility libs: `basket.js`, `format.js`, `settings.js`, `useStored.js`, `query-client.js`, `utils.js`.
- Scraping domain logic: `src/lib/scraping/normalize.js`, `rules.js`, `adapters.server.js` (adapt fetch/repository), `runner.server.js` (replace entity calls and locks while preserving rules).
- Route UI/logic and design tokens: all `src/routes/*.jsx` (remove Base44-specific imports and swap data/state layer), `src/index.css`, `tailwind.config.js`, `components.json`, PostCSS/jsconfig/ESLint with adjustments.
- Unit tests `tests/scraping.test.mjs` (already pure, portable).

## 4. Replacement checklist for independent rebuild

1. **Data layer:** create own schema/migrations for deals, store sources, scrape runs (and users if auth needed). Fix `ScrapeRun.status` (`skipped`) and add unique constraint on store source. Replace `context.getBase44()` entity calls with repository functions behind proper server endpoints.
2. **Auth/authz:** decide whether accounts are needed. If not, remove AuthProvider/auth boilerplate and gate `/pipeline` behind network/admin protection. If yes, implement real session auth and admin role checks; require auth + role on pipeline server functions, and keep scheduler secret verification.
3. **Storefront data wiring:** add server functions/loaders to read real deals from DB, map snake_case entity fields to the camelCase UI model, and define store-filter behavior consistently (including `/seasonal`). Replace hard-coded `TODAY`.
4. **Scraping transport:** keep adapters/rules, replace feed fetch with SSRF-safe fetch (DNS-resolve/validate IPs, re-check redirects, timeout, size cap), and replace Base44 locks/bulk entity APIs with transactional DB equivalents. Provide a real scheduler/queue; set the run token in the new secret manager.
5. **Assets:** download/rehost the four Base44-hosted images (or regenerate equivalent art), replace `ui/image.jsx` with own image component or plain `<img>`, self-host fonts or retain Google Fonts intentionally.
6. **Build/telemetry:** remove Base44 Vite plugin/virtual modules/managed files; configure new hosting (Cloudflare or other), implement own error logging, remove `data-react-root`/`data-base44-*` visual-editor hooks.
7. **AI:** remove unused `@tanstack/ai*` and `ai.server.js`, or implement an authenticated, rate-limited AI feature on a chosen provider.
8. **Cleanup:** prune unused UI-kit/auth packages, add a lockfile, update README/AGENTS docs to the new architecture, and add runner/server auth/UI tests.
