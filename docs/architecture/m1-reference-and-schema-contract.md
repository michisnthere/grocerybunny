# M1 — Reference and Schema Contract

**Status:** Design proposal for owner review. Design-only milestone. No schema file, migration, seed, database, application code, dependency, environment variable, or deployment configuration was changed. No migration was applied. No commit or push was made.

**Date:** 2027-01-01

**Authority:** DC3.8 is the decision baseline. This document turns DC3.8 D1–D6 and the DC3.2 model into a concrete M1 schema contract. Where DC3.8 and earlier drafts differ, DC3.8 wins.

**Scope:** Retailer/category reference data, locations, sources and versioned authorizations, collection runs, server-side preferences, catalog/extraction provenance, generated collection snapshots, database guards, migration order, data compatibility, rollback, and acceptance tests.

**Settled baseline used throughout:**

- D1: Mariano's, Garden Fresh Market, Jewel-Osco are the V1 retailers. Walmart and Target are inactive. Sam's Club is excluded.
- D2: One explicitly user-selected location per retailer. No default location.
- D3: Canonical categories are the ten frontend IDs plus `seasonal-holiday`, with the DC3.8 legacy mapping.
- D4: Server preferences and selected locations are authoritative. Browser import is explicit, confirmed, validated, atomic, and idempotent.
- D5: One active run per retailer. One source per run. A run has explicit locations. Retailer-scoped lock and helpers remain.
- D6: DC3.3's permission gate is authoritative. Database functions enforce run creation and complete location coverage.

---

## 1. Existing schema assessment

### 1.1 Repository facts inspected

- Drizzle schema files: `src/db/schema/auth.js`, `reference.js`, `users.js`, `catalog.js`, `collections.js`, `generation.js`, `lists.js`, `helpers.js`, `index.js`.
- Helpers: `src/db/client.js`, `src/db/seed.js`, `src/db/collection-runs.js`.
- Migrations `drizzle/0000_auth.sql` through `drizzle/0008_placeholder_domain_trailing_dot.sql`, and `drizzle/meta/_journal.json` (latest tag `0008_placeholder_domain_trailing_dot`).
- Tests that encode current expectations, such as `test/collections.test.js` (four retailers, ten categories), `test/collection-run-leases.test.js` (retailer-scoped leases), `test/history-and-catalog-protection.test.js`, `test/ownership-and-lists.test.js`, `test/auth-registration.test.js`.
- Architecture docs DC3.1–DC3.8, especially DC3.2 and DC3.8.

### 1.2 Current tables (21)

| Group | Tables | Current state |
| --- | --- | --- |
| Better Auth | `user`, `session`, `account`, `verification` | Migrations `0000`, plus `0008` profile handling for `user`. Better Auth owns these tables. Keep unchanged. |
| Reference and preferences | `retailers`, `categories`, `user_profiles`, `user_selected_retailers`, `user_selected_categories` | `retailers` seeded with Mariano's, Garden Fresh, Walmart, Target. No Jewel-Osco. `categories` seeded with `produce`, `dairy`, `meat`, `seafood`, `bakery`, `pantry`, `frozen`, `beverages`, `snacks`, `holiday`. Preferences are only retailer/category selections and `user_profiles` display settings. No product interests, selected locations, or preference-state table. |
| Catalog | `canonical_products`, `retailer_listings`, `product_match_candidates` | Listings are unique by `(retailer_id, source_key)` and `(retailer_id, external_id)` only. No location scope. No source-key version. |
| Collection and offers | `catalog_collection_runs`, `price_observations`, `promotions` | Runs have the retailer-scoped partial unique index `catalog_collection_runs_one_active_per_retailer`. Lease checks exist from `0007`. No source, authorization, location, or run-location tables. Observations/promotions have no location, source, artifact, page, attempt, or candidate provenance. History guard triggers are in `0007`. |
| Generation | `deal_generation_requests`, `deal_generation_request_retailers`, `generated_collections`, `generated_collection_items` | Request-retailer rows have no location/source/authorization. Collections have no preview/saved state or ranking/comparison metadata. Items copy display values but have no location, source, authorization, page, attribution, disclaimer, reliability, ranking, or comparison fields. Composite ownership FK exists from `0007`. |
| Lists | `grocery_lists`, `grocery_list_items` | Keep unchanged. Category references need canonical category mapping during the category migration. |

### 1.3 Current helpers and guards

- `src/db/collection-runs.js`:
  - `claimQueuedCollectionRun` and `reclaimExpiredCollectionRun` update by `retailer_id` in a transaction.
  - `claimOrReclaimCollectionRun` tries queued claim, then expired reclaim, in one transaction.
  - `heartbeatCollectionRun` updates by `runId`, `status = 'running'`, and unexpired lease. It does not check `attempt_count`.
  - There is no `finishCollectionRun`, no attempt parameter, no row lock before status change, no source/authorization/location check, and no catalog write fence.
- `0007_hardening.sql`:
  - Profile trigger on `user`.
  - Composite ownership FK from `generated_collections` to `deal_generation_requests`.
  - Running-lease check on runs.
  - History guards: `price_observations` rejects UPDATE and direct DELETE; `promotions` rejects direct DELETE and changes to price/terms, while allowing lifecycle updates.
  - These guards will need an explicit update when new nullable provenance FKs use `ON DELETE SET NULL`, because the FK action fires an UPDATE that the old guard would reject.
- `docs/database-foundation.md` notes role separation is recommended but not implemented. The current runtime URL may use an owner role. Direct-insert revocation is only a real boundary after a separate non-owner runtime role exists.

### 1.4 Gap summary against approved DC3

| Area | Gap |
| --- | --- |
| Reference data | Retailer scope wrong. Canonical category rows and mappings missing. |
| Locations | No `retailer_locations`; listings, observations, promotions, runs, requests, and snapshots are not location-scoped. |
| Sources/permissions | No source registry, versioned authorization, location scope, eligibility view, append-only audit events, or operator/runtime split. |
| Runs | No source/authorization/location fields; no complete-set validation; helpers lack attempt fencing and finish/write fences; no row-lock protocol for queued location additions. |
| Preferences | No product interests, selected locations, preference state, or atomic replacement/import contract. |
| Catalog/extraction | No artifacts, pages, attempts, candidates, provenance links, or per-location listing uniqueness. |
| Snapshots | No preview/saved split, saved snapshot guard, location/source/authorization provenance, ranking/comparison metadata, or immutability trigger. |
| Audit | DC3.3 requires `source_authorization_events`; it does not exist. |

---

## 2. Design rules and conventions

- Keep Better Auth tables and their ownership unchanged. Application tables reference `user.id`; do not duplicate auth tables.
- IDs are `uuid` with `gen_random_uuid()`. Times are `timestamptz`. Money is `numeric(12,2)`; unit prices use `numeric(12,4)`. Quantities are `numeric(10,3)`.
- Use `text NOT NULL` plus named `CHECK` constraints for statuses and types, not PostgreSQL enums.
- JSONB is limited to bounded metadata, evidence, warnings, ranking/comparison objects, and preference snapshots. Do not put permission flags or prices in JSONB.
- Add `created_at`/`updated_at` on application tables, following the existing `timestamps()` helper. Better Auth keeps its own convention.
- Keep the existing retailer partial unique index for active runs. Do not add source-scoped active-run uniqueness in V1.
- Every new run is created through one restricted function that validates the complete location set. Do not use a `BEFORE INSERT` trigger on `catalog_collection_runs`.
- All sources default disabled. No seed migration creates an approved authorization or enables a source.
- Do not invent locations, sources, authorizations, prices, or backfill data for old rows.
- Migrations are generated as reviewed SQL, applied with `DATABASE_URL_DIRECT` after approval (`npm run db:migrate`). Do not use `drizzle-kit push`.

---

## 3. Reference data contract

### 3.1 Retailers

Keep the existing `retailers` columns and checks. No new columns.

| Change | Contract |
| --- | --- |
| In-scope rows | `marianos` (Mariano's), `garden-fresh` (set display name to `Garden Fresh Market`), `jewel-osco` (Jewel-Osco; insert if absent). |
| Out-of-scope rows | Set `walmart` and `target` to `is_active = false`. Keep rows for historical references. Remove them from active options in a later code/seed milestone. |
| Excluded | Do not insert `sams-club` or any Sam's Club row. |
| Seed behavior | Migration `0009` updates existing rows and inserts Jewel-Osco with `ON CONFLICT (slug) DO NOTHING`/targeted update. `src/db/schema/reference.js` and `src/db/seed.js` are updated later in the implementation milestone, not here. |

### 3.2 Canonical categories

Insert the canonical rows. Keep existing `categories` columns/checks (`slug`, `name`, `sort_order`, `is_active`).

| Canonical slug | Name | Sort order | Existing row? |
| --- | --- | --- | --- |
| `produce` | Produce | 10 | Existing |
| `meat-seafood` | Meat & Seafood | 30 | New; replaces `meat` + `seafood` |
| `seafood` | (legacy alias) | 40 | Existing; deactivate |
| `dairy-eggs` | Dairy & Eggs | 20 | New; replaces `dairy` |
| `bakery` | Bakery | 50 | Existing |
| `pantry` | Pantry | 60 | Existing |
| `frozen-foods` | Frozen Foods | 70 | New; replaces `frozen` |
| `snacks` | Snacks | 90 | Existing |
| `beverages` | Beverages | 80 | Existing |
| `household-essentials` | Household Essentials | 110 | New |
| `personal-care` | Personal Care | 120 | New |
| `seasonal-holiday` | Seasonal & Holiday | 100 | New; replaces `holiday` |

**Legacy row handling:** Keep legacy rows `meat`, `seafood`, `dairy`, `frozen`, `holiday` for history/reference, but set `is_active = false` after mapping references. Do not delete them.

**Required mapping table (migration `0009`):**

| Legacy DB slug | Canonical slug | Mapping rule |
| --- | --- | --- |
| `meat` | `meat-seafood` | Map every FK reference. |
| `seafood` | `meat-seafood` | Map every FK reference. If a row/user has both legacy IDs, deduplicate to one canonical row. |
| `dairy` | `dairy-eggs` | Map every FK reference. |
| `frozen` | `frozen-foods` | Map every FK reference. |
| `holiday` | `seasonal-holiday` | Map every FK reference. |
| All other existing slugs | Same slug | No change. |

**Tables with category FKs to remap:** `canonical_products.category_id`, `retailer_listings.category_id`, `user_selected_categories.category_id` (deduplicate per user after mapping), `grocery_list_items.category_id`, `generated_collection_items.category_id`. For `generated_collection_items.category_slug`, treat the text as snapshot display text and do not rewrite it automatically; the UUID FK is remapped for traceability. New snapshots use canonical slugs.

**No new alias table in M1:** Alias rules live in the server canonical registry and reviewed normalization mapping. Catalog writes record the normalizer/mapping version on candidates (`normalization_version`) and the source-key version on listings (`source_key_version`). Do not add a new category-alias table without a concrete need.

---

## 4. New and changed table contracts

Notation: "Existing columns" means keep the current Drizzle columns, defaults, checks, and indexes unless a replacement is stated. New tables use `id uuid PRIMARY KEY DEFAULT gen_random_uuid()` unless another PK is stated.

### 4.1 `retailer_locations` (new)

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `retailer_id` | `uuid` | no | FK → `retailers.id` ON DELETE RESTRICT. |
| `slug` | `text` | no | Non-blank; stable store key inside the retailer. |
| `external_location_id` | `text` | yes | Source/partner store ID; non-blank when present. |
| `name` | `text` | no | Non-blank display name. |
| `address_line_1` | `text` | yes | Street address. |
| `address_line_2` | `text` | yes | Optional second line. |
| `city` | `text` | yes | City. |
| `region` | `text` | yes | State/region. |
| `postal_code` | `text` | yes | ZIP/postal code. |
| `timezone` | `text` | no | Default `America/Chicago`; non-blank. |
| `is_active` | `boolean` | no | Default `true`. False hides the store from new requests and blocks new selection/run creation. |
| `created_at`, `updated_at` | `timestamptz` | no | Standard audit columns. |

**No `is_default` column.** DC3.8 D2 forbids a default fallback. Omitting the field removes ambiguity. A future reference hint, if ever approved, must not resolve missing user input.

**Keys and indexes:**

- `UNIQUE (retailer_id, slug)`.
- Partial `UNIQUE (retailer_id, external_location_id) WHERE external_location_id IS NOT NULL`.
- `UNIQUE (id, retailer_id)` as the target for composite location/retailer FKs.
- Index `(retailer_id, is_active)`.

**Checks:** non-blank `slug`, `name`, `timezone`, and non-blank `external_location_id` when present.

### 4.2 `retailer_sources` (new)

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `retailer_id` | `uuid` | no | FK → `retailers.id` ON DELETE RESTRICT. |
| `slug` | `text` | no | Non-blank source key. |
| `name` | `text` | no | Non-blank operator label. |
| `source_type` | `text` | no | `CHECK IN ('official_api','partner_feed','permitted_pdf','permitted_webpage','permitted_image')`. |
| `adapter_key` | `text` | no | Non-blank stable adapter identifier. |
| `priority` | `integer` | no | Default `100`; `CHECK > 0`. Lower value is preferred. |
| `is_enabled` | `boolean` | no | Default `false`. |
| `status` | `text` | no | Default `pending`; `CHECK IN ('pending','active','suspended','blocked','retired')`. |
| `config` | `jsonb` | no | Default `'{}'`; `CHECK (jsonb_typeof(config) = 'object')`. Non-secret settings only. |
| `credential_ref` | `text` | yes | Server secret name only; never a secret value. |
| `freshness_override_minutes` | `integer` | yes | `CHECK > 0` when present. |
| `rate_limit_per_hour` | `integer` | yes | `CHECK > 0` when present. |
| `last_attempt_at` | `timestamptz` | yes | Operational timestamp. |
| `last_success_at` | `timestamptz` | yes | Operational timestamp. |
| `cooldown_until` | `timestamptz` | yes | Operational hint only; never grants permission. |
| `created_at`, `updated_at` | `timestamptz` | no | Standard audit columns. |

**Consistency checks:**

- `NOT is_enabled OR status = 'active'`.
- `status <> 'active' OR is_enabled = true`.
- All sources start disabled (`is_enabled = false`, `status = 'pending'`). No source row is created by the M1 migration. A later explicit operator/data seed may register a candidate, still disabled and with no approved authorization. No placeholder `source_authorizations` rows are seeded.

**Keys and indexes:**

- `UNIQUE (retailer_id, slug)`.
- `UNIQUE (id, retailer_id)` as the target for run/source/request-retailer composite FKs.
- Index `(retailer_id, is_enabled, priority)`, `(status)`, `(retailer_id, last_success_at DESC)`.

### 4.3 `source_authorizations` (new)

Use the DC3.2 field set. Key columns and constraints:

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `source_id` | `uuid` | no | FK → `retailer_sources.id` ON DELETE RESTRICT. |
| `version` | `integer` | no | `CHECK > 0`; unique per source. |
| `status` | `text` | no | Default `pending`; `CHECK IN ('pending','approved','suspended','expired','revoked','excluded')`. |
| `supersedes_authorization_id` | `uuid` | yes | Self-FK ON DELETE SET NULL. |
| `effective_at` | `timestamptz` | no | Permission start. |
| `expires_at` | `timestamptz` | yes | `CHECK (expires_at IS NULL OR expires_at > effective_at)`. |
| `review_due_at` | `timestamptz` | yes | `CHECK (review_due_at IS NULL OR review_due_at > effective_at)`. |
| `approved_by`, `evidence_type`, `evidence_reference`, `evidence_sha256`, `evidence_notes` | text/char(64) | yes | Approved rows require non-blank `approved_by`, `evidence_reference`, and a valid `evidence_type`. `evidence_type IN ('written_agreement','partner_contract','written_consent','other')`. Hash is 64 lowercase hex when present. |
| Activity flags | `boolean` | no | All default `false`: `retrieval_allowed`, `on_demand_allowed`, `automated_retrieval_allowed`, `temporary_storage_allowed`, `rendering_allowed`, `text_extraction_allowed`, `ocr_allowed`, `ai_processing_allowed`, `raw_storage_allowed`, `derived_storage_allowed`, `price_history_allowed`, `saved_snapshot_allowed`, `export_allowed`, `commercial_display_allowed`, `public_display_allowed`, `cross_retailer_comparison_allowed`, `image_display_allowed`, `image_hotlink_allowed`, `image_cache_allowed`, `conditions_text_allowed`. |
| `allowed_ai_processors` | `text[]` | no | Default `'{}'`. No blank entries. |
| `raw_retention_hours` | `integer` | yes | `CHECK > 0` when `raw_storage_allowed = true`; required in that case. |
| `page_image_retention_hours` | `integer` | yes | `CHECK > 0` when present. |
| `price_history_retention_days` | `integer` | yes | `CHECK > 0` when present. |
| `attribution_text`, `disclaimer_text`, `removal_instructions`, `restrictions_notes` | `text` | yes | Operator-facing/display text; never expose sensitive notes to users. |
| `default_removal_profile` | `text` | yes | `CHECK IN ('hide_current','hide_redact_snapshots','purge_derived','full_takedown')` when present. Values are the DC3.3 proposed profiles; owner approval of profiles remains open. |
| `superseded_at` | `timestamptz` | yes | Set when a newer version replaces this row. |
| `created_at`, `updated_at` | `timestamptz` | no | Standard audit columns. |

**Additional checks:**

- `ai_processing_allowed = false OR cardinality(allowed_ai_processors) > 0`.
- `price_history_allowed = false OR derived_storage_allowed = true`.
- `saved_snapshot_allowed = false OR derived_storage_allowed = true`.
- `raw_storage_allowed = false OR (raw_retention_hours IS NOT NULL AND raw_retention_hours > 0)`.
- Approved check: `status <> 'approved' OR (approved_by IS NOT NULL AND length(trim(approved_by)) > 0 AND evidence_type IS NOT NULL AND evidence_reference IS NOT NULL AND length(trim(evidence_reference)) > 0)`.
- `default_removal_profile` is nullable for now; do not require it for approved until the owner approves the profiles.

**Keys and indexes:**

- `UNIQUE (source_id, version)`.
- Partial `UNIQUE (source_id) WHERE status = 'approved' AND superseded_at IS NULL` (at most one current approved version per source).
- `UNIQUE (id, source_id)` as the target for composite FKs (run/request-retailer/artifact).
- Index `(source_id, status, effective_at DESC)`, `(expires_at)`, `(review_due_at)`, `(supersedes_authorization_id)`.

**Source type coverage:** V1 binds source type by `source_id` → `retailer_sources.source_type`. Do not add a separate source-type allowlist column unless a future agreement permits multiple source types under one source.

### 4.4 `source_authorization_locations` (new)

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `authorization_id` | `uuid` | no | FK → `source_authorizations.id` ON DELETE CASCADE. |
| `location_id` | `uuid` | no | FK → `retailer_locations.id` ON DELETE RESTRICT. |
| `created_at` | `timestamptz` | no | Default `now()`. |

- PK `(authorization_id, location_id)`.
- Index `(location_id)`.
- Trigger `validate_authorization_location_retailer` rejects a row when the location's `retailer_id` differs from the source's `retailer_id` (join through `source_authorizations` → `retailer_sources`).
- Every run location must appear here for the run authorization. An authorization with zero locations cannot authorize a run.

### 4.5 `source_authorization_events` (new; DC3.3 audit gap)

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `occurred_at` | `timestamptz` | no | Default `now()`. |
| `actor_type` | `text` | no | `CHECK IN ('owner','operator','system')`. |
| `actor_id` | `text` | no | Non-blank operator/owner/system identifier; never a secret. |
| `action` | `text` | no | `CHECK IN ('source_created','version_created','approved','activated','approval_denied','suspended','reinstated','expired_marked','revoked','excluded','takedown_started','takedown_step','takedown_completed','verification_failed','activation_refused')`. |
| `source_id` | `uuid` | no | FK → `retailer_sources.id` ON DELETE RESTRICT. |
| `authorization_id` | `uuid` | yes | FK → `source_authorizations.id` ON DELETE RESTRICT; null only when no version applies. |
| `from_status`, `to_status` | `text` | yes | Status before/after, when applicable. |
| `changed_fields` | `jsonb` | no | Default `'[]'`; `CHECK (jsonb_typeof(changed_fields) = 'array')`. Bounded changed scope keys/old/new values. No evidence content or raw data. |
| `reason_code`, `reason_text` | `text` | yes | Short internal reason. |
| `evidence_reference` | `text` | yes | Snapshot for approval events. |
| `evidence_sha256` | `char(64)` | yes | Lowercase hex check when present. |
| `removal_profile` | `text` | yes | Same value check as `default_removal_profile`. |
| `command_version`, `git_commit`, `trace_id` | `text` | yes | Operator command/version/trace metadata. |

**Rules:** append-only trigger rejects UPDATE and DELETE for all callers; an owner/migration may disable the trigger only under an explicit legal retention process. The operator action and its audit insert happen in one transaction; a failed audit insert rolls back the permission change. Index `(source_id, occurred_at DESC)`, `(authorization_id, occurred_at DESC)`, `(action)`.

### 4.6 `catalog_collection_runs` (modified)

Keep all existing columns, defaults, checks, and the retailer partial unique index.

| New column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `source_id` | `uuid` | no | FK → `retailer_sources.id` ON DELETE RESTRICT. Composite FK `(source_id, retailer_id)` → `retailer_sources(id, retailer_id)`. |
| `authorization_id` | `uuid` | no | FK → `source_authorizations.id` ON DELETE RESTRICT. Composite FK `(authorization_id, source_id)` → `source_authorizations(id, source_id)`. |
| `source_type_snapshot` | `text` | no | Copied from the source by the restricted function; same value check as `retailer_sources.source_type`. |
| `error_code` | `text` | yes | Stable code; non-blank when present. |
| `next_attempt_at` | `timestamptz` | yes | Optional retry hint. |

**Keys and indexes:**

- Keep `catalog_collection_runs_one_active_per_retailer` on `(retailer_id) WHERE status IN ('queued','running')`. Do not add source-scoped active uniqueness.
- Keep unique idempotency index, `(retailer_id, finished_at)`, `(status, lease_expires_at)`, `(requested_by_user_id)`.
- Add `(source_id, finished_at DESC)`, `(authorization_id)`, `(source_id, status, finished_at DESC)`.
- Add composite unique targets: `(id, retailer_id)`, `(id, source_id)`, `(id, source_id, authorization_id)`.
- Add immutability trigger for run provenance fields (`retailer_id`, `source_id`, `authorization_id`, `source_type_snapshot`, `trigger`, `queued_at`) after insert; update paths may change only operational fields. Status/timestamp/lease/attempt/count checks stay in place.

**Existing data:** Columns are `NOT NULL` only after the precheck/cleanup in section 7. Do not fabricate source/authorization for existing rows.

### 4.7 `catalog_collection_run_locations` (new)

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `run_id` | `uuid` | no | FK → `catalog_collection_runs.id` ON DELETE CASCADE. |
| `location_id` | `uuid` | no | FK → `retailer_locations.id` ON DELETE RESTRICT. |
| `created_at` | `timestamptz` | no | Default `now()`. |

- PK `(run_id, location_id)`. Index `(location_id)`.
- Direct INSERT/UPDATE/DELETE is revoked from the runtime role. Only the restricted run-creation and queued-location functions write this table from application code.
- The creation function validates the complete set before commit. A run must have at least one location.
- A queued run may gain a covered location only through `add_collection_run_location`, which locks the parent run row `FOR UPDATE`, requires `status = 'queued'`, and rechecks current authorization coverage. The claim helper takes the same lock first, so claim and location extension cannot interleave.

### 4.8 `retailer_listings` (modified)

| New column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `location_id` | `uuid` | no | FK → `retailer_locations.id` ON DELETE RESTRICT. Composite FK `(location_id, retailer_id)` → `retailer_locations(id, retailer_id)`. |
| `source_key_version` | `integer` | no | Default `1`; `CHECK > 0`. |

**Uniqueness replacement:** replace `(retailer_id, source_key)` with `(retailer_id, location_id, source_key)`; replace partial `(retailer_id, external_id)` with partial `(retailer_id, location_id, external_id) WHERE external_id IS NOT NULL`.

**Composite targets:** add unique `(id, retailer_id, location_id)` for observations/promotions FKs and `(id, location_id)` for candidate listing FKs. Keep current indexes and add `(location_id, is_active)`.

**Migration note:** do not merge listings across locations. Existing rows without a provable location block the migration (section 7).

### 4.9 `source_artifacts` (new)

Use the DC3.2 fields. Add these FK/index guarantees:

- `collection_run_id` → `catalog_collection_runs.id` ON DELETE RESTRICT; `source_id` → `retailer_sources.id`; `authorization_id` → `source_authorizations.id`.
- Composite FK `(collection_run_id, source_id, authorization_id)` → `catalog_collection_runs(id, source_id, authorization_id)` ON DELETE RESTRICT, so artifact provenance matches its run.
- `UNIQUE (collection_run_id, sha256)`, `UNIQUE (id, collection_run_id)` for composite child FKs.
- Checks: `sha256` and optional hashes are lowercase 64 hex; `byte_size >= 0`; `http_status BETWEEN 100 AND 599` when present; `page_count >= 0` when present; `document_valid_until >= document_valid_from` when both present; `raw_storage_mode IN ('ephemeral','object_storage','not_retained')`; `object_storage` requires non-blank `raw_storage_key` and `raw_retention_expires_at > retrieved_at`; other modes require both null; `metadata` is a JSON object.
- Indexes on `(collection_run_id)`, `(source_id)`, `(authorization_id)`, `(source_id, retrieved_at DESC)`, and `(raw_retention_expires_at) WHERE raw_retention_expires_at IS NOT NULL`.

### 4.10 `source_pages` (new)

Use the DC3.2 fields. Add:

- `UNIQUE (artifact_id, page_number)` and `UNIQUE (id, artifact_id)`.
- `page_number > 0`; dimensions positive when present; optional hash lowercase hex; `page_kind IN ('structured','pdf_text','pdf_page_image','web_image')`; `image_storage_mode` check; `object_storage` requires key and `image_retention_expires_at > created_at`; other modes require both null; `metadata` is a JSON object.
- Indexes `(artifact_id)` and `(image_retention_expires_at) WHERE image_retention_expires_at IS NOT NULL`.

### 4.11 `extraction_attempts` (new)

Use the DC3.2 fields. Add:

- Composite FK `(artifact_id, collection_run_id)` → `source_artifacts(id, collection_run_id)` ON DELETE RESTRICT.
- `UNIQUE (collection_run_id, extraction_key)` and `UNIQUE (id, artifact_id)`.
- `page_id` → `source_pages.id` ON DELETE SET NULL; trigger checks that a non-null page belongs to the same artifact.
- `method IN ('structured_adapter','pdf_text_parser','vision_model','manual_review')`; `status IN ('succeeded','failed','rejected')`; `attempt_number > 0`; terminal status requires `finished_at` and `finished_at >= started_at`; `vision_model` requires non-blank `provider`, `model_id`, `prompt_version`, `schema_version`; numeric counters/token/latency checks `>= 0`; cost `>= 0`; raw-output storage mode check and pointer/retention rules; hashes lowercase hex; `metadata` JSON object.
- Indexes `(artifact_id)`, `(page_id)`, `(collection_run_id, status)`, `(model_id)`, `(raw_output_retention_expires_at) WHERE raw_output_retention_expires_at IS NOT NULL`.

### 4.12 `extraction_candidates` (new)

Use the DC3.2 fields, including `normalization_version text` (nullable for legacy; required for new writes at application level). Add strong consistency FKs and checks:

- Composite FKs:
  - `(collection_run_id, location_id)` → `catalog_collection_run_locations(run_id, location_id)` (location must be in the run).
  - `(collection_run_id, source_id)` → `catalog_collection_runs(id, source_id)` (source must match run).
  - `(artifact_id, collection_run_id)` → `source_artifacts(id, collection_run_id)`.
  - `page_id` optional simple FK → `source_pages.id` ON DELETE SET NULL; trigger checks page belongs to artifact.
  - `extraction_attempt_id` → `extraction_attempts.id`; trigger checks attempt belongs to same artifact/run.
  - `listing_id` nullable; composite FK `(listing_id, location_id)` → `retailer_listings(id, location_id)` ON DELETE SET NULL (composite target unique `(id, location_id)`), so a resolved listing has the candidate location.
- Unique `(collection_run_id, location_id, candidate_key)`.
- Checks: non-blank candidate key/title; GTIN digits; currency format; date order; valid promotion type; numeric price/quantity checks; `evidence` JSON object; `validation_errors` JSON array; `validation_status IN ('pending','accepted','unverified','rejected')`; accepted requires `listing_id IS NOT NULL`; `reviewed_at IS NULL OR reviewed_by IS NOT NULL`; `normalization_version` non-blank when present; `page_item_index >= 0` when present; confidence 0..1.
- Indexes per DC3.2: `(collection_run_id, validation_status)`, `(artifact_id)`, `(page_id)`, `(extraction_attempt_id)`, `(listing_id)`, `(location_id)`, `(source_id, created_at)`.

### 4.13 `price_observations` (modified)

Keep existing columns/checks and the `0007` history guard (updated as described in section 5).

| New column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `retailer_id` | `uuid` | no | Must match listing/run. |
| `location_id` | `uuid` | no | Must match listing/run location. |
| `source_id` | `uuid` | no | FK → `retailer_sources.id` ON DELETE RESTRICT. |
| `artifact_id` | `uuid` | no | FK → `source_artifacts.id` ON DELETE RESTRICT. |
| `page_id` | `uuid` | yes | FK → `source_pages.id` ON DELETE SET NULL. |
| `extraction_attempt_id` | `uuid` | yes | FK → `extraction_attempts.id` ON DELETE SET NULL. |
| `extraction_candidate_id` | `uuid` | yes | FK → `extraction_candidates.id` ON DELETE SET NULL. |
| `regular_price_reliable` | `boolean` | no | Default `false`. |

**Foreign keys and uniqueness:**

- Replace listing FK with composite `(listing_id, retailer_id, location_id)` → `retailer_listings(id, retailer_id, location_id)` ON DELETE CASCADE.
- Add `(collection_run_id, location_id)` → `catalog_collection_run_locations(run_id, location_id)` ON DELETE RESTRICT.
- Add `(collection_run_id, retailer_id)` → `catalog_collection_runs(id, retailer_id)` and `(collection_run_id, source_id)` → `catalog_collection_runs(id, source_id)` ON DELETE RESTRICT.
- Add `(artifact_id, collection_run_id)` → `source_artifacts(id, collection_run_id)` ON DELETE RESTRICT.
- Keep `UNIQUE (collection_run_id, listing_id)`.
- Keep `(listing_id, observed_at DESC)`, `(collection_run_id)`; add partial index `(listing_id, observed_at DESC) WHERE regular_price_reliable = true`; add indexes `(source_id)`, `(artifact_id)`, `(page_id)`, `(extraction_candidate_id)`, `(location_id)`.

**Trigger checks:** `validate_price_observation_provenance` rejects a row when a non-null page does not belong to `artifact_id`, a non-null attempt does not belong to `artifact_id`/run, or a non-null candidate does not match run/location. `regular_price >= 0`, currency check, and immutability stay.

### 4.14 `promotions` (modified)

Keep existing columns/checks and the `0007` guard, updated for new provenance columns and allowed FK set-null actions.

| New column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `retailer_id` | `uuid` | no | Must match listing/run. |
| `location_id` | `uuid` | no | Must match listing/run location. |
| `source_id` | `uuid` | no | FK → `retailer_sources.id` ON DELETE RESTRICT. |
| `artifact_id` | `uuid` | no | FK → `source_artifacts.id` ON DELETE RESTRICT. |
| `page_id` | `uuid` | yes | FK → `source_pages.id` ON DELETE SET NULL. |
| `extraction_attempt_id` | `uuid` | yes | FK → `extraction_attempts.id` ON DELETE SET NULL. |
| `extraction_candidate_id` | `uuid` | yes | FK → `extraction_candidates.id` ON DELETE SET NULL. |
| `regular_price_observation_id` | `uuid` | yes | FK → `price_observations.id` ON DELETE SET NULL. |
| `regular_price_reliable` | `boolean` | no | Default `false`. |
| `confidence` | `numeric(4,3)` | yes | `CHECK >= 0 AND <= 1` when present. |
| `uncertainty_notes` | `text` | yes | Short internal note. |

**Foreign keys and indexes:**

- Replace listing FK with composite `(listing_id, retailer_id, location_id)` → `retailer_listings(id, retailer_id, location_id)` ON DELETE CASCADE.
- Add `(collection_run_id, location_id)` → `catalog_collection_run_locations(run_id, location_id)` ON DELETE RESTRICT.
- Add `(collection_run_id, retailer_id)` → `catalog_collection_runs(id, retailer_id)` and `(collection_run_id, source_id)` → `catalog_collection_runs(id, source_id)` ON DELETE RESTRICT.
- Add `(artifact_id, collection_run_id)` → `source_artifacts(id, collection_run_id)` ON DELETE RESTRICT.
- Keep `UNIQUE (collection_run_id, listing_id, fingerprint)` and current indexes. Add `(source_id)`, `(artifact_id)`, `(page_id)`, `(extraction_candidate_id)`, `(regular_price_observation_id)`, `(retailer_id, location_id, status, valid_until)`, and partial `(valid_until) WHERE status = 'active'`.
- Check: `regular_price_reliable = false OR regular_price_observation_id IS NOT NULL`.
- Trigger `validate_promotion_provenance` checks same page/attempt/candidate consistency as observations and checks that a linked `regular_price_observation_id` matches the same `listing_id`, `collection_run_id`, `location_id`, and `retailer_id`.
- History guard update: new provenance/price-reliability/confidence fields are immutable after insert, except allowed FK-driven `SET NULL` on nullable provenance pointers (`page_id`, `extraction_attempt_id`, `extraction_candidate_id`, `regular_price_observation_id`) and lifecycle updates to `status`, `last_seen_at`, `superseded_at`, `updated_at`.

### 4.15 `deal_generation_request_retailers` (modified)

| New column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `location_id` | `uuid` | no | FK → `retailer_locations.id` ON DELETE RESTRICT; composite `(location_id, retailer_id)` → `retailer_locations(id, retailer_id)`. |
| `location_name` | `text` | no | Snapshot of selected location name. |
| `location_address_text` | `text` | yes | Snapshot of formatted address when available. |
| `source_id` | `uuid` | yes | FK → `retailer_sources.id` ON DELETE SET NULL; composite `(source_id, retailer_id)` → `retailer_sources(id, retailer_id)`. |
| `authorization_id` | `uuid` | yes | FK → `source_authorizations.id` ON DELETE SET NULL; composite `(authorization_id, source_id)` → `source_authorizations(id, source_id)`. |
| `unavailable_reason` | `text` | yes | Stable safe code; non-blank when present. |

Keep PK `(request_id, retailer_id)`, current statuses, and existing indexes. Add indexes `(location_id)`, `(source_id)`, `(authorization_id)`. Existing rows without a provable location block `NOT NULL`; precheck/cleanup applies.

### 4.16 `generated_collections` (modified)

| New column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `saved_at` | `timestamptz` | yes | `NULL` = preview snapshot; non-null = saved collection. |

Keep one row per request (`UNIQUE (request_id)`), existing ownership FK, status, name, snapshots, warnings, `data_as_of`, `item_count`, `generated_at`, and timestamps. Add partial index `(user_id, saved_at DESC) WHERE saved_at IS NOT NULL`.

**State rule:** no separate state column is needed. `saved_at IS NULL` means preview; `saved_at IS NOT NULL` means saved. Save sets `saved_at` once and may set the name. Rename changes only `name`. `saved_at` cannot return to null. `request_id`, `user_id`, `preferences_snapshot`, `warnings`, `data_as_of`, `item_count`, and `generated_at` are immutable after insert.

### 4.17 `generated_collection_items` (modified)

Keep all existing display columns and checks. Add:

| New column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `display_order` | `integer` | no | Default `0`; `CHECK >= 0`. |
| `location_id` | `uuid` | yes | FK → `retailer_locations.id` ON DELETE SET NULL. Nullable for legacy; new production rows require it. |
| `location_name` | `text` | yes | Snapshot display name. |
| `location_address_text` | `text` | yes | Snapshot address text. |
| `source_id` | `uuid` | yes | FK → `retailer_sources.id` ON DELETE SET NULL. |
| `source_name` | `text` | yes | Snapshot source label. |
| `authorization_id` | `uuid` | yes | FK → `source_authorizations.id` ON DELETE SET NULL. |
| `authorization_version` | `integer` | yes | `CHECK > 0` when present. |
| `source_artifact_id` | `uuid` | yes | FK → `source_artifacts.id` ON DELETE SET NULL. |
| `source_page_id` | `uuid` | yes | FK → `source_pages.id` ON DELETE SET NULL. |
| `source_page_number` | `integer` | yes | `CHECK > 0` when present. |
| `extraction_attempt_id` | `uuid` | yes | FK → `extraction_attempts.id` ON DELETE SET NULL. |
| `extraction_candidate_id` | `uuid` | yes | FK → `extraction_candidates.id` ON DELETE SET NULL. |
| `regular_price_reliable` | `boolean` | no | Default `false`. |
| `validity_text` | `text` | yes | Copied printed date wording. |
| `attribution_text` | `text` | yes | Copied required attribution. |
| `disclaimer_text` | `text` | yes | Copied required disclaimer. |
| `source_retrieved_at` | `timestamptz` | yes | Copied fetch time. |
| `ranking` | `jsonb` | no | Default `'{}'`; `CHECK (jsonb_typeof(ranking) = 'object')`. Bounded ranking metadata: formula/version, score, components, matched interests, conditional flag, 1-based rank. |
| `comparison` | `jsonb` | yes | `CHECK (comparison IS NULL OR jsonb_typeof(comparison) = 'object')`. Optional comparison group/unit-basis/lowest-verified metadata for the saved snapshot. |

**Checks:** keep existing checks. Add `NOT regular_price_reliable OR regular_price IS NOT NULL`; `location_id IS NULL OR (location_name IS NOT NULL AND length(trim(location_name)) > 0)`; `source_id IS NULL OR (source_name IS NOT NULL AND length(trim(source_name)) > 0)`; `source_page_number > 0` when present; `authorization_version > 0` when present; ranking/comparison JSON object checks.

**Indexes:** keep existing indexes. Add `(source_id)`, `(authorization_id)`, `(location_id)`, and `(collection_id, display_order)`.

**Immutability:** trigger `guard_generated_collection_item_snapshot` rejects UPDATE except nullable traceability FKs changing from non-null to null (for FK `SET NULL` cascades) while every other column stays unchanged. Direct DELETE is rejected; cascade delete from `generated_collections` is allowed. Durable permission redaction/deletion requires the owner-approved administrative path (section 11); runtime cannot bypass the guard.

---

## 5. Database functions, views, and triggers

### 5.1 Permission gate view `eligible_sources`

Read helper shared by application/worker checks. It is not a security boundary by itself.

```sql
CREATE VIEW eligible_sources AS
SELECT
  s.id AS source_id,
  s.retailer_id,
  s.source_type,
  s.adapter_key,
  s.priority,
  a.id AS authorization_id,
  a.version AS authorization_version,
  a.effective_at,
  a.expires_at,
  a.review_due_at,
  a.*  -- named flags are exposed explicitly in implementation; view is internal
FROM retailer_sources s
JOIN source_authorizations a ON a.source_id = s.id
WHERE s.is_enabled = true
  AND s.status = 'active'
  AND a.status = 'approved'
  AND a.superseded_at IS NULL
  AND a.effective_at <= now()
  AND (a.expires_at IS NULL OR a.expires_at > now())
  AND (a.review_due_at IS NULL OR a.review_due_at > now());
```

Implementation note: list the required flag columns explicitly in the view instead of `a.*`; do not expose legal notes/config to user APIs.

### 5.2 Restricted run creation function

Use one `SECURITY DEFINER` function with a fixed `search_path`, owned by the migration/owner role. It creates the run and all run-location rows in the caller transaction and validates the complete set. That solves the parent/child ordering problem: a before-insert trigger on the parent cannot see child rows inserted later.

```sql
CREATE OR REPLACE FUNCTION create_collection_run(
  p_retailer_id uuid,
  p_source_id uuid,
  p_authorization_id uuid,
  p_location_ids uuid[],
  p_requested_by_user_id uuid DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL,
  p_now timestamptz DEFAULT now()
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_run_id uuid;
  v_source_type text;
  v_authorized_count integer;
  v_distinct_count integer;
BEGIN
  IF p_location_ids IS NULL OR cardinality(p_location_ids) = 0 THEN
    RAISE EXCEPTION 'run requires at least one location' USING ERRCODE = '23514';
  END IF;

  SELECT count(DISTINCT x) INTO v_distinct_count FROM unnest(p_location_ids) AS x;
  IF v_distinct_count <> cardinality(p_location_ids) THEN
    RAISE EXCEPTION 'duplicate run location' USING ERRCODE = '23514';
  END IF;

  SELECT s.source_type INTO v_source_type
  FROM retailer_sources s
  JOIN source_authorizations a
    ON a.id = p_authorization_id
   AND a.source_id = s.id
  WHERE s.id = p_source_id
    AND s.retailer_id = p_retailer_id
    AND s.is_enabled = true
    AND s.status = 'active'
    AND a.status = 'approved'
    AND a.superseded_at IS NULL
    AND a.effective_at <= p_now
    AND (a.expires_at IS NULL OR a.expires_at > p_now)
    AND (a.review_due_at IS NULL OR a.review_due_at > p_now)
  FOR SHARE OF s, a;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'source or authorization is not eligible' USING ERRCODE = '42501';
  END IF;

  SELECT count(*) INTO v_authorized_count
  FROM retailer_locations l
  JOIN source_authorization_locations sal
    ON sal.location_id = l.id
   AND sal.authorization_id = p_authorization_id
  WHERE l.id = ANY(p_location_ids)
    AND l.retailer_id = p_retailer_id
    AND l.is_active = true;

  IF v_authorized_count <> cardinality(p_location_ids) THEN
    RAISE EXCEPTION 'one or more run locations are invalid or not authorized'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO catalog_collection_runs (
    retailer_id, trigger, requested_by_user_id, source_id, authorization_id,
    source_type_snapshot, status, idempotency_key, queued_at
  ) VALUES (
    p_retailer_id, 'on_demand', p_requested_by_user_id, p_source_id, p_authorization_id,
    v_source_type, 'queued', p_idempotency_key, p_now
  ) RETURNING id INTO v_run_id;

  INSERT INTO catalog_collection_run_locations (run_id, location_id)
  SELECT v_run_id, x FROM unnest(p_location_ids) AS x;

  RETURN v_run_id;
END;
$$;
```

- The active-run partial unique index remains the retailer lock. If creation hits `23505` on `catalog_collection_runs_one_active_per_retailer`, the API reloads the existing active run and follows the attach rules. Do not create a second run.
- The source/authorization rows are share-locked during creation. An operator revocation update to those rows waits for the create transaction and then cancels active runs, so a new run cannot slip in after revocation commits.
- Blocked attempts do not create a run. Record `unavailable_reason` on the request-retailer row.

### 5.3 Restricted queued location addition

```sql
CREATE OR REPLACE FUNCTION add_collection_run_location(
  p_run_id uuid,
  p_location_id uuid,
  p_now timestamptz DEFAULT now()
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, public
AS $$
DECLARE
  v_run catalog_collection_runs%ROWTYPE;
  v_ok boolean;
BEGIN
  SELECT * INTO v_run
  FROM catalog_collection_runs
  WHERE id = p_run_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'run_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_run.status <> 'queued' THEN
    RAISE EXCEPTION 'run_not_queued' USING ERRCODE = '23514';
  END IF;

  SELECT EXISTS (
    SELECT 1
    FROM retailer_sources s
    JOIN source_authorizations a
      ON a.id = v_run.authorization_id
     AND a.source_id = s.id
    JOIN source_authorization_locations sal
      ON sal.authorization_id = a.id
     AND sal.location_id = p_location_id
    JOIN retailer_locations l
      ON l.id = p_location_id
     AND l.retailer_id = v_run.retailer_id
     AND l.is_active = true
    WHERE s.id = v_run.source_id
      AND s.retailer_id = v_run.retailer_id
      AND s.is_enabled = true
      AND s.status = 'active'
      AND a.status = 'approved'
      AND a.superseded_at IS NULL
      AND a.effective_at <= p_now
      AND (a.expires_at IS NULL OR a.expires_at > p_now)
      AND (a.review_due_at IS NULL OR a.review_due_at > p_now)
  ) INTO v_ok;

  IF NOT v_ok THEN
    RAISE EXCEPTION 'location_not_authorized' USING ERRCODE = '42501';
  END IF;

  INSERT INTO catalog_collection_run_locations (run_id, location_id)
  VALUES (p_run_id, p_location_id)
  ON CONFLICT (run_id, location_id) DO NOTHING;
END;
$$;
```

**Lock protocol:** `add_collection_run_location` locks the run row `FOR UPDATE`. The retail-scoped claim helper must lock the same row `FOR UPDATE` before checking `status = 'queued'` and changing it to `running`. Then:

- If extension commits first, the claim transaction sees the new run-location row after it acquires the lock and the worker loads the complete set.
- If claim commits first, the extension sees `status = 'running'` and the API applies the running-run branch (`collection_busy_other_location` when uncovered).

The worker must not start with a location list read before the claim lock.

### 5.4 Helper changes in `src/db/collection-runs.js` (future implementation; not changed here)

| Helper | Required behavior |
| --- | --- |
| `claimQueuedCollectionRun(db, { retailerId, runId, leaseDurationMs, now })` | Transaction: lock the retailer's target queued run row `FOR UPDATE` (also filter by `runId` when supplied), check `status = 'queued'`, update status `running`, set `started_at`, `heartbeat_at`, `lease_expires_at`; return run plus reloaded locations. If none, return null. |
| `reclaimExpiredCollectionRun(db, { retailerId, runId, leaseDurationMs, now })` | Transaction: lock a `running` row for the retailer/run whose `lease_expires_at <= now`; increment `attempt_count`; set `heartbeat_at`/`lease_expires_at`; return new attempt and locations. Never reclaim an unexpired lease. |
| `claimOrReclaimCollectionRun` | Run both attempts in one transaction with the same row locking and retailer/run scope. The event worker passes `runId`. |
| `heartbeatCollectionRun(db, { runId, attemptCount, leaseDurationMs, now })` | Conditional update by `id`, `status = 'running'`, `attempt_count = expected`, and `lease_expires_at > now`; zero rows means lost lease → stop. |
| `finishCollectionRun(db, { runId, attemptCount, status, errorCode, errorSummary, counts, now })` | Conditional update by id/status running/matching attempt; set terminal status, `finished_at`, safe errors/counts. Zero rows means stale worker → stop. |
| Catalog write fence | Every catalog write transaction verifies via locked/conditional read that the run is `running`, lease is unexpired, `attempt_count` matches, and the current authorization/source/location is still eligible. No write after cancellation/revocation or after lease loss. |

### 5.5 Function privileges

- `REVOKE ALL ON FUNCTION create_collection_run(...) FROM PUBLIC;`
- `REVOKE ALL ON FUNCTION add_collection_run_location(...) FROM PUBLIC;`
- Grant `EXECUTE` only to the application runtime role.
- Revoke direct `INSERT`, `UPDATE`, `DELETE` on `catalog_collection_runs` and `catalog_collection_run_locations` from the runtime role; grant only needed operational `UPDATE` on run operational columns? Prefer all run state transitions through restricted helpers/functions or grant `UPDATE` only where the helper uses it under row locks. The key invariant is no direct run/location creation.
- Revoke all writes on `retailer_sources`, `source_authorizations`, `source_authorization_locations`, and `source_authorization_events` from the runtime role. Only the operator role/approved migration path writes them.
- Role separation is a required deployment prerequisite. If the runtime still connects as the table owner, privilege revocation does not bind it. Create a non-owner runtime role and a separate operator/migration role before testing these guarantees.

### 5.6 Other triggers and guards

| Trigger/function | Table | Rule |
| --- | --- | --- |
| `validate_authorization_location_retailer` | `source_authorization_locations` | Reject when location retailer differs from source retailer. |
| `guard_source_authorization_event` | `source_authorization_events` | Reject UPDATE/DELETE for all callers; append-only. |
| `validate_price_observation_provenance` | `price_observations` | Insert/update guard: page belongs to artifact; attempt belongs to artifact/run; candidate matches run/location; artifact/run/source/location consistency is also enforced by composite FKs. |
| `validate_promotion_provenance` | `promotions` | Same checks plus linked regular-price observation matches listing, run, retailer, and location; require reliable flag when linked. |
| Updated `guard_price_observation_history` | `price_observations` | Keep immutability and delete rules from `0007`; allow only FK-driven `SET NULL` on new nullable provenance pointers (`page_id`, `extraction_attempt_id`, `extraction_candidate_id`) when all displayed/price fields are unchanged. |
| Updated `guard_promotion_history` | `promotions` | Include new immutable fields; keep lifecycle updates allowed; allow only FK-driven `SET NULL` on nullable provenance pointers (`page_id`, `extraction_attempt_id`, `extraction_candidate_id`, `regular_price_observation_id`). |
| `guard_collection_run_provenance` | `catalog_collection_runs` | Reject changes to `retailer_id`, `source_id`, `authorization_id`, `source_type_snapshot`, `trigger`, `queued_at` after insert. |
| `guard_generated_collection_header` | `generated_collections` | Reject changes to ownership/snapshot metadata fields; allow `name` and `saved_at` (only null → non-null). |
| `guard_generated_collection_item_snapshot` | `generated_collection_items` | Reject changes to display/snapshot/provenance fields; allow only FK `SET NULL` on nullable traceability pointers; reject direct DELETE; cascade delete from collection allowed. |

**Redaction path:** an immutable snapshot guard must not block a legally required permission removal forever. Before production, add an owner-approved administrative removal function/path (not available to runtime) or a controlled migration procedure. That design is an open decision; do not weaken the trigger for normal runtime updates.

---

## 6. Relationships and ERD

```mermaid
erDiagram
  USER ||--o| USER_PROFILES : has
  USER ||--o{ USER_SELECTED_RETAILERS : selects
  USER ||--o{ USER_SELECTED_CATEGORIES : selects
  USER ||--o{ USER_SELECTED_LOCATIONS : selects
  USER ||--o{ USER_PRODUCT_INTERESTS : has
  USER ||--o| USER_PREFERENCE_STATE : has
  USER ||--o{ DEAL_GENERATION_REQUESTS : creates
  USER ||--o{ GENERATED_COLLECTIONS : owns
  USER ||--o{ GROCERY_LISTS : owns

  RETAILERS ||--o{ RETAILER_LOCATIONS : has
  RETAILERS ||--o{ RETAILER_SOURCES : has
  RETAILERS ||--o{ RETAILER_LISTINGS : lists
  RETAILERS ||--o{ CATALOG_COLLECTION_RUNS : runs
  RETAILERS ||--o{ DEAL_GENERATION_REQUEST_RETAILERS : requested

  RETAILER_LOCATIONS ||--o{ USER_SELECTED_LOCATIONS : chosen
  RETAILER_LOCATIONS ||--o{ SOURCE_AUTHORIZATION_LOCATIONS : covered_by
  RETAILER_LOCATIONS ||--o{ CATALOG_COLLECTION_RUN_LOCATIONS : included_in
  RETAILER_LOCATIONS ||--o{ RETAILER_LISTINGS : scopes
  RETAILER_LOCATIONS ||--o{ DEAL_GENERATION_REQUEST_RETAILERS : scopes

  RETAILER_SOURCES ||--o{ SOURCE_AUTHORIZATIONS : versions
  RETAILER_SOURCES ||--o{ CATALOG_COLLECTION_RUNS : collects
  RETAILER_SOURCES ||--o{ DEAL_GENERATION_REQUEST_RETAILERS : uses
  SOURCE_AUTHORIZATIONS ||--o{ SOURCE_AUTHORIZATION_LOCATIONS : covers
  SOURCE_AUTHORIZATIONS ||--o{ CATALOG_COLLECTION_RUNS : authorizes
  SOURCE_AUTHORIZATIONS ||--o{ SOURCE_ARTIFACTS : records
  RETAILER_SOURCES ||--o{ SOURCE_AUTHORIZATION_EVENTS : audited

  CATALOG_COLLECTION_RUNS ||--o{ CATALOG_COLLECTION_RUN_LOCATIONS : includes
  CATALOG_COLLECTION_RUNS ||--o{ SOURCE_ARTIFACTS : fetches
  SOURCE_ARTIFACTS ||--o{ SOURCE_PAGES : contains
  SOURCE_ARTIFACTS ||--o{ EXTRACTION_ATTEMPTS : parsed_by
  SOURCE_PAGES ||--o{ EXTRACTION_ATTEMPTS : processed_by
  EXTRACTION_ATTEMPTS ||--o{ EXTRACTION_CANDIDATES : yields
  CATALOG_COLLECTION_RUNS ||--o{ EXTRACTION_CANDIDATES : produces
  EXTRACTION_CANDIDATES ||--o| RETAILER_LISTINGS : resolves_to

  CANONICAL_PRODUCTS ||--o{ RETAILER_LISTINGS : matched_to
  RETAILER_LISTINGS ||--o{ PRODUCT_MATCH_CANDIDATES : candidates
  CANONICAL_PRODUCTS ||--o{ PRODUCT_MATCH_CANDIDATES : proposed
  RETAILER_LISTINGS ||--o{ PRICE_OBSERVATIONS : observes
  RETAILER_LISTINGS ||--o{ PROMOTIONS : offers
  PRICE_OBSERVATIONS ||--o{ PROMOTIONS : regular_price_for
  CATALOG_COLLECTION_RUNS ||--o{ PRICE_OBSERVATIONS : records
  CATALOG_COLLECTION_RUNS ||--o{ PROMOTIONS : records

  DEAL_GENERATION_REQUESTS ||--o{ DEAL_GENERATION_REQUEST_RETAILERS : splits_by_retailer
  DEAL_GENERATION_REQUEST_RETAILERS }o--o| CATALOG_COLLECTION_RUNS : uses
  DEAL_GENERATION_REQUESTS ||--o| GENERATED_COLLECTIONS : saves_or_previews
  GENERATED_COLLECTIONS ||--o{ GENERATED_COLLECTION_ITEMS : contains
  RETAILER_LISTINGS ||--o{ GENERATED_COLLECTION_ITEMS : trace_to
  PROMOTIONS ||--o{ GENERATED_COLLECTION_ITEMS : snapshot_of
  GROCERY_LISTS ||--o{ GROCERY_LIST_ITEMS : contains
```

Auth tables `SESSION`, `ACCOUNT`, and `VERIFICATION` are unchanged and omitted for clarity. Categories are referenced by products, listings, interests, user selections, lists, and snapshots.

### 6.1 User preference tables (new)

#### `user_product_interests`

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `user_id` | `uuid` | no | FK → `user.id` ON DELETE CASCADE. |
| `label` | `text` | no | Non-blank; trimmed length ≤ 48. |
| `normalized_label` | `text` | no | Non-blank; `CHECK (normalized_label = lower(btrim(normalized_label)))`; length ≤ 48. |
| `category_id` | `uuid` | no | FK → `categories.id` ON DELETE RESTRICT. |
| `created_at`, `updated_at` | `timestamptz` | no | Standard audit columns. |

- `UNIQUE (user_id, normalized_label, category_id)`.
- Index `(category_id)`.
- Maximum 24 entries per user is enforced by the atomic preference write, not a row-count check. The preference write locks the user's `user_preference_state` row, validates the complete payload, and writes all rows in one transaction.

#### `user_selected_locations`

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `user_id` | `uuid` | no | FK → `user.id` ON DELETE CASCADE. |
| `retailer_id` | `uuid` | no | FK → `retailers.id` ON DELETE RESTRICT. |
| `location_id` | `uuid` | no | FK → `retailer_locations.id` ON DELETE RESTRICT. |
| `created_at`, `updated_at` | `timestamptz` | no | Standard audit columns. |

- PK `(user_id, retailer_id)` gives one selected location per user and retailer.
- Composite FK `(location_id, retailer_id)` → `retailer_locations(id, retailer_id)`.
- Composite FK `(user_id, retailer_id)` → `user_selected_retailers(user_id, retailer_id)` ON DELETE CASCADE, so a location selection cannot exist for an unselected retailer.
- Index `(location_id)`.
- No default location and no fallback logic.

#### `user_preference_state`

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `user_id` | `uuid` | no | PK; FK → `user.id` ON DELETE CASCADE. |
| `preferences_initialized_at` | `timestamptz` | no | Default `now()`. Set on first confirmed save/import. |
| `updated_at` | `timestamptz` | no | Default `now()`. |

**Atomic replacement/import protocol (application transaction; future implementation):**

1. Start a transaction and upsert/lock the user's `user_preference_state` row (`INSERT ... ON CONFLICT (user_id) DO UPDATE SET updated_at = now()` or `SELECT ... FOR UPDATE`). This serializes concurrent saves/imports for one user.
2. For import, if state exists and the request lacks explicit replace intent, abort before any writes. For PUT replacement, treat the request as the complete new set.
3. Validate the complete payload before destructive writes: canonical categories, in-scope retailers, one active authorized location per selected retailer, all selected locations belong to their retailer, interest ≤ 24 with normalized deduplication, and at least one retailer/category for generation readiness.
4. Delete all user preference rows (`user_selected_locations`, `user_product_interests`, `user_selected_categories`, `user_selected_retailers`) in one transaction, then insert the complete validated set in dependency order (retailers, then locations/categories/interests). Preserve the original `preferences_initialized_at` if already set.
5. Commit. Any error, including a location error for one retailer, rolls back the entire transaction: no row is saved or changed for any retailer. Existing server preferences and browser data remain unchanged on failure.

A representative action order inside the transaction:

```sql
BEGIN;
INSERT INTO user_preference_state (user_id, preferences_initialized_at)
VALUES ($1, now())
ON CONFLICT (user_id) DO UPDATE SET updated_at = now()
RETURNING user_id, preferences_initialized_at;
-- application validates full payload here; then:
DELETE FROM user_selected_locations WHERE user_id = $1;
DELETE FROM user_product_interests WHERE user_id = $1;
DELETE FROM user_selected_categories WHERE user_id = $1;
DELETE FROM user_selected_retailers WHERE user_id = $1;
INSERT INTO user_selected_retailers ...;
INSERT INTO user_selected_locations ...;
INSERT INTO user_selected_categories ...;
INSERT INTO user_product_interests ...;
COMMIT;
```

---

## 7. Migration ordering and dependencies

Proposed future migration files after the current journal index 8 (`0008`). These are names for the implementation milestone; no file is created here.

| Order | Proposed migration | Contents | Depends on |
| --- | --- | --- | --- |
| 1 | `0009_reference_locations_preferences.sql` | Create `retailer_locations`; add canonical categories; map category FKs and dedupe user selections; deactivate legacy category aliases; update/inactivate retailers and insert Jewel-Osco; create `user_product_interests`, `user_selected_locations`, `user_preference_state`; backfill preference state for existing users with server selections. | `0000`–`0008`; existing category/retailer/user tables. |
| 2 | `0010_sources_authorizations_events.sql` | Create `retailer_sources`, `source_authorizations`, `source_authorization_locations`, `source_authorization_events`; checks/indexes; location-retailer validation trigger; append-only audit trigger. No source or authorization seed rows. | `0009` for locations; `retailers`. |
| 3 | `0011_collection_run_coordination.sql` | Precheck legacy runs; alter `catalog_collection_runs` with source/authorization/source_type/error columns and composite targets/FKs; create `catalog_collection_run_locations`; create `eligible_sources`; create restricted `create_collection_run` and `add_collection_run_location`; add provenance guard trigger; revoke PUBLIC function execute. | `0010`; existing runs table. |
| 4 | `0012_catalog_extraction_provenance.sql` | Precheck legacy catalog rows; create `source_artifacts`, `source_pages`, `extraction_attempts`; alter `retailer_listings` for location and versioned uniqueness; create `extraction_candidates`; alter `price_observations` and `promotions` for location/source/artifact/page/attempt/candidate/regular-price provenance; add composite FKs/indexes; replace listing FKs; update history guards; add provenance triggers. | `0009` locations; `0011` runs and restricted functions; existing listings/observations/promotions. |
| 5 | `0013_generation_snapshot_contract.sql` | Precheck legacy request-retailer rows; alter `deal_generation_request_retailers` for location snapshot/source/authorization/unavailable reason; add `generated_collections.saved_at`; add item location/source/authorization/artifact/page/attempt/candidate/attribution/reliability/ranking/comparison/display-order fields and checks/indexes; add header and item snapshot guards. | `0009`, `0010`, `0011`, `0012`; existing generation tables. |
| 6 | Deployment/ops step (not a Drizzle migration) | Apply role grants/revokes to the named runtime and operator roles; verify `PUBLIC` has no function execute; verify runtime cannot insert runs/run-locations or write permission tables; verify operator can run approval/audit path. | All migrations; Neon roles exist. |

**Within-migration order for `0012`:** alter `retailer_listings` first, create `source_artifacts`, create `source_pages`, create `extraction_attempts`, create `extraction_candidates`, then alter `price_observations`, then `promotions`. This satisfies FK targets.

**Within-migration order for `0013`:** alter request-retailer rows, alter collections header, add item columns/FKs/checks/indexes, then create guards.

**Coordination consistency:** the retailer partial unique index stays unchanged. The new helper scope is still `retailerId` plus explicit `runId`; do not add a source-scoped lock. Inngest key `collection:<retailerId>` is a later application guard, not a migration object.

---

## 8. Existing-data compatibility and backfill strategy

### 8.1 Precheck expectations

Run these checks on the target local/Neon dev branch before applying migrations. Production is expected to have no live catalog collection, no runs, no artifacts, and no server saved collections from the new model.

| Data | Expected state | If incompatible rows exist |
| --- | --- | --- |
| `retailers` | `marianos`, `garden-fresh`, `walmart`, `target` seeded; no `jewel-osco` | Migration inserts/updates as designed. Historical Walmart/Target rows stay referenced. |
| `categories` | Ten legacy rows | Insert new canonical rows; map FKs; deactivate aliases. |
| `canonical_products`, `retailer_listings`, `price_observations`, `promotions` | No production catalog rows; dev/test data may exist | No location/source/provenance can be proven. Stop migration and obtain owner approval to archive/delete dev/test rows. Do not assign a default location or fake source/authorization. |
| `catalog_collection_runs` | No production rows | Do not invent `source_id`/`authorization_id`. Archive/delete dev runs under approved cleanup before setting `NOT NULL`. |
| `deal_generation_request_retailers` | No rows lacking a selected location | Stop and obtain cleanup approval; do not invent a default store. |
| `generated_collections` / items | Possibly none; old demo/test rows may exist | Do not infer saved state. Keep `saved_at` null; new location/provenance fields stay null for legacy rows. If the owner wants legacy rows removed, archive/delete under approved cleanup. |
| Better Auth tables | Owned by Better Auth | No change. Profile trigger from `0007` stays in place. |

### 8.2 Category and preference backfill

- Insert canonical category rows before mapping.
- Map all category FK columns listed in section 3.2 in one transaction. For `user_selected_categories`, map each legacy row to the canonical category ID and keep one row per `(user_id, canonical_category_id)`; add a temporary mapping table or CTE inside the migration, not a permanent table.
- Deactivate legacy category rows only after all FK mappings complete. If any reference cannot be mapped, stop.
- `user_preference_state`: insert one row for each user who already has a `user_selected_retailers` or `user_selected_categories` row, with `preferences_initialized_at = now()` at migration time. Users with no server selections remain uninitialized so explicit browser import can run. Do not mark uninitialized users as imported.
- Existing Walmart/Target selections remain rows but are out-of-scope by registry/read rules; do not silently delete user data. Existing users with selections but no `user_selected_locations` get `location_required` on generation and must choose a location explicitly.
- No location rows are seeded without a known, approved store. No source rows or authorization rows are seeded. No default location or fabricated authorization is created.

### 8.3 Not-null cutover

Because approved production data is expected to be empty for the new model, migrations can add required columns after prechecks. If a target database contains legacy rows, the migration must abort with a clear error rather than guess values. For a large future production table, use an expand/backfill/contract sequence; that is not needed for the expected M1 target data.

---

## 9. Rollback considerations

- **Before applying:** take a Neon branch/backup or use a disposable dev branch. Verify `drizzle/meta/_journal.json` and migration ordering. Test on a fresh database and on a copy of dev data.
- **Forward-only safety:** do not write down migrations that delete audit events, authorization history, saved snapshots, price/promotion history, or run provenance. Permission and audit history must remain append-only.
- **Schema rollback before live data:** dropping new tables/functions on a disposable dev branch is acceptable. Restore the branch for a failed migration test. On a shared/production database, use a compensating migration and owner approval; do not manually disable permission guards to make code work.
- **Seed rollback:** do not reactivate Walmart/Target or enable sources as a rollback shortcut. If a reference change must be corrected, make a new reviewed migration with explicit retailer scope approval.
- **Function/grant rollback:** restore only deliberate grants. Never grant runtime direct write access as a rollback fix. Keep `PUBLIC` execute revoked on restricted functions.
- **Snapshot triggers:** do not drop the snapshot guard for normal fixes. The owner-approved permission redaction path is the only intended exception and must be audited.
- **Data loss limits:** dropped snapshots or audit rows cannot be restored from code; backups/branch retention are the recovery path. State this in the migration runbook.

---

## 10. Required tests and acceptance criteria

No tests are implemented by M1. These are required cases for the implementation milestone. Use synthetic fixtures and local test doubles; no live retailer/provider calls.

### 10.1 Reference, locations, and preferences

- Fresh migrations `0000`–`0013` apply cleanly. Reference tests assert exactly the three in-scope retailers are active, Walmart/Target inactive, Sam's absent, Garden Fresh display name updated, and Jewel-Osco present.
- Canonical categories: all eleven active; legacy aliases inactive; FK mapping for products, listings, lists, user selections, and snapshot IDs correct; duplicate `meat` + `seafood` user selection collapses to one canonical row; snapshot `category_slug` text not silently rewritten.
- Locations: unique retailer/slug and external ID; composite FKs reject a listing/selection/request using another retailer's location; no default column or fallback; inactive location cannot be selected or used for a new run.
- Preferences: `PUT`/import replacement is all-or-nothing. A missing, inactive, or unauthorized location for one retailer rolls back changes for all retailers; a validation error after valid fields changes no rows; concurrent requests serialize through state-row lock; repeated import is idempotent; initial state backfill prevents automatic browser overwrite; uninitialized user import is explicit; cross-retailer location rejected; unique normalized interest rejects duplicate; interest limit and label length checks reject invalid payloads; server state wins after initialization.

### 10.2 Sources, permissions, and audit

- Defaults: source created with `is_enabled = false`, `status = 'pending'`, all authorization flags `false`; no migration seed creates an approved authorization or enabled source.
- Source status/enable checks reject inconsistent combinations; source `config` non-object rejected; location-retailer trigger rejects cross-retailer authorization location.
- Authorization: version unique; only one `approved` non-superseded row per source; approved row requires approver/evidence; retention/AI/derived-storage dependency checks hold; `eligible_sources` excludes pending, suspended, expired, review-overdue, revoked, excluded, superseded, and disabled rows; date boundaries tested.
- Audit: `source_authorization_events` rejects UPDATE/DELETE; audit insert failure rolls back the permission change; runtime role cannot write source/authorization/event tables.
- Runtime privilege test: runtime role cannot directly `INSERT` into `catalog_collection_runs` or `catalog_collection_run_locations`, cannot update/delete authorization records, and can only execute the granted restricted functions.

### 10.3 Collection runs and coordination

- `create_collection_run` succeeds only with an enabled active source, current approved/effective/not-expired/not-review-overdue authorization, active locations belonging to the retailer, at least one location, no duplicate inputs, and complete authorization coverage. Empty, duplicate, cross-retailer, inactive, uncovered, expired, suspended, revoked, or superseded inputs fail; no partial run or location rows commit.
- Direct inserts by runtime are denied. Existing partial unique index allows one active run per retailer and blocks a second source or location. `23505` path reloads the existing run.
- Queued location addition: function requires queued status and coverage; locks parent run. Race test with concurrent claim: either the worker sees every added location after the extension commit, or the extension sees `running` and returns the busy/waiting branch. No lost location.
- Helpers: claim/reclaim lock the run row; expired vs unexpired leases; attempt count increments on reclaim; stale attempt heartbeat/finalize rejected; finish requires running + matching attempt; catalog write fence rejects stale/cancelled/revoked/expired worker; terminal timestamp/lease checks hold.
- Inngest event behavior is later M5/M6; schema tests only verify lock/lease invariants.

### 10.4 Catalog, extraction, and snapshots

- Listings: location-scoped unique source key and external ID; cross-retailer location FK rejected; same product at two stores creates two listings; old location-less rows are not fabricated.
- Provenance: artifact/run/source/authorization consistency FKs reject mismatches; page/attempt/candidate triggers reject cross-run/cross-artifact/cross-location links; candidate location must be in run locations; accepted candidate requires a listing at the same location; promotion linked regular-price observation must match listing/run/location/retailer and reliability.
- History guards: observation UPDATE/DELETE rejected; promotion term UPDATE/DELETE rejected; lifecycle fields allowed; FK-driven `SET NULL` on allowed provenance pointers works; direct provenance changes rejected.
- Snapshots: new collection has `saved_at IS NULL`; Save sets it once and only changes name; repeated Save is idempotent per request; item display fields cannot be updated; traceability `SET NULL` works; direct item DELETE rejected; cascade delete with collection works; ranking/comparison JSON object checks hold; location/source/authorization provenance copied; legacy rows remain nullable and are not inferred as saved.
- Precheck tests: migration aborts with a clear message when legacy runs/catalog/request rows cannot be mapped; no fake authorization/location is created.

### 10.5 Migration and rollback checks

- Apply migrations on a fresh test database; verify all constraints/indexes exist and seed counts match expectations. Apply on a dev snapshot with incompatible rows and verify the precheck stops before destructive changes. Verify branch restore/rollback procedure and that rollback does not reactivate out-of-scope retailers or enable sources.

---

## 11. Unresolved owner decisions and approvals

### 11.1 Settled DC3.8 decisions applied (not reopened)

- D1 retailer scope: Mariano's, Garden Fresh Market, Jewel-Osco only; Walmart/Target inactive; Sam's Club excluded.
- D2 one explicitly user-selected location per retailer; no default fallback; location-scoped listings, pricing, runs, requests, ranking, comparison, and snapshots.
- D3 canonical category vocabulary and legacy mappings.
- D4 server preferences and selected locations authoritative; explicit confirmed browser import; atomic save/import; demo collections separate.
- D5 retailer-scoped active-run lock; one source per run; explicit run locations; restricted complete-set run creation; row-locked queued extension; attempt fencing; retailer Inngest key.
- D6 DC3.3 permission gate authoritative; DB restricted functions final guard; default deny; public availability never permission; expiry/revocation immediate; no scheduled enforcement dependency.

### 11.2 M1 schema choices that need owner approval

1. Approve this schema contract and generated migration diff, including new tables, columns, composite FKs, checks, indexes, and triggers.
2. Approve `source_authorization_events` and the append-only audit requirement (DC3.3 gap).
3. Approve snapshot schema additions: `saved_at` as preview/saved discriminator, `display_order`, `ranking`/`comparison` JSONB metadata, and immutable snapshot/item triggers.
4. Approve the controlled removal-profile column/values (`hide_current`, `hide_redact_snapshots`, `purge_derived`, `full_takedown`) and the future administrative redaction/removal path.
5. Approve the deployment prerequisite of separate non-owner runtime and operator roles, including role names and grant ownership.

### 11.3 Remaining product/legal/operational decisions (not settled by M1)

- Supported store list for each retailer and whether any disabled source registry rows should be seeded; no guessed locations/sources.
- Source priority policy for the three retailers and conflict precedence when multiple approved sources overlap.
- Stale fallback UX: withhold stale-only branches or show labeled stale data without verified savings.
- Prohibited and age-restricted item policy.
- Takedown, redaction, and backup handling on revocation/narrowing; retention of audit and provenance under each removal profile.
- Exact TTLs, retry/timeout/budget values, cache policy, approved production AI/OCR model/processor, raw storage provider, and storage/retention configuration.
- Legacy demo saved-collection UX; demo collections remain separate and are not migrated.
- Ranking/comparison final policy confirmation (baseline weights and missing-price behavior) and API operational details (rate limits, CSRF/CORS, idempotency conflict handling, provenance exposure).
- Evidence document storage, approval workflow, separation of duties, and operator audit access.
- Retention for rejected/unverified candidates and raw model output; partial-run publication policy.
- Whether preference API idempotency needs stored replay responses beyond the atomic replace semantics and state-row lock.

External blockers remain separate: no written retailer permission, no approved data-access/source contract, no approved production model/OCR, and no approved production storage/retention arrangement. No engineering decision here substitutes for those approvals.

---

## 12. Files reviewed and no-implementation confirmation

**Reviewed:** `src/db/schema/*` (`auth.js`, `reference.js`, `users.js`, `catalog.js`, `collections.js`, `generation.js`, `lists.js`, `helpers.js`, `index.js`); `src/db/client.js`, `src/db/seed.js`, `src/db/collection-runs.js`; `drizzle/0000`–`0008` and `drizzle/meta/_journal.json`; `docs/database-foundation.md`; DC3.2, DC3.3, DC3.5, DC3.7, DC3.8; current tests that encode schema expectations.

**No implementation or live change:** This document is the only file created. No application code, schema file, migration, seed, dependency, database content, environment variable, deployment configuration, or live infrastructure was changed. No retailer or provider was contacted. No source was enabled. No migration was generated or applied. No commit or push was made.
