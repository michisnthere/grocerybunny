# DC3.8 — Cross-Document Architecture Review and Implementation Readiness

**Status:** Design decision record. No implementation is included.

**Scope:** Reconcile DC3.1–DC3.7 with the repository and with six final V1 decisions: retailer scope, location model, canonical categories, server-side preferences and browser transition, collection-run coordination, and permission enforcement.

---

## 1. Executive summary and readiness assessment

The repository has a working demo frontend and a database foundation. It does **not** yet contain locations, sources, authorizations, artifacts, extraction attempts, server-side product interests, server-side selected locations, Inngest workflows, or API routes for generation and collections. Several earlier documents describe a future model as if it were already available. This review separates current facts from target design.

Six final V1 decisions are recorded in section 2:

1. The V1 retailer scope is **Mariano's, Garden Fresh Market, and Jewel-Osco**. **Sam's Club is excluded.** Walmart and Target are out of scope.
2. V1 uses **one explicitly user-selected location per retailer**. The system never silently assigns an undisclosed default location.
3. The canonical category vocabulary uses the existing frontend category IDs as the base, plus `seasonal-holiday`. Legacy database slugs map to these canonical slugs.
4. Authenticated **server-side preferences and selected locations are the source of truth**. Browser data is legacy demo input. It moves to an account only through an explicit, validated, idempotent import after user confirmation. Demo saved collections are not migrated.
5. V1 collection coordination is **one active run per retailer**. The existing retailer-scoped partial unique index remains. A run selects one source and covers an explicit location set. Multiple sources for one retailer are serialized and never run at the same time.
6. **One server-side permission gate is the authoritative boundary** before each operation and on every read. Database checks enforce run creation and location coverage. Public availability, robots rules, and technical accessibility are never authorization.

**Readiness result:**

| Area | Readiness | Reason |
| --- | --- | --- |
| Design reconciliation | **Ready** | The six decisions and cross-document resolutions are fixed in this document. |
| Work that needs no retailer permission | **Ready after owner approval of the relevant milestone** | Reference data, schema design, permission gate, server preferences, retailer-scoped run helpers, workflow contracts, and synthetic tests can proceed without retailer data. |
| Real collection, extraction, storage, history, or display | **Not ready** | No retailer permission exists. No production AI/OCR model is approved. No retention or removal terms are agreed. |
| Live launch | **Blocked** | Written retailer permission, approved store list per retailer, legal/retention approval, and enabled source authorizations are required. |

**No implementation statement:** This document changes documentation only. It does not change application code, schemas, migrations, dependencies, database contents, environment variables, deployment configuration, or live services. It does not contact retailers or providers. It does not commit or push.

---

## 2. Final decision register

| ID | Decision area | Final V1 decision | Main consequence |
| --- | --- | --- | --- |
| D1 | Retailer scope | Mariano's, Garden Fresh Market, Jewel-Osco only. Sam's Club is excluded. Walmart and Target are out of scope. | Update scope text, seed cleanup, frontend options, and backend registry. Keep old rows inactive only where history requires them. |
| D2 | Location model | One explicitly user-selected location per retailer. No default fallback. Missing, unsupported, inactive, or unauthorized location blocks generation with a safe code. | Add location tables and selected-location preferences. Scope requests, runs, listings, observations, promotions, comparison, ranking, and snapshots by location. |
| D3 | Canonical categories | Canonical slugs are the ten existing frontend category IDs plus `seasonal-holiday`. Legacy database slugs map to canonical slugs. Validation occurs in one server registry; catalog normalization uses a versioned rule table. | Update category seed and mapping. Existing browser category IDs remain valid. |
| D4 | Server preferences and browser transition | Server preferences and selected locations are authoritative. Browser preferences use an explicit, confirmed, validated, idempotent import. Demo saved collections stay separate and are not migrated. | Add server preference tables/APIs. Generation no longer trusts preference or location data from the request body. |
| D5 | Collection-run coordination | One active (`queued` or `running`) run per retailer. One source per run. Run locations are explicit. Multiple sources for one retailer never run concurrently. | Keep the existing retailer partial unique index. Add source/authorization/location checks and attempt fencing to retailer-scoped helpers. |
| D6 | Permission enforcement | One authoritative server gate checks source, location, version, activity, and dates before each operation and each read. Default deny. A restricted database function enforces run creation and complete location coverage. | No adapter call, model call, write, publication, display, comparison, or snapshot without a current permitted action. Expired, revoked, suspended, or narrowed rights take effect immediately. |

### 2.1 D1 — Retailer scope

**Decision:** Standard V1 scope is:

- Mariano's (`marianos`)
- Garden Fresh Market (`garden-fresh`)
- Jewel-Osco (`jewel-osco`)

**Excluded:** Sam's Club is excluded from V1. Walmart and Target are out of scope.

**Rules:**

- `AGENTS.md`, backend retailer registry, database seed, and frontend options must use the same supported list.
- Do not hard-code the supported list in frontend preferences. Read it from the backend registry or `/api/catalog/options`.
- In a later seed/data cleanup, add Jewel-Osco and deactivate Walmart and Target. Do not delete referenced rows. Remove Walmart and Target from selectable options and active seed output.
- Historical request, run, listing, or snapshot rows that reference an out-of-scope retailer stay as history only if a retention rule requires them. They are never selectable or published as current V1 offers.
- Sam's Club receives no seed row, source, adapter, or option in V1. Treat it as outside V1 even if a licensed partner feed later exists; re-entry needs a new owner decision.
- This decision does not change unrelated `AGENTS.md` guidance.

**Rationale:** It aligns `AGENTS.md` and the frontend with the completed DC3.3–DC3.5 scope. No source has permission yet, so no live catalog depends on Walmart or Target.

### 2.2 D2 — Location model

**Decision:** V1 requires **one explicitly selected location per retailer** for each authenticated user. A default location may exist only as an internal candidate/reference attribute. It is never silently selected for a user.

**Rules:**

1. **No selected location.**
   - Preferences save requires one active, authorized location for each selected retailer. Missing location returns `422 location_required` with the affected retailer slugs. The whole replacement/import transaction rolls back: no retailer, category, interest, location, or initialization-state row is saved or changed for any retailer.
   - Generation also checks this rule. A user with selected retailers but no selected location gets `422 location_required` before any request or run is created.
   - A user with no selected retailers gets `422 preferences_required`.
2. **Retailer has no supported location.**
   - The retailer option is unavailable with `no_supported_location`. It cannot be selected.
   - Preference save returns `422 location_unavailable` for that retailer. Generation returns a safe unavailable result if stale persisted data still selects it.
   - No collection run starts and no deals are produced for that retailer.
3. **Selected location is inactive, unsupported, or no longer authorized.**
   - The saved selection is not silently replaced with another store.
   - Preference reads show `location_requires_reselection`. Generation returns `422 location_unavailable` with `location_requires_reselection` for that retailer.
   - The user must select another active authorized location or remove the retailer.
   - Existing requests, snapshots, and history keep their recorded location. New work stops.
4. **User changes a location.**
   - The change applies to future preference use and future generation requests. Existing requests and saved snapshots keep their original location identity and location snapshot fields.
   - There is no grant of access to another store without authorization coverage.
5. **Location affects every price-bearing step:**
   - Preferences: `user_selected_locations` stores one row per `(user_id, retailer_id)`.
   - Generation: each request-retailer row stores `location_id` and location snapshot fields. V1 has one location per retailer per request.
   - Collection: a run has one or more rows in `catalog_collection_run_locations`. A run may cover multiple approved locations for one retailer, but a user attaches only if the run covers the user's selected location.
   - Catalog: listing uniqueness includes `location_id`. A store-only promotion applies only to its location. Price observations record the listing location.
   - Ranking and eligibility: only offers valid at the selected location are eligible. Never copy a store-only deal to another location.
   - Comparison: compare only offers at the same selected location for that retailer.
   - Snapshots: copy `location_id` plus the location name/address snapshot used at display time. A later store rename does not rewrite saved snapshot text.
6. **No silent default.** A `retailer_locations.is_default` or similar field, if retained for reference, must not resolve missing user input. The request fails or the preference save fails instead.

**Rationale:** Prices and promotions are store-specific. A hidden default can show a price from an undisclosed store and can break authorization boundaries. Explicit selection is auditable and simple for V1.

### 2.3 D3 — Canonical categories

**Current mismatch:** Frontend category IDs are `produce`, `meat-seafood`, `dairy-eggs`, `bakery`, `pantry`, `frozen-foods`, `snacks`, `beverages`, `household-essentials`, and `personal-care`. Database seed slugs are `produce`, `dairy`, `meat`, `seafood`, `bakery`, `pantry`, `frozen`, `beverages`, `snacks`, and `holiday`. Household, personal care, and a combined meat/seafood or dairy/eggs slug are missing from the database seed. `holiday` has no frontend option.

**Decision:** Use one canonical vocabulary:

| Canonical slug | Display label | Source |
| --- | --- | --- |
| `produce` | Produce | Existing frontend ID; existing DB slug |
| `meat-seafood` | Meat and seafood | Existing frontend ID; replaces DB `meat` + `seafood` |
| `dairy-eggs` | Dairy and eggs | Existing frontend ID; replaces DB `dairy` |
| `bakery` | Bakery | Existing frontend ID; existing DB slug |
| `pantry` | Pantry | Existing frontend ID; existing DB slug |
| `frozen-foods` | Frozen foods | Existing frontend ID; replaces DB `frozen` |
| `snacks` | Snacks | Existing frontend ID; existing DB slug |
| `beverages` | Beverages | Existing frontend ID; existing DB slug |
| `household-essentials` | Household essentials | Existing frontend ID; add to DB seed |
| `personal-care` | Personal care | Existing frontend ID; add to DB seed |
| `seasonal-holiday` | Seasonal and holiday | New canonical slug; replaces DB `holiday`; add to frontend options when shown |

**Explicit mapping from existing frontend values:**

| Existing frontend category ID | Canonical slug | Action |
| --- | --- | --- |
| `produce` | `produce` | Identity |
| `meat-seafood` | `meat-seafood` | Identity |
| `dairy-eggs` | `dairy-eggs` | Identity |
| `bakery` | `bakery` | Identity |
| `pantry` | `pantry` | Identity |
| `frozen-foods` | `frozen-foods` | Identity |
| `snacks` | `snacks` | Identity |
| `beverages` | `beverages` | Identity |
| `household-essentials` | `household-essentials` | Identity; add DB seed |
| `personal-care` | `personal-care` | Identity; add DB seed |

**Explicit mapping from legacy database slugs:**

| Legacy database slug | Canonical slug | Rule |
| --- | --- | --- |
| `meat` | `meat-seafood` | Many legacy categories can map to one canonical category. Deduplicate selections. |
| `seafood` | `meat-seafood` | Same canonical target as `meat`. |
| `dairy` | `dairy-eggs` | One-to-one rename. |
| `frozen` | `frozen-foods` | One-to-one rename. |
| `holiday` | `seasonal-holiday` | One-to-one rename. |
| All other existing DB slugs | Same slug | No change. |

**Validation and normalization points:**

- **Canonical registry:** One server-owned registry is the only source of valid slugs and labels. `/api/catalog/options` returns supported retailers, canonical categories, and available locations from the server registry.
- **Preference writes and browser import:** Normalize legacy/alias values to canonical slugs. Reject unknown slugs with a field error. Deduplicate after mapping. Never save an unknown or out-of-scope value.
- **Catalog ingestion (DC3.5):** Keep raw `retailer_category`. Map it to canonical `categories.id` with a reviewed, versioned rule table. Unmapped values stay `NULL` and keep raw text. Do not force a wrong category.
- **Generation requests:** Load canonical values from server preferences. Validate again before use. Do not trust request-body categories.
- **Frontend:** Use the backend option list. Keep UI labels separate from slugs.
- **Category seed migration:** Add canonical rows `meat-seafood`, `dairy-eggs`, `frozen-foods`, `household-essentials`, `personal-care`, and `seasonal-holiday`. Map any existing references, then deactivate legacy alias rows `meat`, `seafood`, `dairy`, `frozen`, and `holiday`. Do not delete rows that are still referenced.

**Why keep the frontend grouping instead of expanding to separate `meat` and `seafood` rows?** It keeps all ten existing browser preference IDs valid, avoids one-to-many expansion during preference import, and matches the current product interest model. The database has no production catalog data, so seed reconciliation is low risk.

### 2.4 D4 — Server-side preferences and browser-data transition

**Decision:** For authenticated users, the server is the source of truth for:

- selected supported retailers (`user_selected_retailers`);
- selected canonical categories (`user_selected_categories`);
- product interests (new `user_product_interests`);
- one selected location per selected retailer (new `user_selected_locations`);
- a small initialization/timestamp record so the server can distinguish "never initialized" from "intentionally empty or reset" (new `user_preference_state` or an approved equivalent field).

**Schema proposal (design only, not created here):**

| Table | Key fields | Rules |
| --- | --- | --- |
| `user_product_interests` | `id`, `user_id`, `label`, `normalized_label`, `category_id`, timestamps | Owner-scoped; canonical category; max 24 entries; label max 48 characters; unique per user after trimming, case-folding, and category validation. |
| `user_selected_locations` | `user_id`, `retailer_id`, `location_id`, timestamps | PK `(user_id, retailer_id)` gives one location per retailer. Composite FK ensures the location belongs to the retailer. User and location cascade/restrict rules follow DC3.2. |
| `user_preference_state` | `user_id` PK, `preferences_initialized_at`, `updated_at` | Set when the user first saves or explicitly imports preferences. A reset is still initialized and must not trigger automatic browser import. |

**Server API contract (later implementation):**

- `GET /api/preferences` returns the authenticated user's normalized preferences, selected locations, and initialization state.
- `PUT /api/preferences` replaces the complete preference set in one database transaction. It validates canonical categories, in-scope retailers, active authorized locations, interest limits, and at least one retailer/category for generation readiness. Each selected retailer needs a selected location. The entire replacement either commits or rolls back: a location or validation error for one retailer saves nothing and changes no existing rows for any retailer. This is not a partial patch or per-retailer save. Support an `Idempotency-Key`.
- `POST /api/preferences/import` (or an explicit mode on `PUT`) imports validated browser data only after user confirmation. It is atomic and idempotent. The entire import either commits or rolls back; no partial retailer/location set is saved. On failure, existing server preferences and the client browser data stay unchanged.
- `POST /api/deal-generation/requests` loads preferences and selected locations from the server. It does not accept a preference or location snapshot as authority. It stores a normalized `preferences_snapshot` on the request for traceability and ranking stability.

**Browser-data transition rules:**

1. **On register or sign-in:** Fetch server preferences. Do not write browser localStorage into server tables automatically.
2. **Server never initialized and browser data exists:** Show an explicit migration preview. Show mapped canonical values, retained supported retailers, rejected values (for example Walmart/Target), and required location selection. Import only after the user confirms.
3. **Server already initialized:** Server wins. Browser data is not imported. If browser values differ, offer an explicit "replace with browser data" action with preview and confirmation. Never silently overwrite server values, including an intentional reset or empty selection.
4. **Validation:** Server maps canonical aliases, validates retailer scope and locations, rejects unknown categories/interests, deduplicates normalized interests, and reports field errors. Do not silently drop values during the server write. Unsupported Walmart/Target entries are shown as "not imported" and removed by user confirmation before the import call; the server rejects them if sent.
5. **Location:** Browser demo preferences have no location. Import cannot create a valid generation-ready preference without one explicit active authorized location per retained retailer. The preview requires the user to choose a location or remove the retailer. No default is assigned.
6. **Duplicate imports:** The unique constraints plus `Idempotency-Key` and replace semantics make retries safe. A repeated import does not duplicate retailers, categories, interests, or locations.
7. **Failure and retry:** The server applies the import in one transaction. A failure saves nothing. The client keeps browser data and shows retry. It does not delete local data until the server returns success. No partial silent writes.
8. **After successful import:** Mark the migration complete. Stop writing authenticated preference changes to localStorage. Optionally remove the legacy browser preference key after showing success; keep it only if the user declines import.
9. **Legacy demo saved collections are separate.** They reference demo fixtures and are not valid catalog snapshots. Do not upload, convert, or merge them into `generated_collections` or Saved Collections. Do not promise preservation. Until an explicit owner decision, keep them local and separate with a notice, or let the user delete them locally. This is not migration of preferences.

**Rationale:** Server preferences survive devices, provide one authority for API validation, and prevent stale browser data from changing account behavior. Explicit import meets the requirement to avoid silent overwrite.

### 2.5 D5 — Collection-run coordination

**Current implementation evidence:** `catalog_collection_runs` has a partial unique index `catalog_collection_runs_one_active_per_retailer` on `(retailer_id) WHERE status IN ('queued','running')`. Helpers in `src/db/collection-runs.js` claim, reclaim, heartbeat, and claim-or-reclaim by `retailerId`. They have no source or location fields, no attempt fencing in heartbeat, no terminal helper, and no permission enforcement function. Inngest is not installed.

**Decision:** V1 coordination scope is **per retailer**.

- The existing partial unique index remains on `(retailer_id) WHERE status IN ('queued','running')`. Do not replace it with a source-scoped index in V1.
- Every run records exactly one `source_id` and `authorization_id`. The source must belong to the run retailer and cover all run locations.
- A run may cover one or more explicit locations in `catalog_collection_run_locations`.
- A retailer may have multiple approved sources in the registry. Only one source can be active in a run. The API/worker chooses one eligible source deterministically by approved priority for the requested retailer and location set. Never mix sources in one run.
- Multiple sources for one retailer are serialized by the retailer-level active-run lock. No two runs for the same retailer can be active at the same time, even with different sources or different locations.
- Source conflict policy is recorded per run. If source priority changes, the next run uses the new eligible source; it does not run in parallel with an active run.
- **Attaching to an active retailer run:**
  - Active run covers the user's selected location → attach and set `waiting_for_collection`.
  - Active run is `queued` and does not cover the location → in the same transaction, lock the run row (`SELECT ... FOR UPDATE` or equivalent serializable lock), recheck that it is still `queued`, verify the run source authorization covers the location and the source can serve it, add the location through the restricted run function, then attach. Never change the run source. The claim transaction must take the same run row lock before it changes `queued` to `running`. This serializes location extension against claim: either the extension commits before the worker claims, or the worker claims first and the request sees `running` and applies the `collection_busy_other_location` branch. The worker reloads the run and its complete location set under the claim lock.
  - Active run is `running` and does not cover the location → do not mix locations and do not create a second run. Mark that branch `unavailable` with `collection_busy_other_location` and a retry message. The user can retry after the run reaches a terminal state.
  - Active run has an expired lease → attach to the run and emit a deterministic redrive event; do not start a second run.
- **No scheduled reaper.** A queued/running orphan remains until the next on-demand request or operator action, as in DC3.6.

**Required helper and DB changes (all in one coordinated milestone):**

| Area | Final V1 requirement |
| --- | --- |
| Schema | Add `source_id`, `authorization_id`, `source_type_snapshot`, `error_code`, `next_attempt_at`; add run-location table; keep existing status/timestamp/lease/count checks and `trigger = 'on_demand'`. |
| Active uniqueness | Keep `catalog_collection_runs_one_active_per_retailer` on `(retailer_id)`. Do not create source-scoped active uniqueness. Keep `(status, lease_expires_at)`, `(source_id, finished_at DESC)`, and other indexes. |
| Claim queued | Keep retailer scope: `claimQueuedCollectionRun(db, { retailerId, runId?, leaseDurationMs, now })`. In one transaction, lock the target run row (`SELECT ... FOR UPDATE` or equivalent) before checking `status = 'queued'`, then update it to `running`, set claim timestamps/lease, and return the new `attempt_count`. The same row lock serializes claim against queued-run location additions. Reload the run's location set after the claim in the same transaction so the worker never starts with a stale location list. |
| Reclaim expired | Keep retailer scope: `reclaimExpiredCollectionRun(db, { retailerId, runId, leaseDurationMs, now })`. Require matching retailer, run, `running`, and `lease_expires_at <= now`; increment `attempt_count`; renew heartbeat/lease; return the new attempt. Never reclaim an unexpired lease. |
| Combined helper | `claimOrReclaimCollectionRun` tries queued claim then expired reclaim in one transaction, scoped by retailer and run. The event worker must pass `runId` so it cannot claim a different active run. |
| Heartbeat | `heartbeatCollectionRun(db, { runId, attemptCount, leaseDurationMs, now })`: update only where `id`, `status = 'running'`, `attempt_count = expected`, and `lease_expires_at > now`. Zero rows means the worker lost the lease and must stop. |
| Finish | Add `finishCollectionRun(db, { runId, attemptCount, status, errorCode, errorSummary, counts, now })`: conditional on `running` and matching attempt; set terminal status, finished time, safe errors, counts. Zero rows means stale worker; stop. |
| Catalog write fence | Every accepted catalog write transaction verifies the run is `running`, lease is unexpired, and `attempt_count` equals the worker attempt. Use the same run row with a conditional update or row lock; no second lock. |
| Run creation and location coverage (restricted function) | Use a restricted database function, not a `BEFORE INSERT` trigger. A normal before-insert trigger on `catalog_collection_runs` cannot see child `catalog_collection_run_locations` rows because those rows are inserted after the parent. One `SECURITY DEFINER` function (fixed `search_path`) creates the run and all its location rows together, then validates the complete set before commit: `source_id` enabled; `authorization_id` is the current approved authorization for that source/retailer; authorization covers the source type; effective date reached; not expired; review not overdue; at least one location; and every location is covered by `source_authorization_locations`. Revoke direct `INSERT`/`UPDATE`/`DELETE` on runs and run locations from the runtime role; grant only `EXECUTE` on the function. Queued-run location additions use a second restricted function (or the same API) that locks the parent run `FOR UPDATE`, requires `status = 'queued'`, and verifies the source authorization covers each added location. Application gate runs first; the restricted function is the final guard. |
| Worker check | Worker reloads the run and checks `source_id`, `authorization_id`, retailer, and run locations before each durable step. The worker never switches source mid-run. |
| Inngest concurrency | Use concurrency key `collection:<retailerId>` with limit 1 as a second guard, not as the correctness lock. Event payload may include `runId`, `retailerId`, `sourceId`, and location IDs. |
| Event IDs | Initial event ID is deterministic per run. Recovery uses a new deterministic ID that includes the observed expired lease/attempt so event deduplication does not suppress redrive. |

**Why per retailer instead of per source?** It matches the implemented index and helper model. It prevents duplicate or conflicting active work for one retailer across multiple sources and locations without a new conflict-locking model. Per-source concurrency can be considered only after source scopes are proven disjoint, a source precedence policy is approved, and a migration for uniqueness, helpers, database functions, and Inngest keys is designed. It is not V1.

### 2.6 D6 — Permission enforcement

**Decision:** DC3.3's permission gate is the authoritative server-side boundary. Every backend path calls one action-based `authorize(...)` check and fails closed. Database enforcement is required for run creation and location coverage, and for write transactions. UI state, robots rules, public pages, HTTP success, or technical accessibility never grant permission.

**Required checks before each operation:**

| Operation | Required authorization checks | If blocked |
| --- | --- | --- |
| Source discovery and retrieval | Active/enabled source; current approved authorization version for source and retailer; permitted source type/method; effective date reached; not expired; review not overdue; location in `source_authorization_locations`; `retrieval_allowed`; `on_demand_allowed` or `automated_retrieval_allowed` for the trigger; adapter/endpoint on allowlist. | No run creation, no network call, no adapter substitution. Branch `unavailable` / `permission_required` eventually; failed attempt may be recorded on run/request without raw content. |
| AI/OCR processing | `ocr_allowed` for OCR; `rendering_allowed` and `text_extraction_allowed` for those steps; `ai_processing_allowed`; exact approved processor/model in `allowed_ai_processors`; production model approval; current authorization version. | Stop that step. No paid fallback, no alternate model, no hidden OCR/provider substitution. Mark run partial/failed only for affected scope. |
| Raw artifact, page, candidate, and normalized-data storage | `temporary_storage_allowed` for temporary processing; `raw_storage_allowed` + `raw_retention_hours` for raw bytes; page image retention mode; `derived_storage_allowed` for candidates, listings, canonical links, and normalized catalog rows; location coverage; current authorization version. | No storage or persistence. Delete temporary data according to run policy. Accepted prior pages may remain only under valid permission. |
| Price-history recording | `price_history_allowed`; `price_history_retention_days`; current authorization; valid location, listing, promotion, and run provenance. | No observation or promotion history insert. If history is required for the selected storage profile, the source cannot be enabled/run under that profile. |
| Promotion publication and eligibility | Current approved authorization at publication/read; source enabled; location covered; `derived_storage_allowed` for stored catalog; display/comparison flags as applicable; accepted validation and current validity window. | Do not publish, update current offers, compare, or expose. Hidden rows keep provenance for allowed diagnostics/history only. |
| User-facing display, comparison, and saved snapshots | Current approved authorization on every read query/API; active source; location covered; `commercial_display_allowed` (and `public_display_allowed` only for signed-out views, if any); `cross_retailer_comparison_allowed` for comparison; `saved_snapshot_allowed` at save and at read; `image_display_allowed`/hotlink/cache flags; `conditions_text_allowed`; attribution/disclaimer text. | Hide the source or affected location/action. Comparison excludes it. Save excludes it with a warning. Do not show unlabeled restricted content. |

**Common checks:** source identity, retailer, location(s), authorization version, permitted activities, effective date, expiry date, review due date, and current source status.

**Permission lifecycle behavior:**

| State change | In-flight work | Current display and comparison | Stored data and history | Saved snapshots |
| --- | --- | --- | --- | --- |
| **Suspended** | Disable/cancel queued/running work; worker stops at next gate/durable step and write fence. | Hide affected source/location immediately at read time. | Keep only as allowed by suspension terms; apply DC3.3 removal/redaction profile. | Hide or remove per profile; no new snapshots. |
| **Expired or review overdue** | Time gate blocks immediately without waiting for a job. No new runs; active runs stop at next gate. | Hide affected source/location immediately. | Preserve only if agreement permits; otherwise remove/redact. | Apply removal/hide rule at read. |
| **Revoked** | Stop at next gate/write; cancel/stop active runs; no adapter, model, or catalog writes. | Hide immediately. | Apply DC3.3 takedown/removal/redaction rules; preserve audit/provenance only as required and permitted. | Remove/redact or hide per agreement and owner policy. |
| **Narrowed by a new version** | New version replaces old immediately. Existing run is not permission to continue. Stop activities/locations no longer covered at next gate/write. | Use only the new scope; hide removed locations/uses immediately. | No grandfathering. Keep/remove stored data according to new scope and removal profile. | Recheck against current scope; remove/redact affected fields or hide. |
| **Permission renewed** | New approval version required; operator enables/reviews; no automatic reuse of old version. | Allowed only after new gate passes and data freshness/publication rules pass. | Old provenance remains tied to old authorization. | Recheck before display. |

**No scheduled enforcement dependency:** Expiry, review due dates, and current version checks happen at request, write, and read time. Operator suspension/revocation actions block immediately. A scheduled job may not be required for correctness.

**Public availability is not permission:** A public flyer, public API response, robots allowance, open web page, or lack of login challenge does not authorize retrieval, AI processing, storage, display, comparison, or snapshot use. Default is deny.

---

## 3. Evidence from the current repository and existing architecture

The review used the actual repository files. Proposed DC3 tables and workflows are not treated as implemented.

| Area | Current repository evidence | Gap against final design |
| --- | --- | --- |
| Project scope | `AGENTS.md` lists initial retailers as Mariano's, Garden Fresh, Walmart, and Target; deferred features mention "initial four". No Jewel-Osco. | Conflicts with D1. Update to Mariano's, Garden Fresh Market, Jewel-Osco and initial three; note Sam's exclusion and out-of-scope retailers. |
| Retailer seed | `drizzle/0001_reference_and_preferences.sql` and `src/db/schema/reference.js` seed `marianos`, `garden-fresh`, `walmart`, `target`. No `jewel-osco`. | Seed cleanup is not implemented. |
| Category seed | Same reference seed: `produce`, `dairy`, `meat`, `seafood`, `bakery`, `pantry`, `frozen`, `beverages`, `snacks`, `holiday`. | Missing canonical `meat-seafood`, `dairy-eggs`, `frozen-foods`, `household-essentials`, `personal-care`, `seasonal-holiday`; legacy aliases need mapping. |
| Frontend retailers | `src/preferences/preferencesData.js` `RETAILER_OPTIONS` has `marianos`, `garden-fresh`, `walmart`, `target`. | Missing Jewel-Osco; has out-of-scope Walmart/Target; hard-coded frontend list. |
| Frontend categories and prefs | `src/preferences/preferencesData.js` has ten category IDs listed in D3. `preferencesService.js` uses localStorage key `grocery-bunny.preferences.v1`; shape includes `selectedRetailers`, `selectedCategories`, `productInterests`. `usePreferences.js` reads/writes browser storage. `PreferencesPage.jsx` has no location UI. | No server preference source; no location selection; legacy localStorage import not implemented. |
| Demo generation | `src/deals/dealGenerationService.js` uses local `fixtureDeals.js`, simulated steps, and browser prefs. No network request. `demoCollectionStore.js` uses sessionStorage. | Not connected to server preferences, generation API, or catalog. |
| Demo saved collections | `src/collections/savedCollectionsService.js` stores saved collections in localStorage. | Separate from account saved collections and not valid catalog snapshots. |
| Ranking and pricing | `src/deals/ranking.js` uses relevance 0.60, savings 0.25, price 0.15. `dealPricing.js` treats missing/unreliable regular price as no reliable savings. `dealCollection.js` filters deals. | Existing demo logic matches baseline weights but is not server-side; snapshot ranking storage is missing. |
| Existing preference tables | Database has `user_selected_retailers` and `user_selected_categories`; `user_profiles`; no product-interest, selected-location, or preference-state table. | D4 adds required schema in a later migration; no schema change here. |
| Location/source/permission schema | Database migrations `0000`–`0008` exist. No `retailer_locations`, `retailer_sources`, `source_authorizations`, `source_authorization_locations`, run-location, artifact, page, extraction-attempt, or candidate tables from DC3.2–DC3.4. | Proposed architecture is not implemented. |
| Collection-run table | `catalog_collection_runs` exists in `src/db/schema/collections.js` and migrations `0003`, `0007`. Partial unique index is `(retailer_id) WHERE status IN ('queued','running')`. Status/timestamp checks and running-lease checks exist. No `source_id`, `authorization_id`, location link, or permission enforcement function. | Keep retailer uniqueness; add columns, run locations, and restricted permission function in a later migration. |
| Lease helpers | `src/db/collection-runs.js` has `claimQueuedCollectionRun`, `reclaimExpiredCollectionRun`, `heartbeatCollectionRun`, and `claimOrReclaimCollectionRun`, all scoped by `retailerId`. Lease default is 5 minutes. Reclaim increments `attempt_count`; heartbeat does not check attempt; no finish helper; no catalog write fence. | Add attempt fencing, run ID scoping, finish helper, source/location checks; do not migrate to source-scoped helpers in V1. |
| API and runtime | No generation/collection API routes exist in the reviewed code. `package.json` does not include Inngest. Approved stack names Inngest, Vercel Node functions, Neon, Drizzle, Better Auth, React/Vite. | Workflow and API implementation remain future work. |
| Architecture document status | DC3.1/DC3.2 contain early open location and source-run assumptions. DC3.3 permission matrix is authoritative for rights. DC3.4/DC3.5 retailer scope is correct; DC3.4 also had an early default-store assumption. DC3.6 proposed source-scoped runs. DC3.7 lists retailer/category/preference/location mismatches as open. | This review updates those documents to the final V1 decisions and cross-references where needed. |

**Existing data risk:** The repository shows no production catalog collection. Current seed rows and dev data must be checked before a later migration. Do not invent a default store or a fake source for existing rows.

---

## 4. Cross-document inconsistencies and resolutions

| # | Inconsistency found | Documents affected | Resolution | Document action |
| --- | --- | --- | --- | --- |
| 1 | Retailer list mismatch: Walmart/Target and no Jewel-Osco in `AGENTS.md`, frontend, seed; DC3.4/DC3.5 already use Mariano's, Garden Fresh, Jewel-Osco. | `AGENTS.md`, DC3.1, DC3.2, DC3.7 | Apply D1 everywhere. Walmart/Target become out of scope; Jewel-Osco is added. Sam's excluded. | Update `AGENTS.md` scope lines and open questions in DC3.1/DC3.2/DC3.7; DC3.3–DC3.5 remain aligned. |
| 2 | Location fallback: DC3.2 and DC3.4 propose a default store per retailer; DC3.6 and DC3.7 allow "default active location" when no user choice exists; DC3.1 leaves location open. | DC3.1, DC3.2, DC3.4, DC3.6, DC3.7 | Apply D2: one explicitly selected location per retailer, no default fallback. Missing/invalid location blocks generation with safe codes. | Update open location text in DC3.1/DC3.2/DC3.4; rewrite DC3.6/DC3.7 location rules. |
| 3 | Category IDs differ: frontend combined categories and household/personal care; database has separate `meat`/`seafood` and `holiday`. | DC3.2, DC3.5, DC3.7 | Apply D3 canonical vocabulary and mapping table. Update seed/catalog mapping later. | Update DC3.5 category section and DC3.7 open decision. DC3.2 references canonical categories via DC3.8. |
| 4 | Preference authority: DC3.7 lets generation accept a client preference/location snapshot because no full server store exists; DC3.2 proposed no new store-preference table and one default store. | DC3.2, DC3.7 | Apply D4: server-side preferences and selected locations are authoritative. Generation reads server state. Legacy browser prefs require explicit confirmed import. Demo saved collections are separate. | Update DC3.2 preference/schema notes and DC3.7 request contract, scope, tests, open decisions. |
| 5 | Active-run scope: DC3.2/DC3.6 propose `UNIQUE (source_id)` and source-scoped helpers; actual index/helpers are retailer-scoped. DC3.7 says two sources for one retailer can run separately. | DC3.2, DC3.6, DC3.7 | Apply D5: one active run per retailer, one source per run, location set, source serialization, attempt fencing. Keep retailer partial unique index and retailer-scoped helpers. | Update DC3.2 run indexes/functions/migration notes; rewrite DC3.6 section 5 and event/run text; update DC3.7 tests/rules. |
| 6 | Permission boundary repeated but not consistently named as final across extraction, workflow, storage, history, publication, and display. | DC3.3–DC3.7 | Apply D6: DC3.3 gate is authoritative; add the action matrix and lifecycle behavior in DC3.8; reference it from later docs. | Add cross-reference in DC3.3 and align DC3.6/DC3.7 wording; no duplicate full matrix in every document. |
| 7 | Preview vs saved snapshot and ranking storage gap: actual `generated_collections` lacks saved state; `generated_collection_items` lacks ranking storage. | DC3.2, DC3.7 | Keep as an owner/schema approval item, not silently assumed implemented. The V1 design needs a saved/preview discriminator and versioned ranking/comparison storage in the snapshot milestone. | Remains in section 5; DC3.7 open decision kept. |
| 8 | Location and store-only offer handling in DC3.1/DC3.5/DC3.7 could be read as one store per retailer default, while DC3.2 allows multi-location runs. | DC3.1, DC3.2, DC3.5, DC3.7 | Distinguish user location selection from a run's location set. One user-selected location per retailer per request; a shared run may include multiple authorized locations for that retailer. | Clarified in D2/D5 and cross-referenced in DC3.6/DC3.7. |
| 9 | "One default active location" wording in DC3.2 assumptions/migration open decisions, DC3.4 location handling/open decisions, and DC3.1 next steps conflicts with explicit selection. | DC3.2, DC3.4, DC3.1 | Replace with explicit selected location; no default fallback. | Update open questions, location handling, and migration plan wording. |
| 10 | Source priority/conflict policy is open in DC3.2 while DC3.7 assumes multi-source parallel runs. | DC3.2, DC3.6, DC3.7 | V1 serializes all sources per retailer. Source selection uses approved priority; source conflicts are resolved before display, never by duplicate concurrent runs. Detailed conflict precedence remains an implementation/owner detail. | Update DC3.2/DC3.6/DC3.7 text; list conflict precedence if still needed in section 5. |

---

## 5. Remaining owner decisions

These items are not fixed by existing requirements or cannot be implemented safely without an owner decision. They do not reopen D1–D6.

| # | Decision needed | Why it remains open | Proposed default / recommendation | Blocks |
| --- | --- | --- | --- | --- |
| 1 | Approve the schema migration milestone and snapshot fields: `saved_at`/state, ranking/comparison storage, preference-state table, location/source/authorization tables. | Schema changes need owner approval. No schema or migration was made in DC3.8. | Add nullable `saved_at`/state to `generated_collections`; store versioned ranking/comparison in dedicated JSONB or versioned snapshot metadata. Approve one option before migration. | All implementation stages that write server state. |
| 2 | Stale fallback UX: withhold a stale-only retailer (`unavailable`/`stale_data`) or show labeled stale items without verified savings. | User-facing trust/product decision. | Withhold from verified generation by default; preserve stale data for permitted history/labeled reads. | Generation workflow/UI finalization tests. |
| 3 | Prohibited and age-restricted item policy: alcohol, tobacco, and other non-grocery or restricted items. | Requires policy/legal review. | Exclude in V1 and return `prohibited_item`; never display restricted items. | Normalization/publication filters. |
| 4 | Snapshot and history takedown duties on permission revocation/narrowing, including backups. | Depends on actual retailer agreements and legal review. | Hide immediately at read time; remove/redact per agreement; preserve minimal audit only as allowed. | Permission removal implementation and live launch. |
| 5 | Exact TTLs, retry/timeout/budget values, cache policy, and model/provider approval. | Operational values and AI provider approval are not set. | Use DC3.6 proposals only after approval; no paid fallback. | Collection workflow production configuration. |
| 6 | Final supported store list for each retailer (which locations are in V1) and source priority per approved source. | Depends on retailer authorization and owner launch plan. | Start with only explicitly approved locations; no guessed stores; serialize sources per retailer. | Enabling any real source. |
| 7 | Legacy demo saved collections UX: keep in a separate legacy view, export, or delete after notice. | Product/privacy choice; not required to migrate. | Keep local and separate with a clear notice; offer local delete. Never merge into account collections. | Frontend replacement cleanup. |
| 8 | Ranking final policy confirmation (baseline weights and missing-price behavior) and comparison tie/flag display. | DC3.7 states baseline/proposed policy; owner approval is still useful before launch contract tests. | Keep 0.60/0.25/0.15 and missing-price exclusion until real permitted data validates. | Final ranking/comparison acceptance. |
| 9 | API operational details: rate limits, request cap, same-origin/CSRF/CORS, polling limits, idempotency conflict handling, provenance exposure. | Implementation/operations choices without a fixed requirement. | Use DC3.7 proposals; same-key/different-body returns 409; expose only safe attribution/provenance. | API implementation/security review. |

External blockers are separate from owner decisions: no written retailer permission, no approved data-access/source contract, no approved production AI/OCR model, and no approved production storage/retention arrangement. Those cannot be decided by engineering alone.

---

## 6. Dependency-ordered implementation roadmap

Each milestone is design-only here. Do not start implementation until the owner approves that milestone. A retailer authorization gate is marked explicitly.

| Milestone | Depends on | Retailer authorization needed? | Work and exit criteria |
| --- | --- | --- | --- |
| **M0 — Decision baseline** | This review | No | Finalize D1–D6, update docs, obtain owner sign-off. Exit: no open conflict in scope/location/category/preferences/run/permission decisions. |
| **M1 — Reference and schema contract** | M0; owner approval of schema proposal | No | Prepare Drizzle migration proposal for canonical categories, retailer seed cleanup, location/source/authorization tables, preference tables, run-location/source fields, restricted permission functions, snapshot fields. Review generated SQL. Exit: approved migration diff; no live enablement. |
| **M2 — Canonical reference cleanup** | M1; owner approval | No | Add canonical category rows, deactivate legacy aliases, add Jewel-Osco, deactivate Walmart/Target, seed disabled/pending sources only. Exit: reference tests pass; no active source. |
| **M3 — Permission gate** | M1; M2 | No | Implement one server authorization module and restricted DB run/location creation functions with default-deny tests. No adapter enablement. Exit: every action path fails closed; direct table inserts are denied; no bypass path. |
| **M4 — Server preferences and browser transition** | M1; owner approval of schema/API | No | Add `GET/PUT /api/preferences`, explicit import endpoint, selected-location validation, canonical category mapping, conflict rules, idempotency, and frontend preference UI. Exit: server authority tests and browser import tests pass with synthetic users. |
| **M5 — Retailer collection-run coordination** | M1; M3; owner approval | No | Keep retailer partial unique index; add source/authorization/location fields; implement retailer-scoped claim/reclaim/heartbeat/finish with attempt fencing, catalog write fence, queued-run location addition with row locking, and Inngest concurrency key `collection:<retailerId>`. Use synthetic workers. Exit: concurrency/lease/permission-function tests pass. |
| **M6 — Collection and extraction workflow (synthetic)** | M3; M5; approved model/dependency plan if any model path is exercised | No live permission; only approved synthetic/local test doubles | Add Inngest workflow, adapter interface, stage gates for retrieval/processing/storage/history, failure isolation, and redrive. No real retailer or provider call. Exit: fixture workflows pass; no raw live data. |
| **M7 — Validation, catalog writes, and source precedence** | M2; M6; M3 | No | Add normalization/category mapping, candidate/observation/promotion writes under write fence, source conflict handling, and catalog read gate. Use synthetic catalog data. Exit: validation/provenance/permission tests pass. |
| **M8 — Generation, ranking, comparison, snapshots, frontend integration (synthetic)** | M4; M7; M3; owner approval of snapshot schema | No | Replace demo generation with server requests, server prefs/locations, freshness checks, retailer-run attach rules, ranking/comparison, preview/save snapshots, and permission-aware display. Use synthetic catalog. Exit: API/frontend/ranking/snapshot tests pass; demo fixtures not shown as real. |
| **M9 — Source onboarding and staging** | M3; M6; M7; **written retailer permission and approved data access**; approved store list; legal/retention approval; approved production model/OCR if used | **Yes — required** | Add the specific permitted adapter/source, enable authorization only for approved source/version/locations, run staging collection with real data under retention controls. Exit: permission evidence and source tests verified; no unauthorized location/activity. |
| **M10 — Production launch** | M8; M9; all owner decisions needed for launch; approved removal/takedown procedure | **Yes — required** | Enable reviewed source authorizations, display/comparison/snapshot rights, monitoring, and operator revocation path. Exit: launch checklist and revocation drill pass. |

**Gate rule:** M0–M8 can proceed without retailer permission only with synthetic/local fixtures and no real retailer/provider requests. M9–M10 must not start until written permission and approved data access exist for that exact retailer, source, location, activity, and date window. A permission for one retailer never enables another.

---

## 7. Migration and compatibility considerations

### 7.1 Sequence and safety rules

- No migration is applied or generated by DC3.8.
- Review generated SQL before use. Use a local database or development branch first. Do not use `drizzle-kit push` for production.
- Because no production source is authorized and no live catalog collection exists, the target migration can add required columns before catalog data exists. Check dev/staging rows first.
- Do not create fake historical locations, sources, authorizations, or regular prices for old rows. Archive or clean sample data under an approved rule.
- Enable no source by default. Seed sources as disabled/pending with all permission flags false.

### 7.2 Retailer and category reference data

- **Retailers:** Keep referenced old Walmart/Target rows inactive; remove them from active seed/options. Add Jewel-Osco as in-scope but without an active source until permission exists. Do not seed Sam's Club.
- **Categories:** Insert canonical rows. Map existing category FKs through the table in D3 before deactivating legacy aliases. If a legacy row has both `meat` and `seafood` references for a product, choose one canonical category by an explicit review rule; do not guess from title. Since no production catalog exists, the expected migration is a seed replacement, not a large data rewrite.
- **Mapping version:** Catalog normalization stores a mapping rule/version so later rule changes are auditable. Unmapped values stay `NULL` with raw category preserved.

### 7.3 Existing user preferences and browser data

- Existing `user_selected_retailers` and `user_selected_categories` rows need validation against D1/D3. Rows for Walmart/Target are out of scope. They stay unavailable and are not used for generation until the user updates preferences.
- New `user_selected_locations` is required before generation for each selected retailer. Existing users with no selected location receive `location_required`, not a default.
- Browser localStorage preference format is partly compatible because canonical category IDs keep the ten existing frontend IDs. The import path still maps/validates all values and drops nothing silently without preview confirmation.
- Browser preferences are never read as authoritative after sign-in. Server state wins after initialization.
- Demo saved collections in localStorage remain separate legacy demo data. There is no server migration, no promise of preservation, and no automatic conversion to account Saved Collections.

### 7.4 Collection-run migration

- Keep the existing partial unique index `(retailer_id) WHERE status IN ('queued','running')`. Do not migrate to source-scoped uniqueness.
- Add `source_id`, `authorization_id`, `source_type_snapshot`, `error_code`, and `next_attempt_at`; add `catalog_collection_run_locations`; add the restricted run-creation and queued-location functions, revoke direct inserts on both tables from the runtime role, and add the run-location coverage check.
- Deploy the schema, restricted permission/run functions, table privilege revocations, and helper/worker code together. A helper using one scope while the index uses another creates false conflicts or races and is not a valid steady state.
- Existing dev runs without source/authorization cannot become valid runs. Archive them as legacy diagnostics or mark them non-live. Do not invent authorization to satisfy NOT NULL constraints.
- Keep statuses, timestamp checks, lease rules from migration 0007, and `trigger = 'on_demand'`. Add the finish helper and attempt fencing in the same release as worker changes.
- Inngest concurrency key remains a guard: `collection:<retailerId>`, limit 1. The database partial unique index and lease/attempt fence remain the correctness lock.

### 7.5 Location and snapshot compatibility

- Existing listing uniqueness `(retailer_id, source_key)` and external-ID uniqueness must gain `location_id` in the catalog migration. Do not merge listings across locations.
- Existing rows with no production data need no backfill. If sample rows exist, do not assign a default location; archive or delete under an approved cleanup rule.
- Saved snapshots remain immutable for allowed content after permission removal. Applying a removal/redaction policy must not silently re-neuter unrelated items. Snapshot read paths must still call the permission gate.
- Adding saved/preview state and ranking storage requires an owner-approved snapshot schema change. Do not infer saved state from existing rows.

### 7.6 Permission removal and append-only history

Removing or redacting stored data can conflict with append-only provenance and backups. Before live launch, agreements and owner policy must define which fields are hidden, deleted, or retained for audit, and how backups are handled. Read-time hiding is immediate; durable removal is an operator-approved action. Do not delete provenance that is required to prove what was collected and displayed.

### 7.7 API and frontend compatibility

- Replace demo-only browser data flow in stages. During transition, demo fixtures stay clearly marked demo and never fall back into a production response when no source is permitted.
- `/api/catalog/options` is the source for supported retailers, canonical categories, and locations.
- Generation request bodies no longer carry authoritative preference/location snapshots. Update the frontend to save preferences through `PUT /api/preferences` before generation.
- Error codes used for compatibility: `preferences_required`, `location_required`, `location_unavailable`, `location_requires_reselection`, `no_supported_location`, `permission_required`, `no_source`, `collection_busy_other_location`, `stale_data`. Keep user messages safe and stable.

---

## 8. Acceptance criteria and test requirements by milestone

No tests are implemented in DC3.8. These are required acceptance cases for later milestones. Use synthetic fixtures and local test doubles. No live retailer, provider, or production database calls.

| Milestone | Acceptance criteria | Required tests |
| --- | --- | --- |
| **M1/M2 Reference and schema** | Canonical categories exist; legacy aliases map correctly; Jewel-Osco exists; Walmart/Target inactive and not selectable; Sam's absent; all sources disabled; constraints, privileges, and restricted functions reject invalid data. | Seed/migration tests; category mapping table; no duplicate slug; legacy FK mapping; out-of-scope retailer rejection; disabled source cannot run. |
| **M3 Permission gate** | Every listed action fails closed by default; wrong location, wrong retailer, expired, not-yet-effective, review-overdue, revoked, suspended, narrowed, or missing activity fails; restricted DB function rejects unauthorized run creation, uncovered location, empty location set, and direct table insertion. | Matrix tests for every action; default-deny tests; expiry boundary; version mismatch; suspended/revoked/narrowed; no adapter/model call on denial; public/robots accessibility does not grant. |
| **M4 Preferences** | Server prefs/locations validate canonical categories, scope, one location per retailer; unknown values rejected; every save/import is all-or-nothing across all retailers; server wins when initialized; reset is not auto-imported; demo collections stay separate. | Register/sign-in with/without browser data; unsupported Walmart/Target; missing location for one retailer rolls back the whole save and leaves no other retailer rows changed; location inactive; validation error after some valid fields rolls back all changes; duplicate import; concurrent import; network failure rollback; retry with same key; server-wins conflict; reset; no demo collection upload. |
| **M5 Run coordination** | One active run per retailer; no concurrent source runs for one retailer; run has one source and explicit locations; queued run location addition allowed only when source covers it and runs under a row lock; worker claim cannot start before a concurrent location extension commits or finishes; running covered-location attach works; uncovered location returns `collection_busy_other_location`; attempt fencing blocks stale workers; Inngest key uses retailer. | Concurrent claim race; two sources same retailer race; claim vs reclaim; expired vs unexpired; stale heartbeat/finalize/write; queued vs running location attach; concurrent queued-location extension vs worker claim race; direct run/run-location insert rejected for runtime role; location outside authorization; restricted permission function; terminal timestamp; redrive dedupe. |
| **M6 Collection workflow** | Permission rechecked before retrieval, OCR/AI, storage, history; no silent model/provider fallback; failures isolated; partial results kept; no stale data shown as verified; no live calls in tests. | Synthetic adapter success/failure/429/timeout/cost stop; OCR/AI denial; raw retention denial; history denial; mid-run revocation; branch isolation; redrive; deadline; no secret/raw content in errors. |
| **M7 Validation and catalog** | Only accepted canonical candidates write; category mapping deterministic; source conflict does not create duplicate current offers; observations/promotions have provenance and location; write fence blocks stale worker; history permission enforced. | Field/date/price validation; unmapped category stays null; source priority/conflict; duplicate retry; write after lease loss; history denied; permission narrowing affects reads; listing uniqueness by location. |
| **M8 Generation and frontend** | Generation uses server prefs/locations and rejects missing locations; passes explicit locations to run coordination; ranking/comparison use only eligible offers at selected location; saved snapshot copies exact displayed fields, location, ranking, permission version, conditions; Save rechecks permission; legacy data not auto-merged. | Server-pref request; no client body authority; `location_required`/`location_unavailable`; fresh/stale/permission branches; one location per retailer; comparison confirmed matches only; ranking examples; preview/save idempotency; snapshot immutability; revocation before Save and before read; DealCard shape compatibility. |
| **M9 Source onboarding** | Written permission record exists for exact retailer, source, locations, activities, dates; authorization enabled only for approved scope; real staging data follows retention; public access not used as permission. | Permission record/version checks; allowed vs denied location/activity; staging retrieval only after enablement; retention limits; revocation drill; no cross-retailer flag copy. |
| **M10 Launch** | All enabled sources have approved authorization and store list; display/comparison/snapshot flags match; removal/takedown path tested; no live data from unauthorized source; operator runbook exists. | End-to-end synthetic-style staging checks with approved data; revocation/takedown; snapshot hide/redact; monitoring/alerting for blocked/expired; no stale-as-verified; launch checklist sign-off. |

---

## 9. Work separation

### 9.1 Work that can proceed without retailer permission

These tasks use synthetic data or local test doubles and must not contact a retailer or provider. They still need owner approval where a milestone requires it.

- Complete documentation reconciliation and obtain sign-off on D1–D6.
- Design and review schema/migration proposals for locations, sources, disabled authorizations, run locations, preferences, and snapshots.
- Clean reference seed data: canonical categories, Jewel-Osco addition, Walmart/Target deactivation, Sam's exclusion; keep all sources disabled.
- Build the server permission gate and restricted DB run/location functions; test default deny and direct-insert rejection with synthetic identities.
- Build server preference/location storage, APIs, validation, canonical mapping, and explicit browser import with synthetic accounts.
- Harden retailer-scoped collection-run helpers, attempt fencing, finish helper, catalog write fence, run locations, and Inngest concurrency key.
- Build collection/extraction workflow and synthetic adapters; exercise failure, lease, permission, and cost-stop behavior without live calls.
- Build normalization, catalog writes, ranking, comparison, snapshot APIs, and frontend integration against synthetic catalog data.
- Write unit/integration tests and staging fixtures for all above.

### 9.2 Work that requires written retailer permission or approved data access

Do not start these without written authorization for the exact retailer, source, location, activity, and dates. Do not test against live sources first.

- Discovering or retrieving real retailer data, including public flyers, partner feeds, APIs, or web pages.
- Rendering, OCR, AI processing, or model calls on real retailer content.
- Storing raw artifacts, page images, extracted candidates, or normalized data from real retailer content.
- Recording real price/offer history or promotions.
- Publishing, displaying, comparing, or snapshotting real retailer offers.
- Enabling a real source authorization in staging or production.
- Using real data for model evaluation or launch validation.

Public availability, robots rules, or technical accessibility never satisfy this gate. A retailer permission for one source/activity does not cover another.

### 9.3 Work that must wait for an owner decision

- Approve the schema migration milestone, including saved/preview state and ranking/comparison storage.
- Choose stale fallback display behavior.
- Set prohibited/age-restricted item policy.
- Approve revocation/narrowing retention, redaction, and backup handling.
- Approve TTLs, retry/timeout/budget values, production model/provider, storage, and retention configuration.
- Choose the supported store list and source priority for each retailer; this also depends on retailer permission.
- Decide legacy demo saved collections UX.
- Confirm final ranking/comparison policy and API operational details (rate limits, CSRF/CORS, idempotency conflict behavior, provenance exposure).

Until these decisions are made, implementation may use synthetic defaults for local tests only. Do not present these defaults as approved production behavior.

---

## 10. Files reviewed and documentation changes

**Repository and project files reviewed:** `AGENTS.md`; `src/preferences/preferencesData.js`, `preferencesService.js`, `usePreferences.js`; `src/components/PreferencesPage.jsx`; `src/deals/dealGenerationService.js`, `fixtureDeals.js`, `ranking.js`, `dealPricing.js`, `dealCollection.js`; `src/collections/savedCollectionsService.js`, `collectionSnapshot.js`; `src/db/schema/reference.js`, `collections.js`, `generation.js`, `users.js`, `catalog.js`; `src/db/collection-runs.js`; `package.json`; Drizzle migrations `0000`–`0008` including `0001`, `0003`, and `0007`.

**Architecture documents reviewed:** DC3.1–DC3.7 in `docs/architecture/`.

**Documentation updated for consistency:** `AGENTS.md` (retailer scope only); DC3.1, DC3.2, DC3.3, DC3.4, DC3.5, DC3.6, and DC3.7 (targeted cross-references and removal of conflicting defaults/source-scoped run statements). DC3.4 retailer scope already matched V1; its location default wording was corrected to explicit selection.

**No code, schema, migration, dependency, database, environment, deployment, or live change was made. No commit or push was made.**
