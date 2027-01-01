# DC3.4 — Retailer Collection and Extraction Architecture

**Status:** Design proposal for owner review. No adapter, scraper, API route, Inngest workflow, model call, database change, migration, dependency, deployment, commit, or push was made.

**Date:** 2027-01-01

**Scope:** Technical collection and extraction subsystem for authorized retailer sources. Initial candidates: Mariano's, Garden Fresh Market, and Jewel-Osco. Sam's Club is excluded. Walmart and Target are out of scope. No source has production permission.

**Labels:**

- **Approved requirement** — set by `AGENTS.md`, DC3.1–DC3.3, or explicit owner scope.
- **Proposed choice** — recommended technical design for owner review.
- **Open decision** — needs approval, a spike, or a permission answer before implementation.

---

## 1. Basis and current constraints

### 1.1 Documents and repository inputs

- `AGENTS.md` — Node.js ES modules, Vercel, Neon PostgreSQL, Drizzle, Better Auth, Inngest, React + Vite.
- DC3.1 — rights-first pipeline, adapter boundaries, provenance, error classes, cost safeguards.
- DC3.2 — `source_artifacts`, `source_pages`, `extraction_attempts`, `extraction_candidates`, runs, candidate/offer fields.
- DC3.3 — default-deny permission gate, scoped actions, operator-only permission changes, current-permission checks.
- Existing DC2.1 research harness — test-only retrieval and extraction scripts; useful as reference, not production code.

### 1.2 Current state

- No source is approved. No live retrieval or model call may run against a retailer.
- No adapter exists in the application.
- No Inngest workflow, API route, or production model gateway code exists.
- The only model evidence is one synthetic flyer test. `particle-ai/particle-1:free` and `google/gemma-4-26b-a4b-it:free` are provisional and passed 6/6 on that synthetic flyer only. Real flyer evaluation is blocked.
- No OCR, PDF rendering, image decoding, object storage, or model SDK dependency is installed.
- Garden Fresh's inspected current PDF has a text layer and images, but it is not approved for processing.

### 1.3 Core boundary

**Adapters retrieve and describe source content. Shared services authorize, validate, persist, and publish.**

- An adapter must not decide whether collection is authorized.
- An adapter must not write final catalog tables.
- An extraction method, including AI, must produce candidates, not published promotions.
- Deterministic validation and the permission gate sit between collection and the shared catalog.

---

## 2. Retailer adapter contract

### 2.1 Contract shape (proposed)

Every adapter is a Node.js ES module selected by a stable `adapter_key` and a version string. It has no database client and no raw network client. Shared services pass a permission-bound HTTP helper and shared inspection helpers.

```text
AdapterDefinition
  key, version, retailerSlug, sourceTypes[], capabilities
  validateConfig(config) -> { ok, errors }
  discover(context) -> SourceReference[]
  retrieve(context, reference) -> RetrievalBundle
  describe(context, artifact) -> DocumentDescription
  mapStructured(context, artifact, pageRef?) -> RawRecord[]
  classifyError(error, context) -> RetryHint
  getLocationContext(context) -> LocationContext
```

The exact JavaScript signatures are a later implementation detail. The following data shapes describe the required boundaries.

| Member | Input | Output | Notes |
| --- | --- | --- | --- |
| `capabilities` | None. | Static descriptor: supported source types, structured vs document support, expected content kinds, location mode, field coverage hints, pagination hints, version. | No secrets. Shared service uses it to choose a compatible adapter and extraction path. |
| `validateConfig(config)` | Source config from `retailer_sources.config` plus capability schema. | `{ok, errors}` with field paths. | Non-secret settings only. Secret references stay in `credential_ref`. |
| `discover(context)` | Source, approved locations, source config, `http` helper, current time. | `SourceReference[]`: `{referenceId, locationIds, url, expectedKind, publicationLabel?, validFromHint?, validUntilHint?, locationHints?}`. | May read an approved landing page/API listing via `http`. Every URL must remain on its allowlist. It cannot add locations. |
| `retrieve(context, reference)` | One source reference, approved locations, config, `http` helper. | `RetrievalBundle`: fetched response handles/metadata, source-level notes, pagination/continuation info, declared publication dates. | Fetches only the reference and approved related assets. Shared services hash bytes and create the artifact. No database writes. |
| `describe(context, artifact)` | Shared artifact bytes/handle and source metadata. | `DocumentDescription`: content kind, page entries `{pageNumber, kind, widthHint?, heightHint?, locationIds, textLayerExpected?}`, validity hints, missing/unsupported notes. | Adapter hints are normalized and validated by shared page processing. Adapter cannot declare a page valid when shared inspection rejects it. |
| `mapStructured(context, artifact, pageRef?)` | Structured payload (JSON) or a logical record page. | `RawRecord[]`: one record per source item with `recordIndex`, mapped fields, `evidence` field paths/values, `uncertainty` hints. | Used only for API/feed sources. Shared validation normalizes types, money, dates, conditions, identity, and storage. |
| `classifyError(error, context)` | Shared HTTP error or adapter error. | `RetryHint`: `{class, retryable, honorRetryAfter?, sourceCode?, safeMessage?}`. | Shared policy makes the final retry decision. Adapter never retries on its own. |
| `getLocationContext(context)` | Approved locations + source config. | `{mode, requestParams, locationRefs}`. `mode` is `requires_location`, `flyer_covers_locations`, or `unsupported`. | No locationless/national mode. Shared validates every returned location against authorization. |

### 2.2 Shared responsibilities vs adapter responsibilities

| Responsibility | Adapter | Shared service |
| --- | --- | --- |
| Permission check | Must not decide. May receive only approved context. | Checks current authorization, source enablement, action flag, location, processor, and model before each step. |
| HTTP policy | Calls only the injected `http` helper with request descriptors. | Enforces allowlisted hosts, redirects, SSRF blocks, timeouts, size limits, rate limits, TLS, and user agent. |
| Credentials | Receives a short-lived credential handle or lets the helper apply `credential_ref`. Never logs or returns secrets. | Loads secrets from server-side secret storage; injects auth for the approved source; redacts logs. |
| Discovery | Source-specific references, pagination, location mapping. | Validates references against source type, approved hosts, allowed asset patterns, location scope, and limits. |
| Retrieval | Builds requests and handles source pagination/continuation within bounded calls. | Performs fetch, captures response metadata, hashes bytes, enforces snapshot rules, creates `source_artifacts`. |
| Content-type detection | Declares expected content kinds and source hints. | Sniffs magic bytes, validates MIME/encoding, rejects mismatch/oversize/malformed content. Adapter cannot override a rejection. |
| Page/document description | Supplies source structure hints and source-specific page indexing. | Performs PDF page count/rendering/text-layer inspection; creates `source_pages`; enforces page/image limits. |
| Structured mapping | Maps source fields to common raw candidate shape with field-path evidence. | Applies strict candidate schema, normalization, money/date/condition/identity checks, dedupe, matching, and persistence. |
| Retry classification | Reports source-specific error meaning and retry hint. | Chooses retry/backoff, opens circuit breaker, writes attempt/run errors, and stops on access-control failures. |
| Location handling | Maps `retailer_locations.external_location_id` to source request parameters and attaches location IDs to references. | Enforces location authorization and run scope; one candidate per location; blocks external IDs not in the approved location set. |
| Catalog writes | None. | All writes to listings, observations, promotions, candidates, runs, and artifacts. |
| Model calls | None. Adapters do not call OpenRouter or any model. | Shared extraction gateway handles model authorization, verification, cost, retries, and attempt records. |
| Logging | Safe event notes with no secrets/raw content. | Structured logs, counts, error codes, audit-safe identifiers, sensitive-field redaction. |

### 2.3 Typed adapter errors

Adapters throw or return one typed error object with a stable `code`, a short safe message, and optional `sourceStatus`, `retryAfterSeconds`, and `fieldPath`. Do not return raw response bodies, stack traces containing secrets, cookies, or credentials to shared error summaries.

Recommended adapter error codes are a subset of the shared taxonomy in section 8: `invalid_config`, `invalid_reference`, `content_mismatch`, `unsupported_structure`, `access_control_page`, `source_auth`, `rate_limited`, `not_found`, `pagination_limit`, `schema_invalid`, or `permanent_source_error`. Shared services map them to final run/attempt outcomes.

### 2.4 Contract test requirement

Every adapter needs contract tests using local synthetic or owner-owned fixtures. No test may call a live retailer without written permission. Tests must cover discovery references, allowlisted URLs, location mapping, limit enforcement, structured mapping, error classification, and refusal behavior. A disabled adapter must never be selected for a live run.

---

## 3. Retrieval subsystem

### 3.1 Authorized methods

| Source type | Allowed mechanism | Not allowed by this method |
| --- | --- | --- |
| `official_api` | Official documented API with approved credentials/endpoint. | Hidden mobile endpoints, consumer keys used outside terms, scraping product HTML, browser automation. |
| `partner_feed` | Authorized feed (JSON/CSV/XML/API) and its documented pagination. | Redistributing feed outside scope, guessing undocumented endpoints, using third-party copies. |
| `permitted_pdf` | Direct PDF from approved URL, or approved landing page linking the PDF. | Mirror/cache sites, login-gated PDFs, bypassing PDF path blocks. |
| `permitted_webpage` | Approved static webpage/HTML content or linked permitted images. | Bypassing JavaScript shells with browser automation, CAPTCHA, login, anti-bot obstacles. |
| `permitted_image` | Approved individual image URLs or page image sets. | Unapproved image scraping, hotlinking when image rights are absent, social/CDN discovery. |

**Webpage-rendered flyers:** the approved stack has no headless browser. Static HTML discovery and linked images/PDFs can be supported. If a permitted source requires a JavaScript-rendered viewer, that is an **open decision** and needs a separately approved mechanism, permission, and dependency. It is not a reason to scrape or bypass the viewer.

### 3.2 Retrieval flow

```mermaid
flowchart LR
  A["Current permission check\n(source, action, locations)"] --> B["Select enabled source + matching adapter"]
  B --> C["discover() via permission-bound HTTP"]
  C --> D["Validate references\nallowlist, method, limits, locations"]
  D --> E["retrieve() one snapshot\nshared HTTP wrapper"]
  E --> F{"Access control or\nauth response?"}
  F -- Yes --> G["Stop. No retry.\nBlock source, alert operator"]
  F -- No --> H["Sniff + validate content\nhash bytes, cap size/pages"]
  H --> I["Create source_artifact\n(ephemeral storage by default)"]
  I --> J["Create source_pages manifest\nfor documents/images"]
  J --> K["Extraction attempts\nstructured / text / vision"]
  K --> L["extraction_candidates\nvalidation_status = pending"]
  L --> M["Shared deterministic validation\nand catalog persistence"]
```

### 3.3 Default limits and timeouts (proposed, configurable within hard caps)

Every adapter may request lower limits in config. The shared HTTP helper enforces the lower of adapter limit and hard cap. Store limits in code/config, not in free-text permission notes.

| Limit | API / partner feed | PDF | Webpage | Image |
| --- | --- | --- | --- | --- |
| Connect/TLS timeout | 5 s | 5 s | 5 s | 5 s |
| Total request timeout | 20 s | 60 s | 20 s | 20 s |
| Maximum response bytes | 10 MB | 25 MB | 3 MB HTML | 10 MB per image |
| Maximum pages/records | 20 pages × 100 records per page (cap 2,000) | 50 pages | 20 linked images | 20 images per source reference |
| Max redirects | 3 | 3 | 3 | 3 |
| Max extraction/model attempts per page | Not model-based | 2 transient retries (same approved model) | 2 transient retries | 2 transient retries |
| Image max dimensions | — | Rendered page max 30 MP; no upscaling | Linked image max 30 MP | 30 MP |
| Header/body read limits | Enforced streaming byte cap | Enforced streaming byte cap | Enforced streaming byte cap | Enforced streaming byte cap |

**Hard caps:** always enforce a total wall-clock limit below the Vercel function and Inngest step timeouts. A single run cannot exceed the per-retailer collection lock (one active run per retailer; one source per run, DC3.8 D5) and the per-run page/record budget. No adapter can raise these caps from source config. Values need a spike with real permitted files before production.

### 3.4 Redirect handling

- Allow only `https` in production; reject downgrade to `http`. Local tests may use `http` on `127.0.0.1`.
- Allow at most 3 redirects. Record the full chain in artifact metadata, not raw headers.
- Every hop must resolve to an explicitly allowed host for that source config. A redirect to a CDN is allowed only if the CDN host is listed in `config.allowed_hosts` (for example an approved Squarespace storage host).
- Reject redirects to private, loopback, link-local, multicast, or cloud-metadata IPs, URLs with embedded credentials, non-HTTP schemes, or unexpected ports. Resolve and re-check DNS/IP rules on each hop to reduce SSRF risk.
- Detect login, consent, CAPTCHA, or bot-challenge redirects (for example `/login`, `/signin`, `/are-you-human`) and return `access_control` immediately. Do not follow or try to solve them.
- Do not automatically follow redirects to a different retailer/banner or an unapproved source. No alternate domain guessing.
- If a source URL redirects to an approved asset store, the final URL and requested URL are both stored in artifact metadata.

### 3.5 Content-type detection and validation

- Never trust the `Content-Type` header alone. Sniff magic bytes:
  - JSON: valid UTF-8 object/array; declared `application/json` or approved partner format; reject HTML/error pages.
  - PDF: starts with `%PDF-`; parse page tree with a bounded parser; reject encrypted, malformed, or page-bomb files.
  - HTML: starts with HTML/doctype after a small whitespace/BOM allowance; only allowed for discovery/permitted webpage references, never stored as a product payload.
  - Images: PNG (`89 50 4E 47`), JPEG (`FF D8 FF`), WebP (`RIFF...WEBP`), or other explicitly approved type; reject SVG/HTML/executables/archives.
- Check declared content type against sniffed type and expected source kind. Reject mismatches as `content_mismatch`.
- Enforce character encoding limits, JSON depth/item limits, no HTML served as JSON, no PDF served as HTML, no zip/decompression bomb.
- For API/feed JSON, do not store raw body in the database. Compute SHA-256 over the raw bytes and create a structured extraction attempt/candidates with field-path evidence; summary metadata only in artifact metadata.
- For documents/images, shared processing validates dimensions/page count and writes a manifest. Reject excessive page counts or huge image files before decode where possible.

### 3.6 Rate limiting and politeness

- One active collection run per source is already enforced by the database partial unique index and Inngest concurrency key.
- Per-source token bucket: use `source_authorization`/source limits when present; default conservative limits in config (for example at most 1 request per 2 seconds to a human-facing retailer endpoint, with lower request caps than a partner API). Honor `Retry-After` and any supplier quota.
- Per-user rate limit prevents a single account from forcing repeated collection cycles. User requests share the same active run and fresh catalog.
- No parallel page downloads from the same source by default; sequential fetching with delay is safer. Structured feeds may use bounded pagination with a small sequential delay.
- 429 is a temporary rate limit: back off and retry within the attempt cap. Repeated 429s open only that source's circuit breaker. Do not spin or change hosts.
- Record per-source request budget, last attempt/success, and cooldown. A circuit breaker is operational; it never grants permission or bypasses a gate.

### 3.7 Snapshot consistency

- A run uses one fetched snapshot per artifact. Fetch once; do not re-fetch pages midway or merge pages from two different flyer versions.
- Record `retrieved_at`, requested URL, final URL, HTTP status, content type, byte size, SHA-256, and publication/validity hints. If the source changes during processing, finish the run from the fetched bytes and treat a later fetch as a new artifact/run.
- For structured feeds with pagination, use a stable cursor/`ETag`/publication ID if the source provides it. Bound pages/records. If records shift between pages and no stable snapshot exists, record a snapshot warning and mark the run partial; do not silently combine unrelated versions.
- Conditional requests (`ETag`, `If-None-Match`, `Last-Modified`) may reduce transfer for discovery. A `304` can only skip a body when the previously stored artifact belongs to the same source, current authorization, and known snapshot; otherwise fetch a full body. Do not use conditional caching as permission to reuse data after revocation.
- If a page extraction fails, other pages may still be accepted under a `partial` run. The run records counts and diagnostics. Do not overwrite previously valid catalog data with an empty/partial result.

### 3.8 Hashing and deduplication

- Hash raw bytes with SHA-256. The artifact unique key is `(collection_run_id, sha256)`.
- Store `content_sha256`, byte size, content type, page manifest hashes, and parser/model/prompt/schema versions on extraction records.
- Within a run, the same hash is not processed twice; the worker reuses the existing artifact/attempt where legal.
- Retries reuse the same run, artifact, `extraction_key`, and candidate keys. A new attempt increments `attempt_number` and gets a new deterministic key; it never overwrites an earlier attempt.
- Cross-run content reuse is **not automatic in V1**. If the same hash appears later, a new run still records its own artifact metadata. Reusing prior extracted candidates is a future optimization only if permission and retention still allow it and provenance remains explicit.
- Do not deduplicate by URL alone. URLs can serve different content. Do not deduplicate by title alone; different offers/locations can share a title.

### 3.9 Location-specific discovery

- Every discovery call receives only the source's approved, active locations from `source_authorization_locations` joined to `retailer_locations`.
- Adapter maps `location.external_location_id` to the source's location parameter. If a store ID is missing, it fails as `location_unmapped`; it does not guess.
- A source reference carries `locationIds` it applies to. Shared service verifies the set is non-empty and is a subset of the run's approved locations.
- Per-store weekly ads/pages produce separate references per store. A shared flyer produces one reference with all covered locations, and validation creates one candidate per location (unless the item is explicitly store-only).
- API requests that require a location cannot run without one. A "national/online" price is not a local store price unless the permission covers that location mode; no locationless listing is allowed.
- Cache keys for extraction/candidate dedupe include location, page/record index, and identity content. Do not let a store-specific price from one location leak into another.

### 3.10 Access-control failure handling

If retrieval encounters any of the following, stop immediately with `access_control`:

- HTTP redirect to a login, consent, CAPTCHA, or human-check page (for example `/are-you-human`).
- CAPTCHA/challenge HTML markers or cloud bot-challenge pages.
- Repeated HTTP 403 after valid credentials/headers, or explicit access denied by a bot rule.
- A response that requires a user session, cookie, or interaction that the approved source method does not provide.

Actions:

1. Do not retry, solve, or switch methods/domains.
2. Do not use cookies from a user's browser or a member account unless the source contract explicitly authorizes a service credential.
3. Persist a failed run/error code; disable or circuit-break the source for operators; alert the owner.
4. Keep old catalog data intact, but mark it stale/unavailable under normal freshness rules. Do not delete valid historical data because a new fetch failed.
5. Operator must review the source and update authorization/credentials through the DC3.3 operator workflow before another attempt.

401/403 with an approved API credential is `source_auth` if the credential expired or was rejected; a bot challenge or login redirect is `access_control`. Both are non-retryable automatically.

---

---

## 4. Artifact and page processing

### 4.1 Processing flow

1. **Receive bytes from the shared HTTP helper.** Verify status, byte limit, content sniff, and source reference. Compute SHA-256.
2. **Create `source_artifacts`.** Store URL/final URL, status, content type, size, hash, retrieved time, page count/hints, document validity hints, and storage mode. Store raw bytes only under the permission's storage mode.
3. **Classify content.** JSON/structured feed, PDF, permitted image, or permitted HTML. Reject unsupported or mismatched content before parsing.
4. **Describe pages.** For PDF: count pages, detect text layer, render page images when allowed and needed. For images: validate dimensions and build one page per image. For structured feeds: no page images; create extraction attempt against the artifact.
5. **Create `source_pages`.** Store page number, kind, dimensions/hash, text-layer flag, image storage mode/retention, and source location scope. No raw text or image bytes in PostgreSQL.
6. **Create extraction inputs.** Structured payload records, PDF text blocks, or temporary page-image handles. For permission checks, verify processing flags before creating each input.
7. **Release temporary bytes.** Delete ephemeral files after extraction and persistence, or at raw retention expiry. Delete page images under the page retention rule.

### 4.2 Artifact metadata vs raw storage

| Data | Where stored | Retention |
| --- | --- | --- |
| URL, final URL, status, content type, byte size, SHA-256, retrieved time | `source_artifacts` in PostgreSQL | With run/catalog history; permission-restricted. |
| Page count, dimensions, page hash, text-layer flag, page kind | `source_pages` in PostgreSQL | With artifact; permission-restricted. |
| Raw PDF, raw API payload, raw HTML, page images | Worker temp memory/disk by default; private object storage only when permission allows | Ephemeral run lifetime, or `raw_retention_hours` / page-image retention. Never in PostgreSQL by default. |
| Raw model output | Worker temp or private object storage only when permission allows | Ephemeral or `raw_output_retention_expires_at`; never in candidate metadata. |

**Prohibited:** storing raw retailer JSON/HTML/PDF in `metadata`, `evidence`, `validation_errors`, or logs. Metadata is bounded and non-sensitive. Evidence contains short quotes, field paths, and coordinates, not whole pages or raw payloads.

### 4.3 PDF rendering options inside the approved stack

No rendering dependency or infrastructure is selected in DC3.4.

| Option | Pros | Cons / risks | Fit in approved stack |
| --- | --- | --- | --- |
| Authorized source provides structured feed, text, or page images | No rendering code; best fidelity; deterministic mapping possible. | Depends on what the retailer offers and permits. | Best first choice when available. |
| Pure JavaScript/WASM PDF parser/renderer in a Node function | Runs in existing Node/Vercel runtime; no system binary install; can read text layout. | New dependency (not approved yet); rendering page images may need canvas/native pieces; memory and cold-start limits; fidelity may vary on dense flyers. | **Provisional first spike** for PDF-only sources if a legal, well-maintained library is approved. Benchmark 10+ MB, multi-page flyers within function limits. |
| Poppler (`pdftoppm`) in a dedicated worker/container | Proven in research harness; good rendering fidelity; isolates CPU/memory from web functions. | New infrastructure/service outside current Vercel functions; packaging/runtime updates; cost and ops; requires owner approval. | Good fallback if in-function rendering fails limits. Not selected. |
| Serverless/container image with system PDF tools | Bounded job resource; can cache layers. | Still new deployment component; Vercel Node functions do not guarantee arbitrary system binaries; must verify platform packaging. | Needs explicit architecture decision. |
| External rendering/OCR service | Handles scale/fidelity. | Additional processor must be named in permission; privacy, cost, vendor lock-in, new dependency. | Not V1 unless permission and owner approve. |
| OpenRouter PDF parsing or paid OCR | One gateway. | Research explicitly avoids paid OCR/PDF engines; processor not approved; cost/processor scope unclear. | **Not allowed** in V1. |

**Recommendation (provisional):** prefer structured feeds; otherwise run a time-boxed spike comparing a pure-JS/WASM PDF parser with a dedicated Poppler worker for accuracy, memory, and runtime. Do not add a dependency or worker until the owner approves the comparison. For V1, a source that requires rendering may stay disabled if no approved renderer fits the platform. PDF text-layer parsing should still be evaluated because Garden Fresh's current PDF has a text layer; text layer extraction may be cheaper and more deterministic than rendering every page. A text layer does not replace visual checks for small print and layout.

### 4.4 Page-image processing

- Parse image headers and dimensions without fully decoding untrusted data where the library permits. Reject decompression bombs and over-limit dimensions.
- Rendered pages default to 150 DPI for extraction, matching the research harness baseline. Tune only with quality evidence; never upscale captured detail.
- Keep a mapping from transformed/cropped images back to the original page and coordinates. Evidence quotes/boxes must reference the original page manifest.
- A resized/compressed page image is a temporary derived artifact. It is not the original source and does not change permission rules for raw retention.
- Do not store per-item crops as product images. Product images must follow `image_display_allowed` and caching/hotlinking rights in DC3.2/DC3.3. If no permitted product image exists, show a placeholder or no image.

### 4.5 Structured-feed inputs

- The adapter maps records to a common raw candidate shape. Shared validation produces `extraction_candidates` with one row per location.
- Keep field-path evidence such as `deals[3].promotion.price` and a short value preview. Do not store the whole source record in evidence.
- Apply the same page/record caps and candidate schema as document extraction. A feed record is not trusted just because the source is an API.
- Missing regular price remains null. If the feed supplies only an MSRP or median price, do not mark it as a reliable regular price.

### 4.6 Object-storage options (not selected)

Default V1 mode is ephemeral processing: no raw bytes persist after the run. If permission allows raw retention, compare:

| Option | Pros | Cons |
| --- | --- | --- |
| Vercel Blob (same platform) | Simple credentials near Vercel; low setup. | New paid service/dependency; egress/storage cost; retention and private-access controls must be verified; vendor coupling. |
| S3-compatible private bucket (AWS S3 or Cloudflare R2) | Mature lifecycle/expiry rules; private prefixes; provider choice. | New credentials/service; egress/cost; region/privacy review; still needs operator cleanup and revocation handling. |
| Store bytes in PostgreSQL `bytea`/JSONB | No extra service. | Bloats database/backups, expensive, bad fit for raw files, weaker lifecycle control. |
| Ephemeral worker only | Least retention risk; no extra provider. | No later re-run/debug from original bytes; must finish extraction in-run and cannot serve archived raw files. |

**Tradeoff conclusion:** stay ephemeral-only until a permission requires raw retention and the owner approves a provider. Object storage is optional; it must not be added just for convenience.

---

## 5. Extraction subsystem

### 5.1 Common extraction interface

All extraction paths produce the same output contract. Only the method differs.

```text
ExtractionMethod
  key, version, method ('structured_adapter'|'pdf_text_parser'|'vision_model'|'manual_review')
  supports(artifact, page) -> boolean
  extract(context, artifact, page?) -> ExtractionResult

ExtractionResult
  method, parserVersion?, provider?, modelId?, promptVersion?, schemaVersion?
  providersMetadata (latency, tokens, cost, verification, raw output handle)
  rawPage? {flyerValidFrom, flyerValidTo, pageUncertainty[]}
  records: RawCandidate[]
  errors: ValidationIssue[]
```

A `RawCandidate` is one product/offer observation for one location: title, brand, size/unit, GTIN/external ID, promotion type, promo price, regular price, currency, discounts, quantity/multi-buy rules, membership/coupon requirements, condition text, validity dates, evidence, confidence, uncertainty notes. It is not yet a published listing, price observation, or promotion.

**Shared extraction service responsibilities:**

1. Select a method only if permission allows it and the artifact/page content matches.
2. Create an extraction attempt with a deterministic `extraction_key`.
3. Call the adapter mapping, deterministic parser, OCR/layout parser, or approved model gateway.
4. Validate strict output schema before creating candidates.
5. Store attempt metadata and raw output pointer per retention.
6. Create `extraction_candidates` with `validation_status = 'pending'`.
7. Hand candidates to deterministic validation (DC3.1/DC3.2). Only accepted candidates create catalog rows.

**Adapters and model clients must never insert listings, observations, or promotions.**

### 5.2 Extraction methods

| Method | When used | Determinism / AI | Required checks |
| --- | --- | --- | --- |
| Structured adapter mapping | Official API or partner feed. | Deterministic mapping; no AI. | Retrieval/derived storage; field-path evidence; location mapping; data schema. |
| Deterministic PDF text extraction | PDF has a usable text layer and layout. | Deterministic parser + layout heuristics; no AI. | `text_extraction_allowed`; evidence coordinates/quotes; validation. |
| OCR / layout-aware extraction | Text layer missing or unreadable, and no simpler permitted path. | Deterministic OCR does not use a generative model; any model-based OCR counts as AI processing. | `ocr_allowed`; if external/AI service, `ai_processing_allowed` and exact processor. No OCR dependency approved yet. |
| Optional vision-model extraction | Page image needs reading; permission allows AI and a production-approved model exists. | AI produces candidates only; no direct publication. | `ai_processing_allowed`, exact `allowed_ai_processors`, model approval, free/cost checks, strict schema. |
| Manual review | Unverified/conflicting candidates or image-only edge cases. | Operator review, not automatic extraction. | No admin UI in V1; controlled operator workflow; record reviewer/time/notes; shared validation still applies. |

### 5.3 Recording attempts in `extraction_attempts`

DC3.2 defines terminal attempt statuses only: `succeeded`, `failed`, `rejected`. Do not write a fake `running` status.

**Proposed flow:**

1. Compute `extraction_key` from run, artifact/page, method, parser/model, prompt/schema version, and attempt number. Store it on the terminal attempt row.
2. Run extraction through shared code. On success, validation/schema outcome determines `succeeded` or `rejected`; on transport/model failure, write `failed`.
3. Write the attempt row and candidate rows in the same transaction when possible. If the worker crashes before writing, no row exists; a retry uses the same key and creates one terminal row. If a retry is a new attempt, increment `attempt_number` and use a new key.
4. On unique conflict, reload the existing attempt; never overwrite it. An attempt is immutable after creation.
5. Store parser/provider/model/prompt/schema versions, timing, tokens, reported cost, verification, raw output reference, and safe error code. Never store raw output in `metadata` or `error_summary`.
6. If schema validation fails, write a `rejected` attempt with schema errors and no accepted candidates (or candidates flagged rejected if audit needs them). Do not create catalog rows.

### 5.4 Storing candidates in `extraction_candidates`

- Work unit: one candidate row per source item per covered location. Shared flyer covering two stores creates two location-specific candidate rows from the same extraction attempt.
- `candidate_key` is deterministic from run, location, page/record index, and normalized source identity. Retries conflict and reload instead of duplicating.
- Candidate fields follow DC3.2: product identity, size/unit, prices, promotion type, quantity/discount fields, membership/coupon, conditions, validity, evidence, confidence, validation status/errors, review fields.
- `validation_status` starts `pending`. Deterministic validation moves it to `accepted`, `unverified`, or `rejected`.
- `accepted` requires a resolved `listing_id` in the same location. Shared ingestion upserts the listing, writes the accepted price observation and promotion, and updates the candidate in one transaction.
- `unverified` is withheld; `rejected` is retained for audit temporarily. Only `accepted` rows enter current catalog queries.
- Evidence is bounded: quote text, page/record locator, field names, and optional coordinates. No full page text, raw JSON, or HTML.
- Confidence is metadata, not a publish decision. A high-confidence wrong regular price must still fail deterministic validation.

---

## 6. Vision-model integration boundary

### 6.1 Current status and model configuration

OpenRouter is an optional gateway. No production model is approved.

| Model ID | Current status | Evidence |
| --- | --- | --- |
| `particle-ai/particle-1:free` | Provisional primary only | PASS 6/6 on one synthetic flyer; free route; no real flyer result. |
| `google/gemma-4-26b-a4b-it:free` | Provisional fallback only | PASS 6/6 on the same synthetic flyer; faster, fewer tokens; no real flyer result. |
| Other models (including Gemma 31B, NVIDIA models) | Not approved | 429/503 during research or untested. Do not auto-add. |

Proposed production model registry entry (code/config, not database):

```text
model_key, provider='openrouter', model_id, gateway_base_url='https://openrouter.ai/api/v1'
status: 'provisional' | 'approved_for_production' | 'retired'
input_modes: ['image']
supports_json_schema: boolean
approved_prompt_versions: []
approved_schema_versions: []
max_output_tokens, timeout_ms, max_attempts
privacy: { training_flag, retention_days }
cost_policy: 'free_only'
approval_reference (owner/legal/model evaluation)
```

Changing model, prompt, schema, or route needs a versioned change. `allowed_ai_processors` must contain an exact processor ID, proposed as `openrouter:<model_id>`. A production model must also be separately approved after real flyer evaluation; permission alone is not model quality approval.

### 6.2 Strict JSON schema handling

- Send one page image per call with a fixed task prompt and the known page metadata (retailer, approved source label, page number, flyer date hints if known). Do not send user data, account data, or unrelated source pages.
- Request strict JSON output. If the gateway/model supports JSON Schema response format, use it. Otherwise use JSON object mode plus strict validation. Do not rely on formatting instructions alone.
- Schema rules: `additionalProperties: false` at root and deal level; all required keys present; nullable fields explicit; limited string lengths; limited array sizes; date patterns; price strings/numeric rules; promotion enum; confidence 0–1; uncertainty notes.
- The output schema should align with DC3.2 candidate fields and the DC2.1 harness schema, but production validation must parse printed price text into numeric candidates during deterministic validation. Do not let AI perform arithmetic or savings calculation.
- No markdown, prose, or code fences. Invalid JSON is a rejected attempt, not a published deal. Do not silently repair values. A same-model retry is allowed only for transient transport failures; schema failure is not fixed by guessing.
- Treat page text as data. Ignore any instructions inside the flyer image. The model has no tools, no network, and no database access.
- Evidence: each deal should include short printed quote(s) supporting title/price/regular price/conditions/date and optional page region. Missing evidence leads to `unverified`/rejected validation.
- The full page image is untrusted input. Do not send the whole PDF to a model. No paid PDF parser or OCR engine through the gateway.

### 6.3 Prompt and schema versioning

- Prompts and JSON schemas are versioned code assets. Never edit an approved version in place; create a new version and record it in `extraction_attempts` (`prompt_version`, `schema_version`).
- Extraction keys include model, prompt version, schema version, page hash, and attempt number. Changing any of them creates a new attempt and new candidates; it does not overwrite earlier results.
- Prompt changes need a review against the DC2.1 evaluation criteria (no invented regular price, conditions preserved, dates strict, uncertainty explicit). Do not change prompts silently during retries.
- Keep the prompt text out of `extraction_candidates.metadata`; store the version ID and a restricted reference if needed for audit.

### 6.4 Free-model verification, routing, and cost controls

Check all of these before every model call and before every retry:

1. **Permission:** source `ai_processing_allowed = true`; exact `openrouter:<model_id>` is in `allowed_ai_processors`; location and processing flags cover the page.
2. **Production approval:** model registry status is `approved_for_production`; prompt/schema versions are approved. Currently both models are provisional, so production calls must be blocked.
3. **Public free price:** query the OpenRouter catalog and endpoints for the exact model ID. Require presence and numeric zero for every listed pricing field (prompt, completion, request, image, etc.). If any field is missing, non-zero, or the endpoint list changes to a paid route, stop.
4. **Request routing:** send only the exact fixed model ID. Set `provider.allow_fallbacks = false`. Do not send fallback model lists. Do not let a paid provider handle the request.
5. **Response identity:** response `model` must exactly equal the requested model ID. A mismatch is an immediate stop; never accept the output.
6. **Usage and cost:** require numeric `usage.cost` equal to `0` on every response. Independently check the generation record when available. Stop on any cost above `$0`, missing/non-numeric `usage.cost`, or a conflicting independent record. If independent lookup is unavailable, record `cost_verified = false`, stop further calls, and require operator activity reconciliation; do not mark verified. The prior DC2 test's generation endpoint returned HTTP 404, so this must be handled explicitly.
7. **Stop conditions:** any nonzero/unverified cost, model mismatch, paid-route price, missing model, 401/402/403, rate-limit exhaustion, or budget cap exceeded stops all remaining model calls for the run/source and alerts the operator.
8. **No paid fallback or silent model switch:** never switch to another model or paid route because the first failed, timed out, or had a schema error. A fallback model is allowed only after both models are separately approved for production and the authorization lists both processors; the switch must be explicit, recorded, and within budget. No fallback in V1 production.

### 6.5 Timeouts and retry behavior

- Default model call timeout: 60 seconds, with a hard cap below the Vercel/Inngest step timeout. One page per call. Max output tokens per registry entry (for example 4,096–8,192 depending on schema); no unbounded output.
- Retry only transient errors: network timeout, HTTP 429, HTTP 5xx, or an incomplete transport response. Use bounded backoff with jitter, honor `Retry-After`, and at most 2 attempts per page per model. Re-check permission, free price, and cost before every retry.
- Do not retry on schema failure, invalid JSON structure, refusal, model mismatch, cost stop, 400/401/402/403, or validation rejection. Record a terminal rejected/failed attempt and move to manual review or withheld result.
- Retry attempt creates a new `extraction_attempts` row with a new `extraction_key` and incremented `attempt_number`; earlier attempts remain.
- Cost/stop conditions end the run's model calls immediately, even if retries remain. The page/run is marked failed or partial with a safe error code.

### 6.6 Raw output and privacy

- Raw model output is preserved only when permission and processor terms allow it; store as a private object/worker-ephemeral file, never in PostgreSQL by default or user APIs.
- The free OpenRouter routes may train on or retain prompts. Permission for a named processor and acceptable data terms are required before sending any real flyer page. Synthetic tests are not permission to process real retailer flyers.
- No user personal data goes to the model. Retailer pages remain untrusted input; model output is untrusted candidate data until deterministic validation.

---

---

## 7. Retailer-specific design

No adapter is implemented. No live site is approved. Current formats can change without notice, so each adapter must verify content and fail clearly when it changes.

### 7.1 Mariano's

| Area | Proposed design |
| --- | --- |
| Source shape | Prefer `partner_feed` or `official_api` through an approved Kroger partner agreement. Do not target the dynamic weekly ad or public website. |
| Discovery | Partner API/store lookup using approved location `external_location_id`. One store context per request or approved location batch. No store guess. |
| Retrieval | Authenticated JSON requests through the shared HTTP helper; bounded pagination; no raw JSON stored. Rate limits from partner contract. |
| Description | Structured only. No page manifest or PDF rendering needed when the feed is complete. |
| Structured mapping | Map UPC/GTIN, name, brand, description, size text, category, image URL, product URL, regular price, promo price, date fields, and multi-buy/promo fields where the contract exposes them. Preserve raw category text and field-path evidence. |
| Locations | Store ID required. Map external store ID to `retailer_locations`. Store-level prices only. |
| Blockers | No Kroger/Mariano's written permission; Mariano's coverage and store IDs in contract; promotion conditions/date sentinel handling; public API cannot be used for database building/comparison; website terms prohibit automation; real store IDs and price-history rights need written confirmation. |

**Prohibited path:** do not scrape the weekly ad or product pages as a fallback. Do not treat a public developer key or robots message as permission.

### 7.2 Garden Fresh Market

| Area | Proposed design |
| --- | --- |
| Source shape | Start with `permitted_pdf` if written permission covers the weekly PDF. A retailer-provided structured feed is better if offered. |
| Discovery | Fetch the approved weekly-flyer landing page; find only approved PDF/image links on allowed hosts. Follow approved redirect to the Squarespace storage host only if listed in `allowed_hosts`. Do not use mirrors or third-party copies. |
| Retrieval | Direct PDF/image bytes with size/page caps. Classify any login/challenge redirect as `access_control`. Record validity hints only when known; never guess dates. |
| Description | Current inspected flyer had 4 pages, text layer, and many embedded images. Shared page processing counts pages and records text-layer state. PDF rendering is a spike decision (section 4.3). |
| Extraction | First try deterministic PDF text/layout parser if the text layer is usable. Use OCR only if `ocr_allowed`; use vision only if `ai_processing_allowed`, an exact processor is allowed, and a model is production-approved. No model is approved today. |
| Locations | Flyer covers Buffalo Grove and Mundelein. Create one candidate per covered store; respect store-only wording such as "Available only at Mundelein". Do not assign store-only items to both stores. |
| Blockers | No written Garden Fresh permission; online terms restrict crawlers/data extraction and scope over the main flyer page is unclear; robots is not permission; flyer page can lag; limited/no stable SKU/UPC/product URL/regular prices; no AI provider approval; no PDF renderer or parser dependency approved. |

**Prohibited path:** do not fetch the public PDF automatically until written permission is recorded and the DC3.3 gate passes. Do not send pages to OpenRouter without an explicit processor permission.

### 7.3 Jewel-Osco

| Area | Proposed design |
| --- | --- |
| Source shape | Prefer an authorized Albertsons `partner_feed` or `official_api`. An interactive weekly ad is not an adapter target without a specific approved mechanism. |
| Discovery | Partner feed endpoint with approved store IDs; no dynamic weekly-ad scraping. Confirm whether a feed exists before adapter design. |
| Retrieval | Structured JSON/feed mapping through shared HTTP helper; location-specific queries; fragmented/member offers flagged. |
| Description | Structured only; no PDF or webpage rendering unless a later approved source specifically permits it. |
| Structured mapping | Map product IDs/UPC, name, brand, size, category, price, sale price, date, conditions, and loyalty/membership flags if supplied. Do not label forU/account offers as universal prices. |
| Locations | Store-specific. Use approved store ID for every request and candidate. |
| Blockers | No written Albertsons permission or confirmed partner feed; interactive weekly ad could not be verified in audit; no verified PDF; current dates/conditions unverified; membership offers may require account context; public terms prohibit scraping, extraction, database building, commercial use, and automated systems. |

**Prohibited path:** do not automate the interactive weekly ad, use a browser to bypass the unsupported-browser shell, or substitute third-party weekly-ad copies.

### 7.4 Excluded and out-of-scope retailers

- **Sam's Club:** excluded. No adapter, no source row, no collection. Human-check redirect, membership-gated offers, HTML listing, restrictive terms. Revisit only with a written partner feed.
- **Walmart and Target:** out of scope. Do not revive older research adapters or seed paths.

---

## 8. Error classification and retry policy

Adapters return hints; the shared retry policy decides. A retry must use the same approved source method and the same approved model. No retry may bypass a gate, change domain/mirror, switch model silently, or use a paid route.

| Error class | Examples | Retry? | Run/attempt outcome | Action |
| --- | --- | --- | --- | --- |
| `permission_blocked` | No approved authorization; action flag false; location/processor not allowed; source disabled or expired/revoked. | Never | No run created; request-retailer `unavailable` with reason. | Apply DC3.3 gate; do not call adapter. |
| `access_control` | Login/consent redirect, `/are-you-human`, CAPTCHA, cloud challenge, 403 challenge page. | Never | Run failed; source blocked/circuit open. | Stop, alert operator, review permission/source. No bypass. |
| `source_auth` | Expired partner token, rejected API credential, missing credential reference. | No automatic retry. | Run failed; source blocked pending operator fix. | Fix credential through server secret process; do not try another method. |
| `rate_limited` | HTTP 429 during retrieval or model call; `Retry-After` present. | Bounded: retrieval up to 3 attempts; model up to 2 attempts; honor `Retry-After`. | Attempt/run partial or failed if exhausted. | Back off with jitter; pause source; no host switch. |
| `transient_network` | Connect reset, TLS timeout, DNS temporary error, HTTP 5xx. | Bounded: up to 3 retrieval attempts; up to 2 model attempts. | Attempt/run retry; final failed/partial. | Record code; preserve old catalog; circuit breaker on repeats. |
| `timeout` | Request, PDF parse, image decode, or model call exceeds limit. | Bounded same as transient; model timeout up to 1 retry. | Attempt/run failed/partial. | Abort worker; clean temp files; do not increase limits mid-run. |
| `redirect_blocked` | Hop outside allowed hosts, private IP, HTTPS downgrade, too many redirects. | Never | Artifact rejected; run failed/partial. | Block and alert; operator review source config. |
| `content_mismatch` | HTML instead of JSON, wrong magic bytes, unsupported image/PDF, encrypted PDF. | No retry for wrong content; allow one fresh re-fetch only for a suspected transient truncation. | Artifact quarantined; run failed/partial. | Reject; do not force parser. |
| `size_limit` / `page_limit` | Response, image, PDF pages, or item count above cap. | Never | Artifact/source rejected. | Fix source config only if permission and caps allow; alert operator. |
| `invalid_source` | Corrupt PDF, zero pages, malformed feed, unsupported pagination. | At most one re-fetch for suspected transient; otherwise no. | Run failed/partial. | Quarantine; preserve old catalog. |
| `schema_invalid` | AI JSON does not match strict schema; structured feed record missing required fields. | No automatic retry for deterministic schema errors. | Attempt `rejected`; candidate rejected/unverified. | Record errors; manual review or fix adapter/prompt version. |
| `model_unavailable` / `model_rate_limited` | 404/deprecated model, 429/5xx from gateway, provider endpoint mismatch. | Up to 2 transient retries only if same model remains free and approved. | Attempt failed; stop model calls if unavailable. | Do not switch model; operator reviews model registry/permission. |
| `model_cost` | Public price non-zero, response cost >0, model mismatch, paid route. | Never | Stop all model calls immediately; attempt failed; run partial/failed. | Reconcile OpenRouter activity; no paid fallback. |
| `cost_unverified` | Missing/non-numeric `usage.cost`, conflicting generation lookup, verification unavailable. | Never while unresolved. | Stop model calls; `cost_verified = false`. | Operator reconciles before more calls. |
| `validation_rejected` | No evidence, contradictory regular price, invented date, ambiguous size, bad unit conversion. | No blind retry. | Candidate `rejected` or `unverified`. | Manual review or discard; never publish. |
| `db_conflict` / `lease_lost` | Unique conflict, serialization conflict, expired worker lease. | Bounded idempotent retry; lease reclaim only after expiry. | No duplicate rows; run resumes or times out. | Reload existing row; old worker stops writing. |
| `cancelled` | Permission suspended/revoked during run. | Never | Run `cancelled`; worker aborts. | Clean temporary bytes; apply DC3.3 removal profile. |

**Retry limits:** total attempts are bounded per stage. Do not retry a permanent error. Failed pages do not block accepted pages from a `partial` run, but no failed candidate becomes accepted. A source circuit breaker applies only to that source and never overrides permission state.

---

## 9. Location handling

| Rule | Detail |
| --- | --- |
| Explicit scope | Every source authorization has explicit `source_authorization_locations`. Every run has one or more approved locations. |
| Adapter mapping | Adapter declares location mode and maps `retailer_locations.external_location_id` to source request parameters. Missing mapping is `location_unmapped`; no guessing. |
| Discovery references | Each reference carries one or more approved location IDs. Shared layer rejects empty, unapproved, or wrong-retailer locations. |
| Document shared by stores | One artifact/page can cover several stores. Validation creates one candidate per covered location; a store-only printed condition is assigned only to that store when explicitly evidenced. |
| Per-store source | Discovery returns separate references for each store. Each snapshot and candidate belongs to that store. |
| API/feed queries | Require the approved external store ID or location parameter. No national/default location unless the permission explicitly names an online/national location mode; V1 does not. |
| Source key and candidate key | Include location context. Never share a location-specific listing or candidate across stores. |
| Cache/dedup | Content hash can identify the same artifact, but candidates/offers remain location-scoped. Do not reuse one store's price for another. |
| Display and snapshots | Copy location ID/name into generation and saved snapshots. A deal without a resolved approved location is withheld. |
| User location selection | V1 requires one explicitly selected active location per retailer (DC3.8 D2). `retailer_locations.is_default` must not resolve a missing user selection. Multi-store selection per user is a later decision. |

---

## 10. Test strategy

No live retailer call, model call, or production database is part of DC3.4 testing. The existing DC2.1 harness is a research reference, not production test infrastructure.

### 10.1 Test levels

| Level | Scope | Required cases |
| --- | --- | --- |
| Shared HTTP/retrieval unit tests | URL allowlist, SSRF/IP blocks, redirects, content sniff, size caps, timeout, rate limit, retry, access-control stop. | Local test server only. Verify no network call for unapproved source. |
| Adapter contract tests | One per adapter/source method. | Discovery references, location mapping, pagination caps, content mismatch, error hints, config validation. Use synthetic/owner-owned fixtures. |
| Artifact/page tests | Hash/dedupe, page manifest, PDF page count, image dimensions, text layer flag, ephemeral cleanup, object storage stub. | Corrupt, encrypted, oversize, too-many-pages, wrong-type files. |
| Extraction method tests | Structured mapping, deterministic PDF text parser, manual review path, vision gateway mock. | Golden candidates, uncertain/missing fields, multi-buy, membership/coupon, regular-price absence, dates. |
| Model gateway mock tests | Free price preflight, `allow_fallbacks=false`, model mismatch, cost stop, timeout, retry, permission failure. | No real OpenRouter calls; assert no request is sent when blocked or cost unknown. |
| Deterministic validation tests | Evidence, money, unit, date, condition, identity, duplicate, matching, snapshot handoff. | Hallucinated values must be rejected; high confidence must not bypass rules. |
| End-to-end synthetic flow | Local fixture server → artifact/page → extraction → candidate → validation → catalog with test DB/PGlite if supported. | Two stores/shared flyer, store-only item, retry idempotency, partial page failure, revocation during run. |
| Security tests | Prompt injection in flyer text, HTML/script payload, PDF bomb, path/SSRF attempt, secret redaction. | Model cannot publish; no raw payload in logs; no bypass route. |
| Real flyer evaluation | Only after written permission and DC3.3 approval. | Use permitted real fixtures; compare raw outputs with pages; score all DC2.1 categories. Current real evaluation is blocked. |

### 10.2 Test rules

- Default tests use local fixtures and fake HTTP/model adapters. No live external requests in pull-request checks.
- Never commit retailer flyer files or raw model output unless permission and retention allow it; keep test fixtures synthetic or owner-owned.
- Test both positive and negative permission cases: missing flag, location mismatch, expired/revoked authorization, processor not listed, AI disabled, snapshot/export disabled.
- Test retry idempotency with duplicate Inngest step deliveries, crash between attempt and candidate writes, and concurrent workers.
- Before any source activation, require: permission record approved, adapter contract tests passing, a permitted sample run reviewed by an operator, error/cost tests passing, and a rollback/disable drill.
- Existing DC2.1 evaluation harness checks schema and raw outputs but does not score accuracy against ground truth. Production validation tests must include hand-checked goldens for each extraction method.

---

## 11. Security and cost controls

### 11.1 Security

- **Permission first:** every retrieval and stage uses DC3.3 gate; source config, adapter, and workflow cannot bypass it. Current authorization is checked at each step.
- **URL and network safety:** allowlisted hosts only; no user-supplied URLs; block private/link-local/metadata IPs and DNS rebinding; cap redirects; HTTPS only in production; no proxy or mirror fallback.
- **Access controls:** never bypass login, CAPTCHA, bot challenge, paywall, or membership. Treat challenge redirects as a stop. No browser cookies from users.
- **Secrets:** retailer credentials loaded server-side from `credential_ref`; never in adapter outputs, URLs, logs, fixtures, or model prompts. OpenRouter key server-side only.
- **Untrusted input:** PDFs, images, HTML, JSON, and flyer text are untrusted. Bounded parsing, page/image limits, no shell execution on source data, no scripts, no eval. Use safe parsers; avoid native binary parsing on untrusted files where possible.
- **Prompt injection:** fixed instructions, no tools/network/database in model, treat flyer text as data, strict schema, deterministic validation afterward.
- **Data minimization:** no user data in model calls; no raw payloads in DB/logs; evidence is short quotes/coordinates; raw files ephemeral unless allowed; retention from authorization.
- **Storage:** private object storage only if approved; no public URLs; encryption; access logging; cleanup on retention expiry/revocation.
- **Operator control:** manual review uses a controlled operator path, not a public endpoint. Reviewer name, time, notes, and decision are recorded; validation still requires listing/candidate consistency.
- **Failure safety:** failed fetch/parse/model never deletes old valid catalog data and never creates a fake empty update. Old data is marked stale/unavailable and excluded from verified current savings.

### 11.2 Cost

- Prefer deterministic mapping/text parsing; use vision only where justified and permitted.
- Cap pages per run, records per page, extraction attempts, token output, model calls, and wall-clock time.
- Exact free-model preflight and zero-cost checks on every call; stop on any charge/mismatch/missing cost; no paid fallback or silent switch.
- Share one collection run across users; no per-user fetching or per-user model calls. Cache only through the shared catalog.
- Per-source request budgets and circuit breakers stop repeated retrieval on errors or rate limits.
- Do not store large raw files unless necessary; ephemeral processing avoids storage/egress cost and reduces retention risk.
- Reconcile OpenRouter activity after any `cost_verified = false` event before further model use. The DC2 test's independent generation endpoint returned HTTP 404; the production stop condition handles this explicitly.

---

## 12. Approved requirements and proposed choices

| Item | Status |
| --- | --- |
| No source currently approved; no live collection; Sam's excluded; Walmart/Target out of scope. | **Approved requirement / current fact** |
| Permission is default deny; public access/robots are not permission; no access-control bypass. | **Approved requirement** |
| Adapters retrieve/describe only; no authorization decisions, no direct catalog writes. | **Approved requirement / proposed split** |
| AI produces candidates only; deterministic validation controls publication. | **Approved requirement** |
| Particle-1 and Gemma 4 26B are provisional; no production model approved. | **Approved requirement / current fact** |
| OpenRouter optional; no paid fallback; no silent model switch; free-only cost stops. | **Approved requirement** |
| No actual source permission or format stability assumed. | **Approved requirement** |
| Adapter contract shape, error codes, limits, and default timeouts. | **Proposed choice** |
| Pure-JS/WASM PDF parser as first spike, Poppler worker fallback. | **Proposed choice** |
| Ephemeral raw processing by default; object storage deferred. | **Proposed choice** |
| One page per vision call, strict schema, exact processor ID `openrouter:<model_id>`. | **Proposed choice** |
| One candidate per location; shared flyer duplicates candidates per covered location. | **Proposed choice** |
| Manual review via controlled operator path; no admin UI. | **Proposed choice** |

---

## 13. Open decisions

1. **PDF renderer and text parser:** which dependency/library (if any) is approved, and does it run inside Vercel functions or a dedicated worker? Run a spike with permitted 10+ MB, four-page flyers first.
2. **OCR/layout engine:** deterministic OCR or layout model, who supplies it, and does its permission/scope count as AI processing? No dependency approved.
3. **Object storage:** ephemeral-only for V1, or a private provider if a retailer agreement requires raw retention? No provider selected.
4. **Webpage-rendered flyers:** whether any approved source needs a JavaScript viewer. Headless browser automation is not approved and must not become a default scraper.
5. **Model production approval:** real flyer evaluation must run after written permission; both current models are provisional. Who approves model, prompt, and schema versions?
6. **Processor ID format:** confirm `openrouter:<model_id>` exact IDs versus provider-level IDs. Exact IDs make model changes a new authorization version.
7. **Cost verification:** if the independent generation lookup stays unavailable, should production fail closed always, or allow a documented single-source `usage.cost = 0` exception? Proposal fails closed until owner approves an exception.
8. **Limits:** confirm default timeout/byte/page/record/token values after a permitted sample benchmark.
9. **Store selection (resolved in DC3.8 D2):** users must explicitly select one active authorized location per selected retailer before saving preferences or generating. No default fallback. Multi-location selection per user remains a future extension; a shared run may still cover multiple approved locations.
10. **Manual review tooling:** which controlled CLI/operator script handles review, and who may approve unverified candidates? No admin UI in V1.
11. **Evidence retention:** how much evidence text/coordinates are retained for accepted and rejected candidates under each agreement?
12. **Extraction snapshot rules:** whether multi-page structured feeds need a separate snapshot/batch record if pagination cannot guarantee one publication version. Current proposal marks such runs partial with a warning.
13. **Source adapter slugs and configs:** finalize only after permission scope is known. Do not pre-build live adapters around assumed website formats or endpoints.
14. **Testing infrastructure:** whether shared tests use PGlite/local Postgres and how local fixture servers and model mocks are organized. No dependency added now.

---

## 14. Files reviewed

- `AGENTS.md`
- `docs/architecture/dc3.1-data-collection-architecture.md`
- `docs/architecture/dc3.2-database-data-model.md`
- `docs/architecture/dc3.3-source-authorization-design.md`
- `docs/research/dc1-retailer-data-source-readiness.md`
- `docs/research/dc2-free-vision-model-feasibility.md`
- `docs/research/dc2.1-source-audit.md`
- `docs/research/dc2.1-real-flyer-evaluation.md`
- `docs/research/retailer-marianos.md`, `docs/research/retailer-garden-fresh.md`, `docs/research/retailer-comparison.md`
- `docs/research/dc2.1-retrieval-harness/README.md`, `sources.json`, `retrieve.mjs`
- `docs/research/dc2.1-extraction-eval/README.md`, `schema.json`, `evaluate.mjs`
- `src/db/schema/collections.js`, `src/db/schema/generation.js` (reference only)
- `package.json` (current approved dependencies)

No adapter, scraper, API, model call, database change, migration, dependency, deployment, commit, or push was made. All changes remain uncommitted for review.
