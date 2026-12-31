# Grocery Bunny — Architecture Report

## 1. Executive summary

Grocery Bunny is a single-repository **Base44-hosted TanStack Start** application. It uses React 19, plain JavaScript/JSX (no TypeScript), file-based routes, SSR by default, server functions, and one server API route. The server runs as a Cloudflare Worker through `@cloudflare/vite-plugin`; Base44 supplies authentication, entity storage, build/publish wiring, error telemetry, and a Vite plugin.

Functionally the codebase has two largely independent layers:

1. **A design-complete storefront** (`/`, `/deals`, `/deals/:id`, `/compare`, `/grocery-list`, `/seasonal`, `/settings`, `/stores`) that reads only the hard-coded sample catalog in `src/data/grocery.js` and persists user preferences/list/stores in browser `localStorage`.
2. **An experimental deal-ingestion pipeline** (`/pipeline`, server functions, scraping library, public scheduler route) that writes normalized deals to Base44 entities (`Deal`, `ScrapeRun`, `StoreSource`) but is **not connected to the storefront** and is **not access-controlled**.

The app has no wired sign-in page, no admin gate, and no active authentication checks. Its most significant architectural risk is that every Base44-backed server function and the public scrape route invoke `asServiceRole` without an authenticated/authorized caller check.

## 2. Runtime topology

```text
Browser
  ├─ React 19 + TanStack Router (headless, file routes)
  ├─ TanStack Query (one QueryClient per request/router)
  ├─ localStorage: gb.settings.v1, gb.stores.v1, gb.list.v1, gb.recent.v1
  ├─ Base44 browser SDK (src/api/base44Client.js) + optional Base44 access token
  └─ Base44Scripts virtual module (builder/analytics hooks)
        │
        ▼  HTTPS document / server-function RPC / POST API route
Cloudflare Worker (wrangler main: src/server.js)
  ├─ TanStack Start handler; SSR for most pages, ssr:false for /pipeline
  ├─ request middleware: [errorCaptureRequestMiddleware (Base44), base44RequestMiddleware]
  ├─ function middleware: [errorCaptureFunctionMiddleware (Base44), authMiddleware]
  ├─ context.getBase44(): server SDK client from platform request headers / visitor token
  ├─ server functions: getPipelineStatus, runScrapes, setStoreSource
  └─ POST /api/public-routes/scrape/run (x-scrape-token shared-secret check)
        │
        ├─ Base44 entities: Deal, ScrapeRun, StoreSource, User
        ├─ Base44 AI gateway (helper exists, unused by routes)
        ├─ Configured JSON feed URLs (server-side fetch)
        ├─ Base44 media CDN (images) and Google Fonts
        └─ Base44 platform error reporting
```

### Startup and middleware order

- `src/start.js` exports `startInstance = createStart(...)` with:
  - `requestMiddleware`: `[errorCaptureRequestMiddleware, base44RequestMiddleware]`
  - `functionMiddleware`: `[errorCaptureFunctionMiddleware, authMiddleware]`
- `authMiddleware` only forwards a visitor's Base44 access token (`Authorization: Bearer ...`) from browser to server and creates the lazy `context.getBase44()` client via `createClientFromRequest(request)`. **It does not require authentication.**
- `requireUser`, `requireUserRoute`, and `verifyCaller` are defined in `src/lib/auth-middleware.js`; `verifyCaller` is used by the public scrape route, while `requireUser` / `requireUserRoute` are unused.
- `src/server.js` is a Base44-managed worker entry that wraps TanStack's default stream handler to report route loader errors to Base44. It is intended to remain the Worker `main` on Base44.

## 3. Frontend architecture

### Rendering and routing

- TanStack Start with `tanstackStart({ srcDirectory: "src" })` and `@vitejs/plugin-react`.
- Route files under `src/routes/` generate the route tree. The generated `src/routeTree.gen.ts` is not recovered and is regenerated at dev/build time.
- Default rendering is SSR. Only `/pipeline` sets `ssr: false`.
- `src/router.jsx` creates a fresh `QueryClient` per router (per request on the server), enables intent preloading, scroll restoration, and default error/not-found components, and wires `setupRouterSsrQueryIntegration`.
- `src/routes/__root.jsx` owns the HTML document because there is no `index.html`. It loads Google Fonts (Fraunces, DM Sans, Caveat), an inline SVG bunny favicon, CSS, `Base44Scripts`, and wraps the tree in `AuthProvider` → `Layout` → `Outlet`, plus a `Toaster`.
- `Layout.jsx` provides the fixed desktop sidebar, sticky header with search, mobile bottom navigation, footer, and links to `/stores` and `/pipeline`.

### Client state and persistence

- `src/data/grocery.js` is the de facto storefront "database": 33 deals, 4 stores, 10 categories, 10 comparison items, 17 initial list items, 4 quick actions, seasonal collections, and 3 `media.base44.com` image URLs. `TODAY = "2026-12-31"` is hard-coded and also duplicated as `export const TODAY` in `src/components/DealCard.jsx`.
- `useStored(key, initial)` lazily reads `localStorage` in an effect (SSR-safe initial render with defaults), writes on changes after load, and tolerates blocked/full storage.
- Stored keys:
  - `gb.settings.v1` — theme (`garden`/`butter`/`blush`), currency, unit, display toggles.
  - `gb.stores.v1` — selected store IDs; default `["marianos", "garden-fresh", "target"]` (Walmart excluded by default).
  - `gb.list.v1` — grocery list entries `{id, name, category, qty, checked, custom}`.
  - `gb.recent.v1` — recently viewed deal IDs; default `["strawberries", "sourdough-boule", "olive-oil"]`.
- `useSettings()` sets `document.documentElement.dataset.theme` only after load and exposes `{settings, update, loaded}`.
- All active storefront routes use hard-coded data + local state. Only `/pipeline` uses TanStack Query and server functions. There are no route loaders and no storefront reads from Base44 entities.

### Authentication UI state

- `AuthProvider` is mounted in `__root.jsx`, but `useAuth()` is only referenced by the unwired auth boilerplate (`UserNotRegistered.jsx`).
- `authQuery` calls `base44.auth.me()` only if `base44.auth.hasToken()` is true; anonymous visitors make no `/me` call.
- There are no auth routes and no sign-in/sign-out controls in `Layout` or any active page. The `src/components/auth/*` flows, MFA helpers, and MCP consent page are dormant starter code.

### Design system (summary; full detail in `component-inventory.md`)

- Tailwind CSS v3 + `tailwindcss-animate`, PostCSS + Autoprefixer.
- shadcn/ui "new-york" config, JSX (not TSX), `cssVariables: true`, Lucide icons, `@/*` alias.
- HSL design tokens in `src/index.css` define a garden palette: cream background (`42 48% 96%`), forest primary (`154 33% 27%`), moss, sage, cream, ink, strawberry, carrot, butter, lavender, blush; `--radius: 1.15rem`.
- Fonts: Fraunces for headings/display, DM Sans for body, Caveat for accent; loaded from Google Fonts in `__root.jsx`.
- Theme overrides `[data-theme="butter"]` and `[data-theme="blush"]` adjust surfaces and accents; `garden` clears the attribute.
- `tailwind.config.js` extends colours (including chart/sidebar tokens), font families, radius aliases, a 0–100 opacity scale, and accordion animations.

## 4. Backend architecture

### Server functions (`src/lib/server-fns.js`)

| Function | Method | Input validation | Handler behavior |
| --- | --- | --- | --- |
| `getPipelineStatus` | GET | none | Reads `pipelineSnapshot(context.getBase44().asServiceRole)`: sources, last 30 runs, per-store active/total counts, stale active count. |
| `runScrapes` | POST | zod `{ storeId?: enum("marianos","garden-fresh","walmart","target") }` | Runs one store or `runAllScrapes` sequentially using `asServiceRole`. |
| `setStoreSource` | POST | zod `{ storeId, kind: "none"\|"sample"\|"url", feedUrl?: string ≤500 }` plus refine: if `kind === "url"`, `isPublicFeedUrl(feedUrl)` must pass | Upserts a `StoreSource` via `asServiceRole`. |

All three are callable by anonymous visitors because no route imports `requireUser`. They bypass entity RLS via `asServiceRole`.

### Scraping pipeline (`src/lib/scraping/`)

- **`adapters.server.js`** — Four store adapters (`marianos`, `garden-fresh`, `walmart`, `target`), each with:
  - an in-code sample payload (`sample()`), and
  - an `extract(payload)` mapper from store-specific shapes to common raw deal fields.
  - `collect(storeId, source)` returns sample-extracted data for `kind === "sample"`, or `fetch(source.feed_url)` (JSON, custom User-Agent) for `kind === "url"`. It follows redirects by default and has no timeout. It does not scrape retailer HTML, logins, or APIs; URL feeds must already emit one of the four expected JSON shapes.
- **`normalize.js`** — Pure normalization: category alias mapping, unit alias/package-size parsing, unit-price computation (weight/volume/count; skipped for `bogo`/`multi_buy`), promotion type inference, stable `match_key` (store + location + external ID, or store + location + brand + slug + package), loose `softKey`, and validation (name, store, category, positive sale price, sale ≤ regular, price ≤ $500, USD only, date sanity, image URL, source URL required for URL feeds).
- **`rules.js`** — Pure merge/preservation rules (`mergeDeal` keeps known metadata when a new record is thinner, always refreshing prices), expiry status (only from a real date), stale/sharp-drop thresholds (`STALE_RATIO = 0.5`, `MAX_BULK_UPDATES = 500`), run status, and lexical public-URL validation (`https` only, rejects localhost/private hostnames/IP literals/IPv6).
- **`runner.server.js`** — Orchestration:
  - `getSource` / `saveSource` (one source row per store; note: no uniqueness constraint, `filter(..., {limit:1})` is unsorted).
  - Per-store lock via conditional `StoreSource.updateMany` setting `locked_until` for 3 minutes; `skipped` result if lock cannot be claimed; lock released in `finally`.
  - `executeRun`: collect → normalize/validate (max 500) → dedupe by `match_key` → match existing by `match_key` or `softKey` → bulk create/update → mark stale active unmatched records `unverified` only when valid count ≥ 50% of existing count → expire unmatched records whose `expiration_date < today` → create a `ScrapeRun` summary.
  - `runAllScrapes`: sequential loop over `STORE_IDS`.
  - `pipelineSnapshot`: aggregates for the `/pipeline` UI.

### Public API route

- `POST /api/public-routes/scrape/run` (`src/routes/api/public-routes/scrape/run.js`):
  - `verifyCaller(verifyRunToken)` compares header `x-scrape-token` to Base44 secret `SCRAPE_RUN_TOKEN` using a constant-time loop (length mismatch returns early).
  - If the secret is absent, verification returns null → 401.
  - On success, runs `runAllScrapes(context.getBase44().asServiceRole)` and returns per-store counts/status (no messages/URLs).
  - Intended for an external scheduler; no scheduler configuration exists in the repository.

### Server-side AI

- `src/lib/ai.server.js` exposes `gatewayModel(base44, model = "automatic")` using `base44.asServiceRole.aiGateway.connection()` and `openaiCompatibleText` from `@tanstack/ai-openai/compatible`.
- No route or server function calls it; there is no chat/AI UI. If wired later it needs `requireUser` + validated/bounded input because it spends app AI credits.

## 5. Data model and storage

All entities live in Base44; there are no SQL migrations or local schema files beyond the JSONC metadata in `base44/entities/`. Each entity has `rls.read = {}` and `create/update/delete = false`, so direct client writes are blocked; the server's `asServiceRole` bypasses RLS.

| Entity | Purpose | Required fields | Notable fields / enums |
| --- | --- | --- | --- |
| `Deal` | Normalized store deal records | `store_id`, `product_name`, `sale_price`, `status` | `store_id` enum 4 stores; `category` enum 10; `promotion_type` enum; prices/currency; package/unit fields; `expiration_date`, `start_date`; `status` enum `active\|expired\|unverified\|unavailable`; `match_key`, `last_checked`, `source_kind` enum `sample\|url`, `sample`, `notes`. |
| `ScrapeRun` | Run history/telemetry | `store_id`, `status` | `status` enum **only** `success\|partial\|needs_attention\|failed\|not_configured`; timings/counts (`retrieved`, `valid`, `rejected`, `created`, `updated`, `expired`), `message`, `source_kind`, `sample`. |
| `StoreSource` | Per-store source configuration and lock | `store_id`, `kind` | `kind` enum `none\|sample\|url`; `feed_url`, `enabled`, `notes`, `locked_until` (date-time). |
| `User` | Base44 app user profile | `role` | `role` enum `admin\|user`; not read or enforced anywhere in app code. |

### Storefront data model (separate from Base44 entities)

`src/data/grocery.js` objects use camelCase shapes (`id`, `name`, `brand`, `category`, `storeId`, `sale`, `original`, `sizeQty`, `sizeUnit`, `badge`, `featured`, `gardenPick`, `seasonal`, `holiday`, `expiresOn`, `description`, `conditions`) that do **not** match the `Deal` entity (snake_case, `product_name`, `sale_price`, etc.). Any migration to live data requires an explicit mapping layer.

## 6. Integrations and external services

| Integration | Where | Nature |
| --- | --- | --- |
| Base44 platform/SDK | `src/api/base44Client.js`, `src/lib/app-params.js`, `src/lib/auth-middleware.js`, `AuthContext`, auth boilerplate, server functions, scrape route | Auth/session, entity CRUD, platform headers, secrets, AI gateway, MCP consent. |
| Base44 Vite plugin / virtual modules | `vite.config.js`, `base44:document`, `base44:runtime` | Build/editor/HMR/analytics/visual-edit integration; `Base44Scripts`; `secrets.get`. |
| Base44 media CDN | `grocery.js`, `Bits.jsx`, `ui/image.jsx`/`image-helpers.js` | Three generated images + one empty-state URL; Wix/Base44 image transforms, AVIF/WebP, fallback to `static.wixstatic.com`. |
| Google Fonts | `__root.jsx` | Fraunces, DM Sans, Caveat stylesheet/preconnect. |
| Configured public JSON feeds | `setStoreSource` → `adapters.server.js` | Server-side `fetch` of an owner-supplied HTTPS URL, parsed as one of four store-specific JSON shapes. |
| External scheduler (not included) | `/api/public-routes/scrape/run` | Can POST with `x-scrape-token`; app has no scheduler binding. |
| Base44 AI gateway | `ai.server.js` | Imported adapter helper, unused. |
| Stripe, Leaflet, Recharts, Three, jsPDF, etc. | `package.json` / unused UI kit | Not used by active app. |

## 7. Security, authentication, and authorization findings

### High — Anonymous callers can use `asServiceRole` server functions

`src/lib/server-fns.js` calls `context.getBase44().asServiceRole` in all three functions without `.middleware([requireUser])` and without any ownership/role check. The project's own `AGENTS.md` states `asServiceRole` bypasses every entity access rule and must be used only after `requireUser` plus an ownership/role check, or in a signature-verified webhook.

Consequences for any deployed instance:

- Anyone who can reach the app can read pipeline operational data (`getPipelineStatus`): all store source feed URLs, recent run messages/counts, total/active/stale deal counts.
- Anyone can trigger expensive or repeated scrape runs (`runScrapes`) for one or all stores.
- Anyone can change a store's source (`setStoreSource`), including turning feeds off or pointing them at a URL they control.
- No `User.role` check exists anywhere; the `admin` role is unused.

### High — Feed URL validation is vulnerable to SSRF bypass and redirects

`isPublicFeedUrl` in `rules.js` performs only lexical checks on the URL (`https`, hostname not localhost/`.local`/`.internal`, not an IPv6 literal, not an IPv4 literal, not matching a few private IPv4 regexes). It does **not** resolve DNS or inspect the connected address, and `collect()` uses default `fetch` behavior, which follows redirects. A public hostname that resolves to `127.0.0.1`/link-local/RFC1918 (DNS rebinding or attacker-controlled DNS) or an allowed HTTPS host redirecting to an internal address can make the Worker fetch internal resources. Combined with anonymous `setStoreSource`, an attacker can configure such a URL directly. There is also no fetch timeout/size limit, and response JSON parsing can consume arbitrary memory/CPU within Worker limits.

### Medium — `ScrapeRun` schema rejects the `skipped` status used by the runner

`runner.server.js` returns `status: "skipped"` when a store lock is held (`skippedRun`), and `pipeline.jsx` has UI styling for `skipped`. However `base44/entities/ScrapeRun.jsonc` enumerates only `success`, `partial`, `needs_attention`, `failed`, `not_configured`. On a real Base44 deployment, recording a skipped run via `ScrapeRun.create` should fail schema validation (or the run will not be persisted), and callers may see a server error instead of a skip summary.

### Medium — No authentication is wired; Authorization model is incomplete

- No sign-in routes or `_authed` route exist; `requireUser` and `requireUserRoute` are unused.
- Client entity reads are governed by `rls.read = {}` (no row restriction on Base44's rules model); all writes disabled for client SDK, forcing server-side service-role operations. This is exactly the pattern that requires server-side authz, which is missing.
- `AuthContext` can call `base44.auth.me()` if a token happens to be present, but nothing renders a login/logout flow.
- The app therefore currently relies entirely on whatever visibility/deployment setting the Base44 app has; if published publicly, `/pipeline` and every server function are exposed.

### Medium — Operational/robustness gaps in the pipeline

- No uniqueness constraint on `StoreSource.store_id`; duplicate rows can cause arbitrary source selection.
- `fetch` has no timeout; a slow feed can hang a run and hold a store lock for up to the 3-minute expiry while work continues.
- No pagination for existing deals beyond `limit: 500`; data beyond that is not reconciled.
- Stale marking only applies when the new run returns ≥ 50% of existing records; a repeatedly degraded feed can leave outdated records `active` indefinitely (the sharp-drop guard prevents mass invalidation but has no alerting/retry path beyond status `needs_attention`).
- `setStoreSource` accepts any syntactically valid feed URL; no verification fetch/format check happens before saving.
- Error messages from `collect` include the upstream error string in `ScrapeRun.message`; low risk, but external error text is persisted and shown in the UI.

### Low — Public scheduler route details

- `sameToken` exits immediately on length mismatch, so token length leaks through timing (minor; the token is a server-side secret and the endpoint has no rate limit).
- If `SCRAPE_RUN_TOKEN` is unset, all requests are rejected (safe fail-closed).
- The route has no explicit rate limiting; each successful call runs all four stores sequentially (bounded to 500 records per store, but still potentially expensive).

### Low — SSR/date consistency concerns

- `TODAY` is hard-coded (`2026-12-31`) in two files. Expiry filtering and "ending soon" displays will diverge from real time after that date, and the duplicate constants can drift.
- `format.js` uses `date-fns` `format(parseISO(iso), ...)` without explicit locale/time zone, while `AGENTS.md` calls for explicit locale/time zone; server/client rendering could differ around date boundaries or for non-default environments.

## 8. Feature completeness and gaps requiring replacement/rework

| Area | Current state | Needed for a real independent app |
| --- | --- | --- |
| Live deals catalog | Storefront pages read static `grocery.js`; scraped `Deal` rows are never queried by UI. | Query real deals from a database (or static build data), map entity fields to UI view model, filter by real dates/stores. |
| Store selection | Local-only selection affects home/deals/compare, but **not** `/seasonal` (seasonal/holiday deals ignore selected stores). | Decide intended behavior and apply consistently; persist server-side if accounts exist. |
| Grocery list & settings | localStorage only; `matchDeal` matches by name substring against static deals; basket totals are estimates. | Account-backed persistence (if multi-device) or keep local intentionally; real price matching; data export/reset. |
| Auth | Only Base44 starter boilerplate, unwired. | Either remove auth entirely for a local/static rebuild, or implement real sign-in/session and gate `/pipeline`/admin actions. |
| Admin/pipeline authorization | No gate; server functions use service role anonymously. | Require authenticated admin role on every pipeline server function; audit-log source changes/runs; validate ownership. |
| Scraping sources | Sample feeds + generic owner-supplied JSON URL feeds only. No retailer API/HTML adapters. | Decide real data-source strategy (licensed feeds/APIs/manual curation); compliant fetching with SSRF-safe URL fetch, timeouts, retries, size caps, scheduling. |
| Scheduled runs | Endpoint exists; no scheduler or secret provisioning in repo. | External cron/queue + `SCRAPE_RUN_TOKEN`/secret manager; monitoring/alerts for failed/sharp-drop runs. |
| AI | Adapter helper only. | Remove unless an authenticated, bounded AI feature is planned. |
| Assets/fonts | Remote Base44 media URLs and Google Fonts. | Download/rehost or license assets; self-host fonts or accept third-party dependency. |
| Platform services | Base44 SDK, Vite plugin, virtual modules, managed server/error-capture, Base44 auth API, AI gateway. | Replace all Platform touchpoints (see `base44-dependencies.md`). |
| Tests | 14 pure unit tests for normalize/rules only. | Add runner integration tests (mock entity store), server-function auth tests, route/UI tests, build/lint checks in CI. |

## 9. Testing and quality tooling

- `npm test` → `node --test tests/scraping.test.mjs`: **14 tests**, all pure functions in `normalize.js`/`rules.js` (normalization, validation, unit prices, match keys, merge, expiry, stale/sharp-drop, status, feed URL rules). No tests for `adapters.server.js`, `runner.server.js`, `server-fns.js`, the public route, routes/UI, or `useStored`/`basket`/`format`.
- `npm run lint` → ESLint 9 flat config, ignoring `node_modules`, `dist`, `.wrangler`, `.tanstack`, generated route tree, and `src/components/ui/**`; rules include `react-hooks/rules-of-hooks` and `no-unused-vars` warning. No TypeScript type checking.
- Build uses Vite 8 and Cloudflare Vite plugin; `optimizeDeps.include` is auto-generated from every dependency in `package.json`, including many unused packages.

## 10. Rebuild recommendation (ordered)

1. **Decide product scope first:** is this a local-only demo with sample data, or a real deal-ingestion app? The current code is a polished demo UI plus an unintegrated ingestion prototype.
2. **Choose the replacement data layer** (e.g. Postgres/SQLite) and preserve the `Deal`/`StoreSource`/`ScrapeRun` models, but fix the `ScrapeRun.status` enum (`skipped` or avoid persisting skipped runs), enforce one `StoreSource` per store, and add migrations/seed data.
3. **Build the storefront against real data** with a clear view-model mapping and consistent store filtering. Replace hard-coded `TODAY` with a single clock abstraction/testable date.
4. **Secure the admin surface:** real auth + role check on every pipeline server function, authentication on the scheduler route via secret, and no service-role access from anonymous handlers.
5. **Harden feed fetching:** allowlist/deny private IPs after DNS resolution, re-validate each redirect, disable or manually follow redirects, add timeouts and max response size, and rate-limit scrape triggers.
6. **Prune dependencies and UI kit** to only what is used, add a lockfile, remove or replace Base44-specific files, self-host/replace images and fonts, and add integration/route tests.
