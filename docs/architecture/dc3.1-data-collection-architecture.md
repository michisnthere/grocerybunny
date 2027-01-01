# DC3.1 — Overall Data Collection Architecture

**Status:** Design proposal for owner review. No application code, API route, adapter, Inngest function, database schema, migration, dependency, deployment, or live data collection was added or changed.

**Date:** 2027-01-01

**Scope:** Rights-first, retailer-independent architecture for collecting grocery promotion data, storing a shared catalog, generating personalized deal collections, and delivering them to the React + Vite frontend. The initial retailer candidates are Mariano's, Garden Fresh Market, and Jewel-Osco. Sam's Club is excluded. Walmart and Target are out of scope.

**Labels used in this document:**

- **Approved** — established by `AGENTS.md`, the approved stack, or explicit owner direction for DC3.
- **Provisional** — recommended design choice. It needs owner review before implementation.
- **Open** — unresolved question or assumption that needs an answer before the related milestone.

This document is not legal advice. Public accessibility is not permission.

---

## 1. Purpose, principle, and current baseline

### 1.1 Core principle

The collection system is **rights-first** and **retailer-independent**.

- A written permission record controls whether a source may be used at all.
- A source adapter performs retrieval only after the permission gate allows that method and purpose.
- Shared services handle extraction, validation, storage, freshness, and delivery in the same way for every retailer.
- No part of the pipeline requires web scraping or vision extraction. Official APIs, authorized partner feeds, permitted PDFs, and permitted web pages all pass through the same pipeline.
- No production collection starts while a source is unapproved.

### 1.2 Current baseline found in the repository

| Area | Verified state | Impact on DC3 |
| --- | --- | --- |
| Stack | React + Vite; Node.js ES modules; Neon PostgreSQL with `DATABASE_URL` pooled and `DATABASE_URL_DIRECT` for migrations; Drizzle ORM; Better Auth; Inngest is the approved job system but has no code yet; Vercel is the approved host but has no API routes yet. | Keep these choices. Do not introduce a second framework, job system, ORM, or auth system. |
| Frontend | Routes exist for dashboard, preferences, deals, a generated collection view, saved collections, and collection detail. | Keep this UI shape. Replace demo data calls with backend APIs in a later milestone. |
| Deal generation today | `src/deals/dealGenerationService.js` uses local fixture deals and a simulated progress flow. It never calls a retailer or the network. | This is a demo boundary. The real workflow belongs behind the backend API and Inngest. |
| Saved collections today | `src/collections/savedCollectionsService.js` uses browser `localStorage`. It is not tied to an account. | Server-side account storage and snapshots must replace this later. The database tables already support it. |
| Database foundation | 21 tables exist in 8 migration steps: auth, reference data, catalog, collection runs, price observations, promotions, generation requests, snapshots, and grocery lists. | Reuse these tables where possible. Gaps are listed below. |
| Collection coordination | `catalog_collection_runs` has lease, heartbeat, retry count, status, and a partial unique index for one active run per retailer. `src/db/collection-runs.js` has transactional claim, reclaim, and heartbeat helpers. | This is the base for duplicate-job prevention. Do not add a second lock system. |
| Append-only history | Database guards prevent direct updates/deletes on `price_observations` and protect promotion terms. | The default model keeps price and promotion history. A source permission that forbids history cannot use this path without a reviewed design change. |
| Retailer scope | The database seed and frontend retailer options still include Walmart and Target. The current preference options have only the original four retailers. | Owner direction for DC3 removes Walmart and Target. A later cleanup must reconcile seed data, frontend options, and display. Do not change them in DC3.1. |
| Source rights | No source authorization table, method registry, permission version, allowed-use flags, retention rules, or source adapter exists. | This is the main missing foundation for DC3. |
| Location model | No `retailer_locations` table and no location columns on listings, observations, promotions, or runs. | All three candidates have store-dependent or store-restricted offers. DC3.8 decides one explicitly user-selected location per retailer, with no silent default. Schema is still not implemented. |
| Raw source and extraction records | No table or storage design exists for raw flyer files, page images, extraction attempts, model outputs, or evidence quotes. | DC3 must define these boundaries and provenance. A schema proposal is a later milestone. |
| Backend HTTP and jobs | No `api/` folder, Vercel functions, Inngest client, or Inngest serve endpoint was found. | The backend path must be built from scratch in a later milestone. |

### 1.3 Current retailer status (from DC2.1)

| Retailer | Status | Allowed method today | Notes |
| --- | --- | --- | --- |
| Mariano's | Blocked — permission required | None | Prefer a Kroger partner agreement covering Mariano's stores, automated collection, storage, comparison, and commercial display. Weekly ad is dynamic and store-specific. |
| Garden Fresh Market | Blocked — permission required | None | Best first request. One public PDF, four pages, no login or bot check, two stores. Public access is not reuse permission. |
| Jewel-Osco | Blocked — permission required | None | Prefer an Albertsons partner feed or written approval. Weekly ad is interactive and store-specific. |
| Sam's Club | Excluded | None | Human-check redirect, membership-gated offers, HTML listing, restrictive terms. Revisit only with a written partner feed. |
| Walmart, Target | Out of scope | None | Removed by owner direction for DC3. Retain old research only as history. |

**Result:** production collection must remain disabled. The architecture must make that the default state, not a setting that someone can forget to turn off.

---

## 2. Architecture overview

### 2.1 System context and data flow diagram

```mermaid
flowchart TB
  subgraph Client["Browser — React + Vite"]
    UI["Pages, preferences, deal views, saved collections, exports"]
  end

  subgraph Vercel["Vercel — Node.js ES modules"]
    API["HTTP API functions\nBetter Auth session check\nInput validation, ownership checks"]
    SERVE["Inngest serve endpoint\nSigned workflow entry point"]
    GEN["Generation workflow steps"]
    COL["Collection workflow steps"]
    EXT["Extraction and validation steps"]
  end

  subgraph InngestCloud["Inngest Cloud"]
    ORCH["Durable events, steps, retries, concurrency keys"]
  end

  subgraph Neon["Neon PostgreSQL — via Drizzle"]
    AUTH[("Auth, profiles, preferences")]
    RIGHTS[("Source registry and permission records")]
    CATALOG[("Shared catalog, observations, promotions")]
    RUNS[("Collection runs, provenance")]
    USERDATA[("Generation requests, snapshots, lists")]
  end

  subgraph Workers["Collection worker modules — Node.js ESM"]
    GATE["Permission gate"]
    ADAPTER["Selected retailer adapter\nAPI / feed / PDF / permitted web"]
    RAW["Raw source handler and page manifest"]
    PARSE["Deterministic extractor"]
    VISION["Optional vision gateway via OpenRouter"]
    VALIDATE["Deterministic validation and normalization"]
  end

  subgraph External["External services"]
    RETAIL["Authorized retailer source\nAPI, partner feed, PDF, or web page"]
    OR["OpenRouter — optional\nfree vision model only after approval"]
    OBJ["Optional restricted object storage\nonly if permission allows raw retention"]
  end

  UI -->|HTTPS + session cookie| API
  API --> AUTH
  API --> RIGHTS
  API --> CATALOG
  API --> USERDATA
  API -->|"emit event after commit"| ORCH
  ORCH --> SERVE
  SERVE --> GEN
  SERVE --> COL
  SERVE --> EXT
  GEN --> RUNS
  GEN --> USERDATA
  GEN --> CATALOG
  COL --> GATE
  GATE --> RIGHTS
  GATE --> ADAPTER
  ADAPTER -->|"allowlisted method only"| RETAIL
  ADAPTER --> RAW
  RAW --> OBJ
  RAW --> PARSE
  RAW --> VISION
  VISION -->|"approved free model only"| OR
  PARSE --> VALIDATE
  VISION --> VALIDATE
  VALIDATE --> CATALOG
  VALIDATE --> RUNS
  EXT --> RUNS
  EXT --> OBJ
```

**Pipeline in one line:**

`permission gate → selected source adapter → raw snapshot + page manifest → extraction → deterministic validation/normalization → shared catalog and provenance → freshness checks → per-user generation filtered by preferences → privacy-safe API → saved snapshots and frontend display`

### 2.2 Main components

| Component | Main job | Does not do |
| --- | --- | --- |
| React + Vite browser app | Display deals, preferences, generation progress, saved collections, and exports. | Direct database access, retailer calls, secret handling, permission decisions. |
| Vercel HTTP API | Authenticate with Better Auth; validate input; enforce user ownership; create requests; read shared catalog and user snapshots; emit events. | Long retailer collection or extraction inside one HTTP request. |
| Inngest workflows | Run durable multi-step collection, waiting, retries, fan-out, fan-in, and timeouts. Provide event and concurrency keys. | Own business state or replace database records. |
| Collection worker modules | Run the permission gate, adapter, raw handling, extraction, validation, and persistence steps. | Accept a retailer call without a valid permission record. |
| Shared extraction and validation service | Convert authorized source content into a common candidate shape with evidence, then apply deterministic rules. | Let AI decide canonical matches, final prices, savings, or source access. |
| Neon PostgreSQL | Hold durable source rights, catalog, run history, provenance, generation requests, and snapshots. | Store large raw flyer binaries by default. |
| Optional object storage | Hold raw source files or rendered pages only when permission and retention policy allow it. | Public serving, or use without a provider decision and retention limit. |
| Retailer adapter | Fetch and describe one retailer source using one authorized method. | Decide permission, write shared tables directly, or know about user preferences. |
| OpenRouter | Optional vision-model gateway for page extraction after model and processor approval. | Automatic paid fallback, model choice in the database, or production use today. |

---

## 3. End-to-end data flow

### 3.1 Step 1 — Retailer/source authorization

**Provisional design.**

Before any retrieval, a source must have an active authorization record that covers the intended action.

The record sits above the adapter. It is not a note in source code and not a value in `.env`.

A permission record should state:

- **Who and what:** retailer, banner, covered store locations, source endpoint or publication, and collection method.
- **Status:** `pending`, `approved`, `suspended`, `expired`, `revoked`, or `excluded`. Only `approved` allows activity.
- **Allowed collection:** automated retrieval, allowed frequency, request limits, and whether user-triggered on-demand runs are allowed.
- **Allowed processing:** temporary storage, page rendering, text extraction, OCR, and third-party model processing by named provider or model class.
- **Allowed retention:** raw file lifetime, page image lifetime, extracted record retention, price-history retention, and whether old flyers can be archived.
- **Allowed use:** shared catalog, cross-user display, price comparison, saved collection snapshots, exports, attribution text, and revocation/removal duties.
- **Commercial and display scope:** commercial use, image display/hotlink/cache rules, disclaimers, and covered jurisdictions/stores.
- **Evidence:** written agreement reference, document version/hash, owner approver, effective date, expiry/review date, and change notes.

**Gate behavior:**

- The gate runs before discovery, retrieval, extraction, storage, and display.
- No active approval means the source is `blocked_permission`. No adapter call is made.
- If approval allows collection but not AI processing, the pipeline uses deterministic extraction or stops. It never sends pages to a model anyway.
- If approval forbids price history or saved snapshots, the source must not be enabled on the normal append-only storage path. A reviewed storage exception would be needed first.
- An adapter checks that its endpoint and retrieval method match the approved record. It cannot widen scope on its own.
- Permission checks use the record version recorded on the run. A later revocation blocks display and triggers the removal process defined below.

### 3.2 Step 2 — Source discovery and retrieval

**Provisional design.**

**Adapter selection.** The system looks up enabled source records for a retailer. It chooses an approved method in priority order: official API or partner feed first, then permitted PDF, then permitted webpage or image. If more than one approved source exists, the registry records priority and conflict policy. A source is eligible only when its permission record and location scope match the request.

**Shared collection-run coordination.** User demand does not create per-user retailer fetches.

1. On demand, the API checks the latest usable shared catalog for each selected retailer and location.
2. If fresh data exists, it reuses it.
3. If data is missing, stale, or expired, it looks for an active shared run for the same retailer and source and attaches to it.
4. If no active run exists, it creates one queued run and emits one Inngest event with a deterministic event ID derived from the run ID.
5. The partial unique index on active runs per retailer is the correctness guard. Inngest concurrency is a second guard.
6. The worker claims the run with the existing lease helper. It renews the heartbeat. A crashed worker's run can be reclaimed only after the lease expires.

**Retrieval rules:**

- Use one adapter and one approved method for a run. Record the method and permission version.
- Discovery finds the current publication or feed page for the approved store/location scope. It does not guess alternate hosts or use search-engine copies.
- Fetch only with declared timeouts, size limits, rate limits, and a clear client identifier. Honor source rate limits and `Retry-After`.
- Never bypass a login, paywall, CAPTCHA, bot challenge, or access-control redirect. A challenge is a hard stop for that source and creates an operational alert.
- Keep one fetched byte snapshot per run. If the source changes mid-run, do not mix pages from two versions. Use the fetched snapshot and record its URL, timestamp, and hash.
- Conditional requests (`ETag`, `Last-Modified`) are allowed when the source supports them, but do not skip renewal incorrectly when an ad validity window changes.

### 3.3 Step 3 — Raw source handling

**Provisional design.**

Raw input is treated as untrusted data.

**Per-run artifact manifest.** Store metadata in PostgreSQL and, only if permitted, raw bytes in restricted object storage:

- Retailer, source, store/location scope, method, and permission version.
- Retrieval URL, redirect chain, HTTP status, content type, size, and SHA-256 hash.
- Retrieval time, source publication dates, and page count.
- Page/image references with dimensions, checksum, and source kind: structured API payload, PDF text, PDF rendered page, or permitted page image.
- Adapter and extractor versions; workflow run ID.

**Storage modes:**

| Mode | When to use | Raw bytes |
| --- | --- | --- |
| Ephemeral worker processing (default) | Permission allows processing but not long-term raw storage. | Keep only in worker memory/temp storage for the run. Delete after derived records and audit metadata are saved. |
| Restricted object storage | Permission explicitly allows raw or page retention. | Private bucket/prefix per retailer; encryption; no public URL; short, defined retention; deletion job. Provider is an open decision because the approved stack does not name one. |
| Manual owner-supplied fixture (research only) | DC2.1 testing before any production collection approval. | Not a production source path. Must not enter the catalog. |

**Quarantine rules:** reject wrong file type, oversized files, too many pages, corrupt PDFs, encrypted PDFs, and unexpected HTML. Do not execute scripts. Treat filenames, metadata, and flyer text as untrusted input.

### 3.4 Step 4 — Extraction

**Two allowed paths. AI is optional.**

| Path | Input | Method | AI needed? |
| --- | --- | --- | --- |
| Deterministic structured extraction | Official API JSON or authorized partner feed | Adapter maps source fields into the common candidate format. Rules parse sizes, prices, dates, and conditions where the source format is defined. | No |
| Document/page extraction | Permitted PDF or image | Use a text layer where it is useful and layout-aware extraction where needed. Use vision extraction only when permission allows third-party processing and an approved model exists. | Sometimes |
| Manual review path | Any quarantined or conflicting candidate | An operator checks the source image and corrects or rejects the candidate through a controlled script or future tool. No admin UI is approved for the initial version. | No |

**Vision extraction boundary (provisional):**

- Place AI only in the page-reading step: turn a page image into a strict JSON candidate with a quote or text evidence for each field.
- Send one page at a time, with the same extraction schema used by the research harness.
- Use OpenRouter only as a gateway. Both `particle-ai/particle-1:free` and `google/gemma-4-26b-a4b-it:free` are **provisional, not production-approved**. They passed one synthetic flyer only. Real flyer testing is blocked.
- Require free-route preflight, `provider.allow_fallbacks = false`, a model-match check, and a stop on any cost above `$0` or unverified cost. A model fallback is allowed only when both models are approved for production and the permission covers the processor. Never switch models silently.
- Require permission to send source content to the model provider. The OpenRouter free routes have training or prompt-retention terms. Approval for one route is not approval for all routes.
- Record model ID, route, prompt version, schema version, raw output reference, latency, token use, reported cost, and verification result.
- Do not use AI for deterministic tasks: authorization, price arithmetic, savings, date checks, duplicate detection, canonical matching, or publishing.

**Extraction records:** every attempt is an immutable record linked to the run, artifact, and page. It includes raw output (in restricted storage or bounded database JSON), parsed candidates, validation results, and error code. A retry creates a new attempt, not an overwrite.

### 3.5 Step 5 — Validation and normalization

**Deterministic validation is required before anything enters the shared catalog.**

Validation runs in fixed order:

1. **Structure:** strict JSON schema for AI output; required types; bounded strings; item count limit; no extra fields that could inject instructions.
2. **Evidence:** each accepted item must link to a page or source record and to visible support for its title, price, unit, condition, and date. Missing evidence means `unverified` or rejected. Do not infer from a similar item.
3. **Money:** numeric USD values, non-negative, bounded, and no float rounding errors. A promotional price must be lower than a comparable regular price before showing savings. If regular price is absent or ambiguous, keep it `NULL` and do not calculate savings.
4. **Quantity and unit:** normalize only when the printed unit is clear. Mark `size_reliable` only when size and unit are trustworthy. Unit price is computed only from reliable values. Preserve multi-buy rules such as "4 for $5" instead of turning them into a plain unit price.
5. **Conditions:** keep original condition text verbatim. Set structured flags only when the source supports them: membership, coupon code, minimum quantity, minimum spend, store-only, limit per customer. A conditional price must never look universal.
6. **Dates:** parse only printed or source-supplied dates. Use the retailer timezone. Treat the flyer's end date as a hard stop. Reject dates outside the source validity window unless the source clearly states a separate item window. Reject placeholder dates such as `9999-12-31`.
7. **Identity:** prefer source external ID, then GTIN/UPC. If neither exists, create a versioned deterministic `source_key` from store/location scope, normalized brand, title, size, unit, and variant. Never merge different variants just to remove duplicates.
8. **Matching:** AI may propose a canonical product candidate, but only a confirmed match sets `retailer_listings.canonical_product_id`. Use conservative rules: exact GTIN with compatible size, or manual/reviewed confirmation. Candidate matches never take part in price comparison.
9. **Deduplication:** compute a promotion fingerprint from normalized fields and upsert by the existing run/listing/fingerprint key. Duplicate rows from retries are rejected. Conflicting values for the same item create separate candidates or an unverified flag, not a silent overwrite.
10. **Counts and diagnostics:** update seen, created, updated, and rejected counts. Store bounded, non-sensitive error detail.

**Classify every candidate** as `accepted`, `unverified`, or `rejected`. Only `accepted` rows enter current shared catalog queries. `unverified` items are withheld pending review and never displayed as verified savings.

### 3.6 Step 6 — Shared catalog and promotion storage

**Approved data principles plus provisional source records.**

**Existing tables to reuse:**

- `retailers`, `categories` — reference data. Needs scope cleanup for the new retailer list.
- `canonical_products`, `retailer_listings`, `product_match_candidates` — product identity and conservative matching.
- `catalog_collection_runs` — shared work records and leases.
- `price_observations`, `promotions` — append-only observations and offers with run provenance.
- `deal_generation_requests`, `deal_generation_request_retailers`, `generated_collections`, `generated_collection_items` — user generation and snapshots.

**Proposed additions for a later schema review (not implemented now):**

| Conceptual record | Purpose |
| --- | --- |
| `retailer_sources` | One row per retailer + source method/adapter + destination type + enabled state. |
| `source_authorizations` | Versioned written-permission record with scopes, stores, evidence, dates, and status. |
| `source_locations` / `retailer_locations` | Store/banner scope for prices and promotions. Links runs, listings, observations, and snapshots to a real location. |
| `source_artifacts` | Metadata for one fetched snapshot: URL, hash, content type, size, permission version, storage pointer when allowed. |
| `source_pages` | Page/image manifest for a document snapshot. |
| `extraction_attempts` | Model or parser version, prompt/schema version, raw output pointer, cost/latency, validation outcome. |
| Provenance columns on listings/observations/promotions | Link to source, artifact, page, and extraction attempt where they are not already in `collection_run_id` and `source_url`. |

The exact columns and migrations are for a later milestone. Do not add them in DC3.1.

**Write model:**

- Each successful run appends new `price_observations` and `promotions`. Never overwrite prior observations.
- Use `(collection_run_id, listing_id)` and `(collection_run_id, listing_id, fingerprint)` uniqueness for idempotent retries.
- A new observation sets `observed_at`, `last_seen_at`, and its run/source provenance.
- Mark a previous promotion superseded only when a newer valid observation for the same offer identity replaces it. Keep old rows for history unless retention rules require deletion.
- A failed run writes no partial catalog rows that pretend to be current. Use page-level transactions, or commit accepted pages as a `partial` run with clear status. Old valid rows stay in place.
- Keep user data separate: shared catalog rows belong to no user; only generation requests, saved snapshots, preferences, and lists are user-owned.

### 3.7 Step 7 — Freshness and expiration management

**Provisional policy on top of approved principles.**

The system tracks several timestamps. Do not collapse them into one "last updated" value:

- `observed_at` — when the data was collected.
- `valid_from` / `valid_until` — when the offer is valid according to the source.
- `last_seen_at` — when the offer was last confirmed.
- `finished_at` / run status — whether collection succeeded, was partial, failed, or timed out.
- `data_as_of` — the catalog timestamp actually used by a generation request.
- Permission effective/expiry/revocation — whether the source may still be used or displayed.

**Read-time availability rules:**

1. If approval is missing, expired, or revoked, do not show current data from that source. Apply the agreement's removal rule to stored rows and snapshots.
2. If `valid_until` has passed, the offer is expired. Do not show it as current, even if a recent run succeeded.
3. If data is within its printed validity window but older than the retailer's `catalog_fresh_for_minutes`, it is stale. Trigger an on-demand refresh when a user generation needs that retailer.
4. If refresh fails, preserve the old catalog data for history and diagnostics. Do not present stale prices as verified current savings. The generation request records the failure or stale warning for that retailer. Other retailers continue.
5. If source validity is unknown, treat the data as limited or unverified. Do not invent an expiry date.
6. Do not rely only on a stored `promotions.status` column. Derive current eligibility at query time from permission status, validity dates, run state, and freshness. A maintenance job may update convenience fields later, but read-time checks remain the guard.

**Caching strategy:**

- The shared Neon catalog is the cache of approved retailer data. Reuse it across all users.
- Use in-process or CDN caching only for public, non-personal data and only with explicit revalidation. Never cache authenticated or private responses in a shared CDN.
- No per-user retailer fetch cache. Freshness and active-run reuse serve multiple users.
- Expiry is computed at read time, so it does not need a cron job. Scheduled prewarming or cleanup jobs are deferred until the owner approves them. The existing run trigger stays `on_demand`.

### 3.8 Step 8 — Personalized deal generation

**Approved workflow shape from the database design, with DC3 additions.**

1. A signed-in user selects retailers, categories, and product interests in the frontend and presses **Generate My Deals**. The frontend sends the request to a Vercel API function with the Better Auth session cookie and an idempotency key.
2. The API derives `user_id` from the session. It creates one `deal_generation_requests` row with a validated `preferences_snapshot`. It creates one `deal_generation_request_retailers` row for each selected retailer.
3. Selected retailers are filtered against the supported, in-scope list. A selected retailer with no approval becomes `unavailable` or `skipped` with a user-safe reason. It is not silently treated as successful.
4. For each retailer, the API checks location scope, source approval, current validity, and freshness. Fresh data is linked and marked `using_fresh_catalog`. Missing, stale, or expired data attaches to an active shared run or queues one, then marks `waiting_for_collection`.
5. The API commits the request and emits one Inngest event for the generation request. Inngest runs one isolated branch per retailer. Each branch waits for its shared collection run or uses fresh data. A timeout produces a per-retailer failure, not a whole-request failure.
6. Ranking loads only accepted, non-expired promotions with confirmed listing/product data and allowed location scope. It applies the user's retailer, category, interest, and price/savings preferences. Existing ranking ideas can be reused, but no ranking input may be invented.
7. When all retailer branches resolve, the request becomes `completed` if all selected retailers produced usable data, `partial` if at least one did and one failed or was unavailable, or `failed` if none did. Warnings list the affected retailers and reasons without exposing internals.
8. If the action saves a collection, the snapshot is written in one transaction from the exact rows used for ranking. It records `data_as_of` and per-item provenance. If the user only previews, the generated result can live in the request scope until an explicit save.

A selected retailer with no usable data never blocks a usable retailer from appearing.

### 3.9 Step 9 — Saved collection creation

**Approved snapshot principle plus provisional server flow.**

- A saved collection belongs to one user and one generation request. Ownership is checked with the verified session on every read, rename, delete, and export.
- Saving is idempotent. A repeated save for the same request returns the existing collection instead of creating a duplicate. Use the existing unique `generated_collections.request_id` constraint, and an API idempotency key where needed.
- The server copies displayed fields into `generated_collection_items`: retailer name, product name, brand, image URL, size, prices, promotion type/conditions, validity dates, source URL/product URL, observation time, and freshness time. Traceability foreign keys stay nullable.
- Add provenance in a later schema change: source permission version, source artifact/page reference where allowed, listing/promotion IDs, and attribution text. Store only references the permission allows.
- A saved snapshot is a historical record of what was shown. Later catalog changes do not change it. The UI labels the saved date and original validity; it must not imply that an old snapshot is today's price.
- If permission allows snapshots, keep them according to the agreement. If permission forbids them, do not include that retailer's data in a saved collection; warn the user or offer a non-snapshotted option only if the agreement allows it. Revocation or removal duties may require hiding snapshot fields or deleting affected items.
- Exports (PDF/PNG) render from the saved snapshot, with attribution, disclaimers, and validity labels. They never use screenshots of the live app and never fetch fresh retailer data.

### 3.10 Step 10 — Frontend delivery

- The browser talks only to Vercel API functions over HTTPS with the Better Auth session. It never sees database URLs, retailer credentials, object-storage credentials, Inngest keys, or OpenRouter keys.
- Weekly deals browsing reads the shared catalog through an API that returns only current accepted data for the user's allowed locations and the retailer's active permission version.
- Generation progress uses the request-status API. Polling with backoff is a sufficient provisional transport. Do not add a real-time dependency unless a later milestone justifies it.
- Saved collections and collection detail read user-owned snapshots through authenticated APIs. The current `localStorage` prototype is replaced later, not extended.
- The UI shows retailer, sale price, regular price only when reliable, conditions, validity, membership/coupon requirements, attribution, freshness, and partial warnings. Missing data stays visibly unknown. Stale or unavailable retailers are marked clearly.
- Image display follows the permission record. If image hotlinking or caching is not allowed, show no retailer image or show only an allowed placeholder. Never copy an image to a public CDN without rights.
- Existing frontend deal cards already understand unreliable regular prices and promotion conditions. Extend the API shape to carry structured permission-safe conditions and provenance; do not flatten them into misleading text.

---

## 4. Service boundaries

| Service | Owns | Calls / is called by | State rules |
| --- | --- | --- | --- |
| React + Vite client | Presentation, form state, local UI progress. | Calls only Vercel HTTP APIs. | No authoritative business state. Current local demo storage is temporary. |
| Vercel HTTP API | Authentication, authorization, request validation, ownership, request creation, reading catalog/snapshots, emitting Inngest events, serving Inngest endpoint. | Browser, Neon, Inngest. | Short-lived. Starts background work and returns. Does not fetch retailer pages synchronously. |
| Inngest | Durable orchestration, step retries, event fan-out/fan-in, concurrency keys, waiting, timeouts. | Invoked by API events; invokes worker steps through the signed serve endpoint. | Workflow state is operational only. Neon is the source of truth for runs, requests, and output. |
| Worker modules (Vercel runtime) | Permission gate, adapter execution, raw handling, extraction calls, validation, catalog writes, provenance. | Called by Inngest steps; reads Neon and approved external sources; optional object storage/OpenRouter. | Idempotent per step/run/page; bounded execution time; heartbeat during long work. |
| Neon PostgreSQL | Durable relational state: auth, rights, catalog, runs, provenance, requests, snapshots, lists. | Vercel runtime via pooled connection; migrations via direct connection. | Transactional source of truth. Append-only history and snapshot rules are enforced here. |
| Inngest Cloud | Event transport and workflow schedule engine. | Receives events from Vercel; calls signed Vercel endpoint. | Not a copy of catalog data. Event payloads carry IDs, not large page images or secrets. |
| Retailer source | Authoritative external content. | Called by the selected adapter only, via the approved method. | Read-only from our side unless an approved partner API defines otherwise. Never poll aggressively. |
| OpenRouter | Optional model gateway. | Called only by the vision extraction step after model and processor approval. | No paid fallback. Logs model, usage, and cost. Not called when deterministic extraction is enough. |
| Optional object storage | Private raw source/page artifacts. | Written by raw handler; read by extraction/review. | Only when permission allows. Private, encrypted, retention-limited, never public. |

**Boundary rule:** adapters and shared workers never accept a request directly from the browser. All work starts from an authenticated Vercel API request or an approved Inngest workflow event.

**Database access rule:** Adapters and extraction code do not write catalog tables directly. They return candidates and evidence to the shared ingestion/validation layer. That layer owns transactions, idempotency, and provenance. This keeps every retailer on the same safety checks.

---

## 5. Retailer adapter design

### 5.1 Adapter role

An adapter is a small module for **one retailer and one collection method**. It translates between that source and Grocery Bunny's common contracts. Core workflows never contain `if retailer === ...` logic.

Each adapter implements the same conceptual contract (provisional; exact JavaScript interfaces come in a later milestone):

| Contract member | Responsibility |
| --- | --- |
| `capabilities` | Supported method, content kinds, location requirement, fields the source can supply, known limitations, and rate-limit hints. |
| `discover(context)` | Find the current flyer/publication/feed for the approved store scope. Return canonical source references and publication dates. No fetches beyond an approved discovery endpoint. |
| `retrieve(context, reference)` | Fetch one snapshot within timeout/size limits. Return bytes or structured payload plus retrieval metadata. Do not parse into final catalog rows. |
| `describe(snapshot)` | Return page/asset manifest and content hints (text layer present, image count, item count for structured feeds). |
| `mapStructured(snapshot)` | For approved API/partner feeds, map source fields into the common candidate contract with source field paths as evidence. Optional for document sources. |
| `getRetryHints(error)` | Say whether an error is temporary, permanent, rate-limited, or access-blocked. Never return "retry" for a permission or bot-challenge error. |

Shared services provide: permission gate, HTTP safety wrapper, raw snapshot store, page rendering, common extraction schema, deterministic validation, normalization, matching, persistence, freshness, and metrics. The adapter does not calculate canonical matches, savings, final expiry status, or display eligibility.

### 5.2 Source selection and capability negotiation

- The source registry stores the allowed methods and their priority. A retailer can have more than one approved source over time, for example a partner API and a fallback permitted PDF. Only the approved priority is used.
- If the chosen method can provide structured fields, the deterministic path is preferred. If it provides only pages, the document path applies.
- If permission does not allow vision processing, an image-only source is not usable unless a deterministic text/layout path exists and is reliable.
- Location requirements are declared by the adapter. A source that needs a store cannot run without a configured, approved location scope.

### 5.3 Adding a retailer

Provisional checklist for later milestones:

1. Add or update the retailer reference row and supported scope.
2. Obtain and record written permission. Without it, register the source as blocked.
3. Add the source and permission records with the allowed scopes and retention.
4. Implement one adapter for the first allowed method. Add fixture-based contract tests and validation cases.
5. Map retailer categories to Grocery Bunny categories. Keep the retailer's raw category text.
6. Add the retailer to the supported catalogue list and frontend options only when a live, approved path exists.
7. Run a limited pilot on the approved source. Compare extracted items with the source pages. Keep it disabled if quality gates fail.

No shared workflow should need a change when a new retailer is added.

### 5.4 Adding a collection method

1. Define the method in the source registry: `official_api`, `partner_feed`, `permitted_pdf`, `permitted_web_image`.
2. Define its permission scope and what content kinds it returns.
3. Implement the adapter contract. If a new content kind is added, add a bounded parser or extraction adapter behind a capability flag.
4. Reuse the same raw handler, page manifest, candidate schema, validation, and storage path.
5. Ensure the method never becomes mandatory for another retailer. A retailer with only a PDF uses the document path; a retailer with only an API uses the structured path.
6. Update the test harness and documentation. Do not add a general-purpose crawler or browser automation tool.

### 5.5 Adapter isolation

- One Inngest branch and one collection run exist per retailer/source. A failure cannot cancel another branch.
- Each adapter has its own rate limit, timeout, and concurrency key. Concurrency is keyed by retailer/source, not just globally.
- A repeated access-control challenge or auth failure opens a source-level circuit breaker: block that source, stop retries, and alert the operator. Other sources continue.
- Old catalog data from the failed retailer is preserved but marked stale/unavailable. It is not deleted or replaced by empty data.
- Partial page failures mark the run `partial`. Accepted pages can still supply items if validation and rights allow, with explicit counts and warnings. Never let a partial run look like a complete coverage result.

---

## 6. Authorization and permission model

### 6.1 Default-deny model

**Provisional design, built on the approved rights-first principle.**

- No source is enabled by default. Absent a valid `approved` record, every retrieval, processing, storage, and display operation is denied.
- Two separate questions must both pass: "May this method run?" and "Does this written permission cover this use?"
- `robots.txt` and public availability are operational signals only. They are never stored as permission.
- The permission registry is server-side and changes only through a reviewed owner-approved process. No public API creates or edits permissions. No admin UI is included in the initial version.

**Permission dimensions:**

| Dimension | Examples of values | Pipeline effect |
| --- | --- | --- |
| Method | API, partner feed, PDF, web page/image | Selects an allowed adapter; blocks all others. |
| Location scope | Store IDs, banners, ZIPs; both Garden Fresh stores or one | Rejects runs, listings, offers, and snapshots outside scope. |
| Automated access | On-demand allowed/not allowed; schedule/rate limits | Controls whether a run may be triggered and how often. |
| Raw storage | Ephemeral only; max hours/days; archival allowed | Chooses raw storage mode and deletion rule. |
| Processing | Render, OCR, text extraction, third-party model gateway/provider class | Gates each pipeline stage. No permission means skip or stop. |
| Derived storage | Current catalog, price history, saved snapshots, retention window | Gates insert into catalog/history/snapshot tables. |
| Display and commercial reuse | Show to signed-in users, public display, compare across retailers, export | Gates API responses, comparison joins, and exports. |
| Images and text | Hotlink, cache, resize, reproduce conditions/disclaimers | Gates image URLs, media proxy, and verbatim text. |
| Attribution and lifecycle | Required notice, expiry, renewal, revocation, takedown | Stored with snapshot/display metadata; triggers removal workflow. |

The source cannot be enabled if its permission does not cover every stage the pipeline would use. For example, a source that allows display but forbids price history is not put through the append-only observation table.

### 6.2 How permission constrains each stage

| Stage | If permission is missing or limited |
| --- | --- |
| Discovery and retrieval | Do not call the source. Record `blocked_permission`. Do not use mirrors, caches, or third-party copies. |
| Raw handling | Use ephemeral processing only, or skip the source if even temporary storage/processing is not allowed. Delete on the allowed schedule. |
| Extraction | Use deterministic parsing only when AI processing is not allowed. Do not send content to OpenRouter. |
| Storage | Store only allowed fields and retention. If history or shared catalog storage is not allowed, do not collect it. |
| Generation and comparison | Include only sources whose permission covers shared cross-user display and comparison. Exclude the rest with a clear unavailable state. |
| Saved collections and exports | Save snapshots only when allowed. Otherwise omit or redact that retailer's data. Apply removal terms to existing snapshots. |
| Frontend and images | Show only allowed data/images and required attribution. Do not hotlink or cache images when forbidden. |

### 6.3 Current registry state at DC3.1

All production sources are blocked or excluded:

- **Mariano's** — pending Kroger partner or written consent. Prefer authorized API/partner feed. No dynamic weekly-ad scraping.
- **Garden Fresh Market** — pending direct written permission. Request covers PDF retrieval, temporary raw storage, rendering/OCR, third-party model processing, derived storage, commercial display, comparison, snapshots, and retention. A structured feed would be preferred if offered.
- **Jewel-Osco** — pending Albertsons written approval or partner feed. No interactive weekly-ad scraping.
- **Sam's Club** — excluded. A future written partner feed would need a new source record and new approval before any work.
- **Walmart and Target** — out of scope. Do not enable old research paths.

### 6.4 Revocation and change handling

- Each authorization has a version. Runs, artifacts, and derived records keep the version that covered them.
- On revocation or expiry, disable the source immediately. Stop new runs. Mark current catalog rows from that source as unavailable. Apply the agreed deletion, hiding, or return duty to raw artifacts, catalog rows, snapshots, and exports.
- Existing append-only triggers can make deletion/rewriting hard. Before production use, the owner must approve how revocations are handled with immutable history. Options include masking/anonymizing fields, hiding reads, or a separate controlled retention path. Do not promise deletion if the schema and backups cannot perform it.
- Permission records must be reviewed before the expiry date. Expired permission cannot silently continue.

---

## 7. Provenance model

Provenance is required from source permission to user display. Proposed chain (conceptual, not a migration):

`authorization version → retailer source → collection run → raw artifact hash/URL → page → extraction attempt → validated item candidate → retailer listing → price observation / promotion → generated request item → saved snapshot / export`

**Rules:**

- Every observation and promotion carries its collection run. Every run carries its source, method, permission version, and artifact hash.
- Every extracted candidate carries the artifact, page reference, parser/model version, raw output reference, and evidence text/coordinates when available.
- Every generated item carries the listing and promotion IDs used. Every saved snapshot copies display-critical text and provenance references so later catalog changes cannot alter what the user saw.
- `source_url` is not enough on its own. A URL can change. Store the artifact hash and observation time.
- Provenance shown to users is limited to what permission allows: retailer name, flyer date, source link, attribution, disclaimer, and last checked time. Internal file paths, model prompts, and raw payloads are never exposed to users.
- If raw storage is not allowed, keep the hash, URL, timestamps, and validation evidence reference in metadata. Do not keep a hidden copy elsewhere.

---

## 8. Failure handling and retry strategy

### 8.1 Error classes

| Class | Examples | Action | Retry? |
| --- | --- | --- | --- |
| `permission_blocked` | No approved rights record; method not in scope; location outside scope; revoked permission. | Do not call adapter. Mark run/source blocked. | Never. |
| `access_control` | CAPTCHA, `/are-you-human`, login wall, bot-challenge redirect. | Stop. Never bypass. Disable source pending review. Alert operator. | Never automatically. |
| `source_auth` | Expired API key or partner token; missing credential. | Fail run. Alert operator. Do not call other unapproved methods. | No, until credential fixed. |
| `rate_limited` | HTTP 429 with or without `Retry-After`. | Back off per source and retry within bounded attempts. | Yes, limited, honoring `Retry-After`. |
| `transient_network` | Timeout, DNS failure, HTTP 5xx. | Inngest step retry with exponential backoff and jitter. Heartbeat if run is long. | Yes, bounded (for example 3 attempts). |
| `invalid_source` | Corrupt PDF, wrong content type, oversized file, unexpected HTML, zero pages. | Quarantine artifact. Fail or mark run partial. Keep old catalog. | One fresh re-fetch at most, not repeated loops. |
| `extraction_error` | Model timeout, 429/503, malformed JSON after repair rules. | Retry on the same approved model with bounded attempts. Record each attempt. | Bounded. No silent model switch. |
| `validation_rejected` | Missing evidence, contradictory price, invented date, ambiguous unit. | Mark candidate rejected/unverified with reason. Do not retry blindly. | No automatic retry. Review if needed. |
| `db_conflict` | Unique constraint race or serialization conflict. | Re-read and use the existing active run/record. Retry transaction idempotently. | Yes, bounded. |
| `lease_lost` | Worker stops renewing; another worker reclaims after lease expiry. | Old worker stops writing. New worker resumes from idempotent steps. | Reclaim only after lease expiry. |

### 8.2 Retry and recovery rules

- Use Inngest durable steps with deterministic step IDs per run, page, and stage. A retried step must not duplicate listings, observations, promotions, or snapshot rows.
- Keep max attempts small and explicit per stage. Send exhausted failures to a failed state with diagnostics; do not retry forever.
- Honor `Retry-After` and per-source concurrency/rate limits. Do not let several users cause a traffic spike on one small retailer.
- A source-level circuit breaker opens after repeated access-control or auth failures. Close it only after an operator fixes the cause and records the review.
- The existing lease helpers prevent two active workers from claiming the same retailer run. Active unexpired leases cannot be reclaimed.
- Run status is one of the existing statuses plus a source-eligibility state at the start. If no authorization exists, do not create a fetch run at all; the request-retailer row records `unavailable` with reason `permission_required`.
- User-facing messages are short and safe, for example "Garden Fresh data is not currently available." Keep URLs, stack traces, model output, and secrets out of responses.
- Logs use request/run IDs and error codes. Redact cookies, tokens, database URLs, raw flyer text, and personal data.

---

## 9. Shared reuse, deduplication, and failure isolation

### 9.1 Reuse across users

- Shared catalog data is stored once per retailer/location/source, not per user.
- Any user's generation request reads the same fresh catalog rows. Two users asking for the same retailer at the same time share one run.
- User preferences, request rows, generated items, and saved collections remain private and are the only per-user copies.
- A successful run updates shared listings, observations, and promotions. It does not know which users requested it except for optional audit attribution (`requested_by_user_id`).

### 9.2 Duplicate prevention layers

| Layer | Guard |
| --- | --- |
| API request creation | Validate input; per-user idempotency key for repeated clicks/retries. |
| Shared run selection | Look up fresh catalog or active run first; reuse it. |
| Database run constraint | Partial unique index allows one `queued` or `running` run per retailer. |
| Inngest event/step | Deterministic event ID from run ID; concurrency key by retailer/source; idempotent step IDs. |
| Run claim | Transactional conditional update from `queued` to `running` with lease. Expired lease reclaim only. |
| Catalog writes | Unique `(retailer_id, source_key)`, `(retailer_id, external_id)` where present, `(collection_run_id, listing_id)` for prices, `(collection_run_id, listing_id, fingerprint)` for promotions. |
| Saved collection | Unique `request_id`; one save result per request; repeated save returns existing result. |
| Adapter side | Conditional requests and per-source rate limit; never fetch the same page twice in one run. |

### 9.3 Isolation

- **Retailer isolation:** one Inngest branch, one run, one permission check, one circuit breaker per retailer/source.
- **Data isolation:** no cross-retailer foreign keys except canonical product matching. A bad listing in one retailer cannot block another retailer's rows.
- **User isolation:** a failed retailer marks only its request-retailer row. The final collection can be `partial` and still show successful retailers.
- **Transaction isolation:** write one page or one coherent batch per transaction. Commit accepted rows with the run counts. Never wrap the whole multi-retailer workflow in one transaction.
- **Deployment isolation:** an adapter can be disabled in the registry without removing code. A permission revocation can hide one source without touching others.
- **External service isolation:** an OpenRouter outage affects only vision-based pages. Deterministic feeds and already stored fresh catalog data still work. A model failure never becomes a paid fallback or a silent alternative model.

---

## 10. Security and cost considerations

### 10.1 Security

- **Secrets:** keep `DATABASE_URL`, `DATABASE_URL_DIRECT`, Better Auth secret, Inngest keys, retailer credentials, object-storage keys, and `OPENROUTER_API_KEY` only in server-side Vercel/Inngest environment settings. Never expose them as `VITE_*`. Rotate and scope keys per environment.
- **Database roles:** use the pooled runtime connection with a restricted application role. Keep migration ownership on the direct connection. Do not let runtime roles truncate or bypass history guard triggers. Role grants are a deployment step, not migration code.
- **Inngest entry:** verify Inngest signatures on the serve endpoint. Do not trust unsigned workflow calls. Event payloads carry IDs, not secrets or full flyer data.
- **Input safety:** validate all preference input, query parameters, IDs, and idempotency keys. Derive `user_id` only from the verified session. Check ownership on every collection, item, list, and export request.
- **SSRF and file safety:** adapters call only allowlisted endpoints. Never fetch a URL supplied by a user. Reject private-network URLs, unexpected redirects, huge files, archive bombs, encrypted PDFs, and excessive page counts.
- **Untrusted content:** HTML, PDFs, metadata, and flyer text can contain hostile instructions. Treat them as data. Prompts use fixed instructions and schema; extracted text cannot change tool permissions or system behavior.
- **Images:** use a controlled fetch/caching path only when permission allows. Do not expose private object-storage URLs. Validate content type and limits.
- **Logging and privacy:** redact secrets, raw flyer content, model prompts, and personal data. Store only bounded error detail. Do not send private user data to models; pages are public promotional content within the source permission.
- **Abuse limits:** rate-limit generation and save endpoints per user. Add a per-source request budget and per-run page/call cap. Prevent one account from forcing expensive repeated collections.
- **Saved data:** enforce session ownership. Snapshots contain only fields approved for display and retention. Exports are generated on demand and not retained on the server.

### 10.2 Cost controls

- **Prefer no AI when structured data exists.** Official APIs and partner feeds use deterministic mapping. Vision extraction is only for permitted document/image sources where rules are not enough.
- **Free-only AI route:** use fixed `:free` model IDs, check the public price list before a run, set `provider.allow_fallbacks = false`, verify the response model, and stop on numeric cost above `$0` or on failed zero-cost verification. No paid fallback without explicit written owner approval. The DC2 synthetic run's independent generation lookup returned HTTP 404, so cost was single-source; continue reconciliation through the OpenRouter activity page and fail closed on unexpected cost.
- **Bound work per run:** cap pages, items, attempts, tokens, and wall-clock time. Use one page per model call unless the model's approved schema explicitly supports a batch.
- **Reuse shared catalog:** collection cost scales with retailer sources and flyer cycles, not with the number of users. One shared run serves many generation requests.
- **Source quotas:** store per-source rate limits and daily budgets. Back off before hitting retailer limits. A user request never fans out to multiple unapproved methods for the same source.
- **Operational budgets:** Inngest step runs, Vercel invocations, Neon storage, and optional raw-object retention need limits and alerts. Expired runs, stale leases, and raw artifacts need cleanup.
- **Current cost evidence:** only the DC2 synthetic test exists. Reported cost was `$0` for two models. No production cost claim is established for real flyers, extended retries, or multiple pages.

---

## 11. Major architectural decisions and rationale

| ID | Decision | Status | Rationale |
| --- | --- | --- | --- |
| A1 | Use React + Vite, Vercel, Node.js ESM, Neon PostgreSQL, Drizzle, Better Auth, and Inngest. | **Approved** | Existing project stack. No concrete reason found to change it. |
| A2 | Keep shared retailer catalog separate from user generation requests and saved snapshots. | **Approved** | Existing database and product requirements. Serves many users from one collection. |
| A3 | Do not collect any source without written authorization. Public access and robots files are not permission. | **Approved** | Owner direction and DC2.1 findings. |
| A4 | Keep Sam's Club excluded; Mariano's, Garden Fresh, and Jewel-Osco are blocked pending permission; Walmart and Target are out of scope. | **Approved** | Current owner scope and DC2.1 audit. |
| A5 | No scraping or access-control bypass; no production collection before approval; no paid AI fallback without explicit approval. | **Approved** | Project and milestone constraints. |
| A6 | Use on-demand collection from user generation and stale catalog checks. Do not add scheduled scraping. | **Approved** | `AGENTS.md` and existing run trigger. |
| A7 | Preserve observation history and snapshot displayed values for saved collections. | **Approved** | Existing schema and data principles. |
| A8 | Treat Particle-1 and Gemma 4 26B as provisional only; do not assume any production vision model. | **Approved** | DC2 synthetic-only evidence; DC2.1 real flyer testing blocked. |
| P1 | Put a default-deny permission registry in front of every stage, with scoped flags for retrieval, processing, retention, display, snapshots, and images. | **Provisional** | Makes rights first-class and prevents adapter logic from hiding permission gaps. |
| P2 | Use a common adapter contract and shared ingestion layer; adapters never write catalog tables directly. | **Provisional** | Keeps retailers independent and forces identical validation, provenance, and idempotency. |
| P3 | Give each retailer/method an isolated Inngest branch, run, rate limit, and circuit breaker. | **Provisional** | Prevents one failure or blocked source from affecting other retailers or users. |
| P4 | Reuse one active shared run per retailer; use the existing partial unique index, lease helpers, Inngest keys, and idempotent DB constraints. | **Provisional** | Avoids duplicate collection without a new locking service. |
| P5 | Store raw bytes ephemerally by default; use restricted object storage only when permission allows it. | **Provisional** | Reduces retention risk and avoids adding an object-storage provider before a need and approval exist. |
| P6 | Put AI only in the page-to-candidate step; deterministic rules own validation, prices, dates, evidence checks, identity, and matching. | **Provisional** | Model output is not reliable enough to control money, access, or catalog truth. |
| P7 | Require per-field evidence and use `accepted`, `unverified`, and `rejected` outcomes; withhold unverified items. | **Provisional** | Prevents plausible but unsupported prices and conditions from reaching users. |
| P8 | Use read-time validity, permission, freshness, and run checks; stale or revoked data never appears as verified current savings. | **Provisional** | Avoids relying on a background status update and prevents silent stale data. |
| P9 | Require location scope for every listing, observation, promotion, and snapshot. | **Provisional** | All three candidate retailers have store-level or store-restricted offers. Store design is unresolved. |
| P10 | Keep existing append-only history by default; do not enable a source whose permission forbids the required storage/retention. | **Provisional** | The current database cannot delete or rewrite history freely. Rights must fit the storage model. |
| P11 | Use request-status polling for generation progress; do not add real-time transport yet. | **Provisional** | Fits the current stack without a new dependency. Revisit only if measured UX needs it. |
| P12 | Keep human review outside an admin UI for now, using a controlled operator path once approved. | **Provisional** | Admin UI is a deferred feature. Unverified items can be withheld until review exists. |
| P13 | Do not prewarm or clean up on a schedule until approved; expiry is computed at read time. | **Provisional** | Preserves the no-scheduled-collection rule. A cleanup job can be added later for storage and leases. |
| P14 | Treat revocation deletion and append-only history as an explicit design problem to resolve before production. | **Provisional** | Current history guards may conflict with takedown duties. Do not promise a deletion path that does not exist. |

**Settled choices that DC3 did not re-open:** frontend framework, host, backend language/runtime, database, ORM, auth, job system, shared catalog vs user snapshot split, on-demand initiation, and retailer scope. No concrete reason to change them appeared during this review.

---

## 12. Open questions and unresolved assumptions

### 12.1 Permission and legal

1. Which candidate grants written permission first? Garden Fresh is the best first request, but no grant exists.
2. What exact uses will Mariano's/Kroger and Jewel-Osco/Albertsons permit? API/feed access, shared catalog, history, comparison, snapshots, images, and third-party model processing all need written answers.
3. Does any agreement allow sending flyer pages to OpenRouter free routes, given their training/retention terms? If not, can deterministic text extraction suffice or will a different approved processor be needed?
4. What are the takedown, retention, and deletion duties on revocation? How will they work with append-only history and backups?
5. **Sam's Club scope (resolved in DC3.8 D1):** Sam's Club is excluded from V1, even if a licensed partner feed later exists. Re-entry needs a new owner decision.

### 12.2 Product and data decisions

6. **Location model (resolved in DC3.8 D2):** V1 requires one explicitly user-selected location per selected retailer. There is no default fallback. The approved store list for each retailer still depends on retailer authorization. The existing database has no location model yet.
7. **Retailer cleanup (resolved in DC3.8 D1):** V1 scope is Mariano's, Garden Fresh Market, and Jewel-Osco. A later cleanup adds Jewel-Osco, deactivates Walmart and Target while keeping referenced history rows, and removes them from selectable options. Sam's Club is excluded.
8. What happens to a generation request when a retailer's data is stale but still inside its printed validity window? This design recommends excluding stale data from verified savings and showing a warning; confirm the UX.
9. Which regular-price and savings display rules apply when a source gives only a sale price, a membership price, or a multi-buy price? The current frontend can mark a regular price unreliable; backend rules must preserve that state.
10. What quality threshold is required to publish? For example, reject a flyer page below a reviewed item-completeness or field-evidence rate. No threshold is set yet.
11. Who reviews `unverified` items, and what controlled tool will they use before an admin UI exists?

### 12.3 Technical decisions

12. **Raw artifact storage:** ephemeral-only or approved object storage? If storage is needed, which provider and retention limit? This is not part of the approved stack yet.
13. **PDF rendering runtime:** where will PDF pages be rendered inside Vercel/Node limits, and is Poppler packaging acceptable? No new dependency is approved yet.
14. **Generation progress transport:** polling is the provisional choice. Confirm the expected collection duration and function/step timeouts.
15. **Permissions-aware schema:** exact tables/columns for permissions, locations, artifacts, and extraction attempts need a reviewed schema proposal and migration plan. No DB change is approved here.
16. **Per-source storage modes:** if a future permission forbids history or snapshots, how will the pipeline store only allowed data without weakening history guards for approved sources?
17. **Image delivery:** whether allowed images are hotlinked, cached, resized, or omitted must be handled per source. No public image cache exists yet.

### 12.4 Assumptions in this document

- Prices are in USD and stores are in the US, starting with Illinois; the database default timezone is `America/Chicago`.
- Retailer data is needed per store/location, not as a single national catalog.
- Source content is public promotional material within the permission scope, not private user data.
- Inngest runs on its cloud service and calls Vercel functions; no self-hosted job system is planned.
- No scheduled collection, admin dashboard, or new dependency is approved by this milestone.
- The existing database foundation stays in place; DC3 adds concepts only after owner review.

---

## 13. Dependencies on future milestones

| Milestone or dependency | Needed before | What it must deliver |
| --- | --- | --- |
| Written permission and partner agreements | Any production source enablement | Signed scope record covering collection, processing, retention, display, comparison, snapshots, and revocation. |
| DC2.1 real flyer evaluation | Production vision model choice | Permitted real flyers, raw outputs, scores on all categories, and failure patterns. Current status is blocked. |
| Rights and location schema review | Adapter implementation with real data | Reviewed proposal and Drizzle migration plan for permission records, locations, source registry, artifacts, and provenance. No production migration without approval. |
| Backend API and auth integration | Replacing demo generation and localStorage | Vercel Node functions for generation requests, catalog reads, saved collections, and Inngest serve endpoint. |
| Inngest workflows | Any live collection or generation | Collection workflow, generation fan-out, waits, retries, concurrency keys, and source circuit breaker. |
| Adapter contract and first adapter | First approved source | Shared adapter interface, contract tests, fixture tests, and a disabled-by-default adapter selected by the registry. |
| Extraction and validation service | Processing any approved flyer/page | Common candidate schema, evidence checks, deterministic validation tests, and model adapter behind approval flags. |
| Raw artifact storage decision | Storing raw pages or PDFs | Provider choice or explicit ephemeral-only rule, retention limits, deletion path, and access controls. |
| Location selection / fixed-store decision | Any user-visible price | Store/location scope in seed, API, generation, and UI. |
| Retailer/category reconciliation | Showing the new supported scope | Align database seed, frontend options, and category mapping. |
| Operator review and monitoring | Publishing low-confidence or failed collections | Runbook for source blocks, retries, cost checks, unverified items, and revocation removal. |
| Server-side saved collections | Removing the localStorage prototype | Authenticated save/list/rename/delete/export APIs backed by snapshot tables. |

No application implementation, database schema change, migration, or data collection is part of DC3.1. The next step is owner review of this architecture and the open decisions, especially location scope and permission scope, before a schema or adapter milestone starts.

---

## 14. Files reviewed

- `AGENTS.md`
- `docs/database-architecture-review.md`
- `docs/database-foundation.md`
- `docs/research/dc1-retailer-data-source-readiness.md`
- `docs/research/dc2-free-vision-model-feasibility.md`
- `docs/research/dc2.1-source-audit.md`
- `docs/research/dc2.1-real-flyer-evaluation.md`
- `docs/research/retailer-comparison.md`
- `docs/research/retailer-marianos.md`
- `docs/research/retailer-garden-fresh.md`
- Jewel-Osco research is covered in DC1 and DC2.1; there is no standalone `retailer-jewel-osco.md` file.
- `docs/research/retailer-walmart.md` and `docs/research/retailer-target.md` (out of scope; reviewed as history)
- `docs/research/dc2.1-retrieval-harness/` and `docs/research/dc2.1-extraction-eval/`
- `package.json`, `vite.config.js`, `drizzle.config.js`, `.env.example`
- `src/App.jsx`, `src/preferences/preferencesData.js`
- `src/deals/dealGenerationService.js`, `src/collections/collectionSnapshot.js`, `src/collections/savedCollectionsService.js`
- `src/db/schema/reference.js`, `src/db/schema/catalog.js`, `src/db/schema/collections.js`, `src/db/schema/generation.js`, `src/db/schema/index.js`
- `src/db/client.js`, `src/db/collection-runs.js`
