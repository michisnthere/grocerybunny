# M1 — Reference and Schema Contract

**Status:** Revised design and schema contract for independent technical re-review after the two final technical findings (removal worker reliability and protected history mutation authorization) and the owner decisions recorded in `docs/architecture/owner-design-decisions.md` (OD-16 through OD-20). This is a design document, not executable SQL and not PostgreSQL-verified SQL. Design-only milestone. No schema file, migration, seed, database, application code, dependency, environment variable, or deployment configuration was changed. No migration was applied. The correction baseline is `main` at commit `0113e8791f76e5a2453461bf960b70d214c7f7dd`. The prior review-finding correction is committed and pushed as that commit. This final correction pass edits only this document; its commit is recorded in git history.

**Date:** 2027-01-02

**Authority:** The owner decisions in `docs/architecture/owner-design-decisions.md` and DC3.8 are the decision baseline. This document turns DC3.8 D1–D6, the owner decisions, and the DC3.2 model into a concrete M1 schema contract. Where an owner decision and an older DC3 or draft statement differ, the owner decision wins. Older DC3.5 and DC3.8 statements about extra top-level categories and public or commercial display permissions are superseded for M1 by OD-19 and the latest owner decisions.

**Scope:** Retailer/category reference data, locations, sources and versioned authorizations, collection runs, server-side preferences, catalog/extraction provenance, generated collection snapshots, database guards, migration order, data compatibility, rollback, and acceptance tests.

**Settled baseline used throughout:**

- D1: Mariano's, Garden Fresh Market, Jewel-Osco are the V1 retailers. Walmart and Target are inactive. Sam's Club is excluded.
- D2: One explicitly household-selected location per retailer. No default location. Use the household's 60089 reference area, with Mariano's Lake Zurich confirmed and nearest suitable Garden Fresh Market and Jewel-Osco locations subject to household confirmation.
- D3: Exactly nine canonical top-level categories: `produce`, `meat-seafood`, `dairy-eggs`, `bakery`, `pantry`, `frozen-foods`, `snacks`, `beverages`, `household-essentials`. Product names and individual preferences belong beneath these nine groupings.
- D4: One shared household account. Server preferences and selected locations are authoritative. Browser import is explicit, confirmed, validated, atomic, and idempotent.
- D5: One active run per retailer. One source per run. A run has explicit locations. Retailer-scoped lock and helpers remain.
- D6: DC3.3's permission gate is authoritative. Database functions enforce run creation and complete location coverage. Public and commercial display permissions are outside V1 and are not schema fields.
- D7: Generated deal items are the household shopping list. Check-off state is household-created state integrated into generated items; it does not extend retailer-data retention.
- D8: V1 is private household use only. No public registration, public views, public collections, or public deal pages exist. Authentication and session ownership checks still apply to every private resource operation.
- D9: A valid, complete removal profile is mandatory before an authorization is approved or activated. Null, missing, or unsupported profiles never enable collection.
- D10: Retention limits: original flyer files at most 7 days; extracted retailer data at most 30 days; price observations at most 30 days; shorter source, contractual, or legal limits win.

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
| Reference and preferences | `retailers`, `categories`, `user_profiles`, `user_selected_retailers`, `user_selected_categories` | `retailers` seeded with Mariano's, Garden Fresh, Walmart, Target. No Jewel-Osco. `categories` seeded with `produce`, `dairy`, `meat`, `seafood`, `bakery`, `pantry`, `frozen`, `beverages`, `snacks`, `holiday`. Preferences are only retailer/category selections and `user_profiles` display settings. `user` and `user_id` mean the single shared household account. No product interests, selected locations, or preference-state table. |
| Catalog | `canonical_products`, `retailer_listings`, `product_match_candidates` | Listings are unique by `(retailer_id, source_key)` and `(retailer_id, external_id)` only. No location scope. No source-key version. |
| Collection and offers | `catalog_collection_runs`, `price_observations`, `promotions` | Runs have the retailer-scoped partial unique index `catalog_collection_runs_one_active_per_retailer`. Lease checks exist from `0007`. No source, authorization, location, or run-location tables. Observations/promotions have no location, source, artifact, page, attempt, or candidate provenance. History guard triggers are in `0007`. |
| Generation | `deal_generation_requests`, `deal_generation_request_retailers`, `generated_collections`, `generated_collection_items` | Request-retailer rows have no location/source/authorization. Collections have no preview/saved state or ranking/comparison metadata. Items copy display values but have no location, source, authorization, page, attribution, disclaimer, reliability, ranking, or comparison fields. Composite ownership FK exists from `0007`. |
| Lists | `grocery_lists`, `grocery_list_items` | Retain only for household-authored manual or custom lists that are distinct from generated deals. Generated deals do not get copied into these tables; their check-off state belongs to `generated_collection_items`. Category references need canonical mapping during the category migration. |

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
| Snapshots | No preview/saved split, saved snapshot guard, location/source/authorization provenance, ranking/comparison metadata, shopping check-off state, retailer-data retention deadline, or redaction state. |
| Audit | DC3.3 requires `source_authorization_events`; it does not exist. |
| Retail presentation | Older drafts include public and commercial display flags. V1 is private household use only and has no such permission fields. |

---

## 2. Design rules and conventions

- Keep Better Auth tables and their ownership unchanged. Application tables reference `user.id`; do not duplicate auth tables. In V1, `user` and `user_id` mean the single shared household account. Do not add member, profile, or membership tables. Authentication, session verification, and ownership checks still apply.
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

There are **exactly nine** canonical top-level categories. Use these nine slugs and names consistently in the schema contract and in the suggested catalog (`src/data/productCatalog.js`). Do not add a tenth top-level category. Keep existing `categories` columns/checks (`slug`, `name`, `sort_order`, `is_active`).

| Canonical slug | Name | Sort order | Existing row? |
| --- | --- | --- | --- |
| `produce` | Produce | 10 | Existing |
| `meat-seafood` | Meat, poultry & seafood | 20 | New; replaces `meat` + `seafood` |
| `dairy-eggs` | Dairy & eggs | 30 | New; replaces `dairy` |
| `bakery` | Bakery & bread | 40 | Existing; update name |
| `pantry` | Pantry & cooking essentials | 50 | Existing; update name |
| `frozen-foods` | Frozen foods | 60 | New; replaces `frozen` |
| `snacks` | Snacks & sweets | 70 | Existing; update name |
| `beverages` | Beverages | 80 | Existing |
| `household-essentials` | Household essentials | 90 | New |

**Legacy row handling:** Keep legacy rows `meat`, `seafood`, `dairy`, `frozen`, `holiday` for history/reference, but set `is_active = false` after mapping references. Do not delete them. No other top-level category is canonical or active.

**Required mapping table (migration `0009`):**

| Legacy DB slug | Canonical slug | Mapping rule |
| --- | --- | --- |
| `meat` | `meat-seafood` | Map every FK reference. |
| `seafood` | `meat-seafood` | Map every FK reference. If a row/user has both legacy IDs, deduplicate to one canonical row. |
| `dairy` | `dairy-eggs` | Map every FK reference. |
| `frozen` | `frozen-foods` | Map every FK reference. |
| `holiday` | No automatic mapping | Legacy alias only. Leave inactive. If any FK reference exists, stop the migration and require classification into one of the nine categories. Do not invent a mapping. |
| All other existing slugs | Same slug | No change; update canonical display names as shown above. |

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
| `authorization_basis` | `text` | no | `CHECK IN ('written_permission','terms_assessment','manual_household_retrieval')`. Record the actual basis; never record a terms assessment as written permission. |
| `supersedes_authorization_id` | `uuid` | yes | Composite FK `(supersedes_authorization_id, source_id)` → `source_authorizations(id, source_id)` ON DELETE RESTRICT. Trigger requires the referenced row to belong to the same source and have a smaller `version` (`old.version < new.version`). |
| `effective_at` | `timestamptz` | no | Permission start. |
| `expires_at` | `timestamptz` | yes | `CHECK (expires_at IS NULL OR expires_at > effective_at)`. |
| `review_due_at` | `timestamptz` | yes | `CHECK (review_due_at IS NULL OR review_due_at > effective_at)`. |
| `approved_by`, `evidence_type`, `evidence_reference`, `evidence_sha256`, `evidence_notes` | text/char(64) | yes | Approved rows require non-blank reviewer (`approved_by`), non-blank `evidence_reference`, and valid `evidence_type`. `evidence_type IN ('written_agreement','partner_contract','written_consent','terms_assessment','manual_household_retrieval_assessment','other')`. For `terms_assessment` and `manual_household_retrieval_assessment`, `evidence_notes` must be non-blank and must describe the assessed terms, access method, and limits. Hash is 64 lowercase hex when present. `approved_by` records the reviewer of the evidence; it does not claim that the retailer signed an agreement. |
| Activity flags | `boolean` | no | All default `false`: `retrieval_allowed`, `on_demand_allowed`, `automated_retrieval_allowed`, `temporary_storage_allowed`, `rendering_allowed`, `text_extraction_allowed`, `ocr_allowed`, `ai_processing_allowed`, `raw_storage_allowed`, `derived_storage_allowed`, `price_history_allowed`, `saved_snapshot_allowed`, `export_allowed`, `cross_retailer_comparison_allowed`, `image_display_allowed`, `image_hotlink_allowed`, `image_cache_allowed`, `conditions_text_allowed`. There are no public or commercial display permission fields in V1. |
| `allowed_ai_processors` | `text[]` | no | Default `'{}'`. No blank entries. |
| `raw_retention_hours` | `integer` | yes | Required when `raw_storage_allowed = true`. `CHECK > 0 AND <= 168` (maximum 7 days). |
| `page_image_retention_hours` | `integer` | yes | `CHECK > 0 AND <= 168` when present (maximum 7 days for source page images). |
| `derived_retention_days` | `integer` | yes | Required when `derived_storage_allowed = true` or `saved_snapshot_allowed = true`. `CHECK > 0 AND <= 30` (maximum 30 days for extracted retailer data). |
| `price_history_retention_days` | `integer` | yes | Required when `price_history_allowed = true`. `CHECK > 0 AND <= 30`. |
| `attribution_text`, `disclaimer_text`, `removal_instructions`, `restrictions_notes` | `text` | yes | Operator-facing/display text; never expose sensitive notes to users. |
| `default_removal_profile` | `text` | yes | Nullable only while `status = 'pending'`. Must be one of the proposed values `hide_current`, `hide_redact_snapshots`, `purge_derived`, `full_takedown` until the owner approves a profile catalog. A null, blank, incomplete, or unsupported value prevents approval, activation, reinstatement, and eligibility. There is no implicit default and no fallback. |
| `superseded_at` | `timestamptz` | yes | Set when a newer version replaces this row. |
| `created_at`, `updated_at` | `timestamptz` | no | Standard audit columns. |

**Additional checks:**

- `ai_processing_allowed = false OR cardinality(allowed_ai_processors) > 0`.
- `price_history_allowed = false OR (derived_storage_allowed = true AND price_history_retention_days IS NOT NULL AND price_history_retention_days <= 30)`.
- `saved_snapshot_allowed = false OR (derived_storage_allowed = true AND derived_retention_days IS NOT NULL AND derived_retention_days <= 30)`.
- `derived_storage_allowed = false OR (derived_retention_days IS NOT NULL AND derived_retention_days > 0 AND derived_retention_days <= 30)`.
- `raw_storage_allowed = false OR (raw_retention_hours IS NOT NULL AND raw_retention_hours > 0 AND raw_retention_hours <= 168)`.
- Basis/evidence check: `authorization_basis IN ('written_permission','terms_assessment','manual_household_retrieval')`; `manual_household_retrieval` requires `on_demand_allowed = true` and `automated_retrieval_allowed = false`; it never permits unattended recurring crawling, bulk collection, access-control bypass, or reuse outside the household.
- Basis/evidence consistency: `written_permission` requires `evidence_type IN ('written_agreement','partner_contract','written_consent')`; `terms_assessment` requires `evidence_type = 'terms_assessment'`; `manual_household_retrieval` requires `evidence_type = 'manual_household_retrieval_assessment'`; assessment types require non-blank `evidence_notes`.
- Approved check: `status <> 'approved' OR (approved_by IS NOT NULL AND length(trim(approved_by)) > 0 AND evidence_type IS NOT NULL AND evidence_type <> 'other' AND evidence_reference IS NOT NULL AND length(trim(evidence_reference)) > 0 AND default_removal_profile IS NOT NULL AND default_removal_profile IN ('hide_current','hide_redact_snapshots','purge_derived','full_takedown'))`.
- Non-pending check: `status = 'pending' OR (default_removal_profile IS NOT NULL AND default_removal_profile IN ('hide_current','hide_redact_snapshots','purge_derived','full_takedown'))`. No approved, suspended, expired, revoked, or excluded row exists without a supported profile.
- Query-source check: a row cannot be `status = 'approved'`, `status = 'suspended'`, or eligible unless `default_removal_profile` is non-null and supported. A pending row may temporarily have a null profile, but a controlled transition must set one before approval. An unsupported value fails the table check. No default value is allowed.

**Keys and indexes:**

- `UNIQUE (source_id, version)`.
- Partial `UNIQUE (source_id) WHERE superseded_at IS NULL AND status IN ('approved','suspended')` (at most one non-superseded current or suspended version per source; approval of a newer version supersedes a prior suspended version in the same transaction).
- `UNIQUE (id, source_id)` as the target for composite FKs (run/request-retailer/artifact).
- Index `(source_id, status, effective_at DESC)`, `(expires_at)`, `(review_due_at)`, `(supersedes_authorization_id)`.

**Source type coverage:** V1 binds source type by `source_id` → `retailer_sources.source_type`. Do not add a separate source-type allowlist column unless a future agreement permits multiple source types under one source.

**Immutable approved versions:** scope fields, authorization basis, evidence fields, dates, source link, version number, retention fields, and `default_removal_profile` are immutable once the row has been approved or has left `pending`. Scope or evidence changes create a new version; they do not edit the old version. Only status lifecycle changes and `superseded_at` may change through the controlled operator functions. Location rows for an approved, suspended, expired, revoked, excluded, or superseded version are also immutable. A pending version may have its locations and removal profile changed only through controlled operator functions with audit events. A pending version may be approved only after a non-null supported removal profile is set.

**Removal profile contract:** the profile is part of the authorization, not an optional note. Owner decisions OD-02 and OD-03 set the mandatory baseline below. Every removal profile must satisfy every baseline item. A profile may add stronger cleanup, but no profile may weaken any baseline item.

**Mandatory baseline (owner-approved requirement for every profile):**

1. Stop affected collection immediately. No new run may start. Queued or running work bound to the affected authorization must stop before its next protected operation or write.
2. Make affected retailer-derived data unavailable immediately in every read path.
3. Remove or redact affected retailer-derived information from active catalogs and saved collections in the database transaction. Deny cached and read access immediately and enqueue cache invalidation for the external cleanup worker. A read path must not show old prices, promotion conditions, images, or other retailer content, even while cache cleanup is pending or failed.
4. Preserve collection identity, unaffected deals, and household-created shopping state.
5. Explain why an affected deal was removed with a safe reason. Do not expose old prices, promotion conditions, or retailer content.
6. Record the change and its audit evidence, and enqueue any external cleanup that the database cannot perform. External object deletion and cache invalidation are durable and asynchronous; they are never represented as complete inside the database transaction (see below).
7. Require a valid, complete profile before approval or activation. A missing, null, blank, incomplete, or unsupported profile blocks approval, activation, reinstatement, and eligibility. There is no default profile.

**Proposed profile options (technical implementation choices, not owner-approved names or requirements):**

| Proposed profile | Additional behavior beyond the mandatory baseline |
| --- | --- |
| `hide_current` | No stronger immediate database purge. The baseline still stops collection, denies reads, removes or redacts affected active catalog and saved-collection fields, and enqueues cache invalidation. Other affected derived rows remain only until their ordinary retention deadline. |
| `hide_redact_snapshots` | Baseline plus immediate clearing of all optional saved-snapshot provenance pointers and replacement of saved retailer content with placeholders. |
| `purge_derived` | Baseline plus immediate purge of affected derived catalog rows, price observations, promotions, candidates, raw model output, and artifacts in dependency order, subject to minimal audit evidence. |
| `full_takedown` | Baseline plus `purge_derived`, and enqueue immediate external deletion of affected raw files, page images, storage objects, and caches instead of waiting for their ordinary deadlines. The durable cleanup sequence still applies. |

A profile applies to the data and artifacts governed by that authorization. A profile that cannot be executed for an authorization's flags or storage modes is invalid. Validation occurs in `operator_approve_authorization`, `operator_set_pending_removal_profile`, `operator_activate_source`, and `operator_reinstate_authorization`. The four names and detailed differences are proposed implementation choices only. The owner has approved the mandatory baseline and the requirement for a valid profile, not this profile catalog. Until the owner approves a catalog, no profile name may be treated as owner-approved or implemented.

**Durable asynchronous external cleanup:** PostgreSQL cannot atomically delete external B2 objects or invalidate external caches inside the same database transaction. The required sequence is:

1. One database transaction disables the affected authorization/source, blocks further access, sets immediate read-denial/redaction state, and cancels or blocks affected runs.
2. The same transaction performs the required immediate database-side removal or redaction, and records a durable removal operation/outbox entry with its steps. The transaction must not claim that external deletion or cache invalidation is complete.
3. A separate cleanup worker claims due operations under a database lease with a fencing generation (section 4.20), deletes external objects, and invalidates caches. It records progress and failure state, renews or loses its lease, and retries safely.
4. Every operation and step is idempotent, retryable, and auditable. Duplicate delivery must not fail or delete unrelated data. The outbox records enough identity to target only the affected objects, caches, and audit reference; it stores no retailer content.
5. Read paths deny access from the database state immediately, even while external cleanup is pending or has failed. External completion never grants access or restores data.

See section 4.20 for the conceptual `source_removal_operations` and `source_removal_steps` records and section 5.10 for the cleanup path.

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
- Pending-version rows can be inserted, replaced, or removed only by the controlled operator function; each change writes an audit event with old and new location IDs. Rows for a version that is approved or has left `pending` are immutable. A location-scope change for an approved source requires a new pending version.

### 4.5 `source_authorization_events` (new; DC3.3 audit gap)

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `occurred_at` | `timestamptz` | no | Default `now()`. |
| `actor_type` | `text` | no | `CHECK IN ('owner','operator','system')`. |
| `actor_id` | `text` | no | Non-blank operator/owner/system identifier; never a secret. |
| `action` | `text` | no | `CHECK IN ('source_created','version_created','scope_updated','removal_profile_updated','approved','superseded','activated','approval_denied','suspended','reinstated','expired_marked','revoked','excluded','takedown_started','takedown_step','takedown_completed','retention_purged','verification_failed','activation_refused','location_deactivated')`. |
| `source_id` | `uuid` | no | FK → `retailer_sources.id` ON DELETE RESTRICT. |
| `authorization_id` | `uuid` | yes | FK → `source_authorizations.id` ON DELETE RESTRICT; composite FK `(authorization_id, source_id)` → `source_authorizations(id, source_id)` ON DELETE RESTRICT. Null only when no version applies. |
| `from_status`, `to_status` | `text` | yes | Status before/after, when applicable. |
| `changed_fields` | `jsonb` | no | Default `'[]'`; `CHECK (jsonb_typeof(changed_fields) = 'array')`. Bounded changed scope keys/old/new values. No evidence content or raw data. |
| `reason_code`, `reason_text` | `text` | yes | Short internal reason. |
| `evidence_reference` | `text` | yes | Snapshot for approval events. |
| `evidence_sha256` | `char(64)` | yes | Lowercase hex check when present. |
| `removal_profile` | `text` | yes | Same value check as `default_removal_profile` when present. Required for activation, approval, reinstatement, and takedown-related events. |
| `command_version`, `git_commit`, `trace_id` | `text` | yes | Operator command/version/trace metadata. |

**Rules:** append-only trigger rejects UPDATE and DELETE for all callers; an owner/migration may disable the trigger only under an explicit legal retention process. Runtime and operator roles have no direct INSERT permission. Every authorization or source mutation must call a controlled operator function in section 5.8, which writes the mutation and its audit event in one transaction. A failed audit insert rolls back the whole permission change. Index `(source_id, occurred_at DESC)`, `(authorization_id, occurred_at DESC)`, `(action)`.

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

**Run behavior on permission change:** a run keeps its historical `authorization_id` as provenance, but that row never grants ongoing permission. Execution requires the run's authorization to be the source's current approved, non-superseded version. Revocation, suspension, exclusion, expiry, or approval of a superseding/narrowing version cancels queued and running runs bound to the old version in the same operator transaction. A new version never silently takes over an old run. The worker re-checks current permission before every protected operation.

### 4.7 `catalog_collection_run_locations` (new)

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `run_id` | `uuid` | no | FK → `catalog_collection_runs.id` ON DELETE CASCADE. |
| `location_id` | `uuid` | no | FK → `retailer_locations.id` ON DELETE RESTRICT. |
| `created_at` | `timestamptz` | no | Default `now()`. |

- PK `(run_id, location_id)`. Index `(location_id)`.
- Direct INSERT/UPDATE/DELETE is revoked from the runtime role. Only the restricted run-creation and queued-location functions write this table from application code.
- The creation function validates the complete set before commit. A run must have at least one location.
- Trigger `validate_run_location_scope` rejects any inserted or updated run-location row when the location does not belong to the run's retailer, is not active, or is not in `source_authorization_locations` for the run's `authorization_id`. The parent run must still be `queued` when a location is added.
- A queued run may gain a covered location only through `add_collection_run_location`, which locks the parent run row `FOR UPDATE`, requires `status = 'queued'`, and rechecks current authorization coverage. The claim helper takes the same lock first, so claim and location extension cannot interleave.

### 4.8 `retailer_listings` (modified)

| New column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `location_id` | `uuid` | no | FK → `retailer_locations.id` ON DELETE RESTRICT. Composite FK `(location_id, retailer_id)` → `retailer_locations(id, retailer_id)`. |
| `source_key_version` | `integer` | no | Default `1`; `CHECK > 0`. |
| `retention_expires_at` | `timestamptz` | no | Required deadline for the extracted retailer listing. Must be `> created_at` and no later than `created_at + interval '30 days'` and no later than the governing authorization's shorter derived-retention deadline. |

**Uniqueness replacement:** replace `(retailer_id, source_key)` with `(retailer_id, location_id, source_key)`; replace partial `(retailer_id, external_id)` with partial `(retailer_id, location_id, external_id) WHERE external_id IS NOT NULL`.

**Composite targets:** add unique `(id, retailer_id, location_id)` for observations/promotions FKs and `(id, location_id)` for candidate listing FKs. Keep current indexes and add `(location_id, is_active)` and `(retention_expires_at)`.

**Migration note:** do not merge listings across locations. Existing rows without a provable location block the migration (section 7).

### 4.9 `source_artifacts` (new)

Use the DC3.2 fields. Add these FK/index guarantees:

- `collection_run_id` → `catalog_collection_runs.id` ON DELETE RESTRICT; `source_id` → `retailer_sources.id`; `authorization_id` → `source_authorizations.id`.
- Composite FK `(collection_run_id, source_id, authorization_id)` → `catalog_collection_runs(id, source_id, authorization_id)` ON DELETE RESTRICT, so artifact provenance matches its run.
- `UNIQUE (collection_run_id, sha256)`, `UNIQUE (id, collection_run_id)` for composite child FKs.
- Checks: `sha256` and optional hashes are lowercase 64 hex; `byte_size >= 0`; `http_status BETWEEN 100 AND 599` when present; `page_count >= 0` when present; `document_valid_until >= document_valid_from` when both present; `raw_storage_mode IN ('ephemeral','object_storage','not_retained')`; `object_storage` requires non-blank `raw_storage_key`, `raw_retention_expires_at > retrieved_at`, and `raw_retention_expires_at <= retrieved_at + interval '7 days'`; other modes require both null (ephemeral bytes must be deleted no later than run finish, and no later than 7 days after retrieval); `metadata` is a JSON object. A raw artifact deadline must also respect the authorization's shorter `raw_retention_hours`.
- Indexes on `(collection_run_id)`, `(source_id)`, `(authorization_id)`, `(source_id, retrieved_at DESC)`, and `(raw_retention_expires_at) WHERE raw_retention_expires_at IS NOT NULL`.

### 4.10 `source_pages` (new)

Use the DC3.2 fields. Add:

- `UNIQUE (artifact_id, page_number)` and `UNIQUE (id, artifact_id)`.
- `page_number > 0`; dimensions positive when present; optional hash lowercase hex; `page_kind IN ('structured','pdf_text','pdf_page_image','web_image')`; `image_storage_mode` check; `object_storage` requires key, `image_retention_expires_at > created_at`, and `image_retention_expires_at <= created_at + interval '7 days'`; other modes require both null; `metadata` is a JSON object.
- Indexes `(artifact_id)` and `(image_retention_expires_at) WHERE image_retention_expires_at IS NOT NULL`.

### 4.11 `extraction_attempts` (new)

Use the DC3.2 fields. Add:

- Composite FK `(artifact_id, collection_run_id)` → `source_artifacts(id, collection_run_id)` ON DELETE RESTRICT.
- `UNIQUE (collection_run_id, extraction_key)` and `UNIQUE (id, artifact_id)`.
- `page_id` → `source_pages.id` ON DELETE SET NULL; trigger checks that a non-null page belongs to the same artifact.
- `method IN ('structured_adapter','pdf_text_parser','vision_model','manual_review')`; `status IN ('succeeded','failed','rejected')`; `attempt_number > 0`; terminal status requires `finished_at` and `finished_at >= started_at`; `vision_model` requires non-blank `provider`, `model_id`, `prompt_version`, `schema_version`; numeric counters/token/latency checks `>= 0`; cost `>= 0`; raw-output storage mode check and pointer/retention rules, with `raw_output_retention_expires_at <= COALESCE(finished_at, started_at) + interval '30 days'`; hashes lowercase hex; `metadata` JSON object.
- Indexes `(artifact_id)`, `(page_id)`, `(collection_run_id, status)`, `(model_id)`, `(raw_output_retention_expires_at) WHERE raw_output_retention_expires_at IS NOT NULL`.

### 4.12 `extraction_candidates` (new)

Use the DC3.2 fields, including `normalization_version text` (nullable for legacy; required for new writes at application level). Add strong consistency FKs and checks:

- Composite FKs:
  - `(collection_run_id, location_id)` → `catalog_collection_run_locations(run_id, location_id)` (location must be in the run).
  - `(collection_run_id, source_id)` → `catalog_collection_runs(id, source_id)` (source must match run).
  - `(artifact_id, collection_run_id)` → `source_artifacts(id, collection_run_id)`.
  - `page_id` optional simple FK → `source_pages.id` ON DELETE SET NULL; trigger checks page belongs to artifact.
  - Composite FK `(extraction_attempt_id, artifact_id)` → `extraction_attempts(id, artifact_id)` ON DELETE RESTRICT, so the attempt belongs to the same artifact/run.
  - `listing_id` nullable; composite FK `(listing_id, location_id)` → `retailer_listings(id, location_id)` ON DELETE SET NULL (composite target unique `(id, location_id)`), so a resolved listing has the candidate location.
- Unique `(collection_run_id, location_id, candidate_key)`.
- Checks: non-blank candidate key/title; GTIN digits; currency format; date order; valid promotion type; numeric price/quantity checks; `evidence` JSON object; `validation_errors` JSON array; `validation_status IN ('pending','accepted','unverified','rejected')`; accepted requires `listing_id IS NOT NULL`; `reviewed_at IS NULL OR reviewed_by IS NOT NULL`; `normalization_version` non-blank when present; `page_item_index >= 0` when present; confidence 0..1; add `retention_expires_at` as required extracted-data deadline, no later than `created_at + interval '30 days'` and the authorization's shorter derived-retention deadline.
- Indexes per DC3.2: `(collection_run_id, validation_status)`, `(artifact_id)`, `(page_id)`, `(extraction_attempt_id)`, `(listing_id)`, `(location_id)`, `(source_id, created_at)`, `(retention_expires_at)`.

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
| `retention_expires_at` | `timestamptz` | no | Required observation deadline. Must be `> observed_at`, no later than `observed_at + interval '30 days'`, and no later than the governing authorization's shorter `price_history_retention_days`. |

**Foreign keys and uniqueness:**

- Replace listing FK with composite `(listing_id, retailer_id, location_id)` → `retailer_listings(id, retailer_id, location_id)` ON DELETE CASCADE.
- Add `(collection_run_id, location_id)` → `catalog_collection_run_locations(run_id, location_id)` ON DELETE RESTRICT.
- Add `(collection_run_id, retailer_id)` → `catalog_collection_runs(id, retailer_id)` and `(collection_run_id, source_id)` → `catalog_collection_runs(id, source_id)` ON DELETE RESTRICT.
- Add `(artifact_id, collection_run_id)` → `source_artifacts(id, collection_run_id)` ON DELETE RESTRICT.
- Keep `UNIQUE (collection_run_id, listing_id)`.
- Keep `(listing_id, observed_at DESC)`, `(collection_run_id)`; add partial index `(listing_id, observed_at DESC) WHERE regular_price_reliable = true`; add indexes `(source_id)`, `(artifact_id)`, `(page_id)`, `(extraction_candidate_id)`, `(location_id)`, and `(retention_expires_at)`.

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
| `retention_expires_at` | `timestamptz` | no | Required deadline for extracted retailer promotion data. Must be `> observed_at`, no later than `observed_at + interval '30 days'`, and no later than the governing authorization's shorter `derived_retention_days` or `price_history_retention_days`. |

**Foreign keys and indexes:**

- Replace listing FK with composite `(listing_id, retailer_id, location_id)` → `retailer_listings(id, retailer_id, location_id)` ON DELETE CASCADE.
- Add `(collection_run_id, location_id)` → `catalog_collection_run_locations(run_id, location_id)` ON DELETE RESTRICT.
- Add `(collection_run_id, retailer_id)` → `catalog_collection_runs(id, retailer_id)` and `(collection_run_id, source_id)` → `catalog_collection_runs(id, source_id)` ON DELETE RESTRICT.
- Add `(artifact_id, collection_run_id)` → `source_artifacts(id, collection_run_id)` ON DELETE RESTRICT.
- Keep `UNIQUE (collection_run_id, listing_id, fingerprint)` and current indexes. Add `(source_id)`, `(artifact_id)`, `(page_id)`, `(extraction_candidate_id)`, `(regular_price_observation_id)`, `(retailer_id, location_id, status, valid_until)`, partial `(valid_until) WHERE status = 'active'`, and `(retention_expires_at)`.
- Checks: `regular_price_reliable = (regular_price_observation_id IS NOT NULL)`. A promotion cannot be marked reliable with a null observation link, and cannot carry a link while reporting unreliable. Missing or unreliable regular prices keep both the link null and the flag false.
- Trigger `validate_promotion_provenance` checks same page/attempt/candidate consistency as observations. When `regular_price_observation_id` is present, it requires the referenced observation to have `regular_price_reliable = true`, the same `listing_id`, `retailer_id`, `location_id`, and `collection_run_id`, and an `observed_at` on or before the promotion `observed_at` (same-run V1 rule; no cross-run reuse). It also checks both observation and promotion timestamps fall inside the run window (`started_at`/`finished_at`, or `clock_timestamp()` while running).
- History guard update: new provenance/price-reliability/confidence fields are immutable after insert, except allowed FK-driven `SET NULL` on nullable provenance pointers (`page_id`, `extraction_attempt_id`, `extraction_candidate_id`) and the paired `regular_price_observation_id` → null with `regular_price_reliable` → false change described in section 7. Lifecycle updates remain limited to `status`, `last_seen_at`, `superseded_at`, and `updated_at`.

### 4.15 `deal_generation_request_retailers` (modified)

| New column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `location_id` | `uuid` | no | FK → `retailer_locations.id` ON DELETE RESTRICT; composite `(location_id, retailer_id)` → `retailer_locations(id, retailer_id)`. |
| `location_name` | `text` | no | Snapshot of selected location name. |
| `location_address_text` | `text` | yes | Snapshot of formatted address when available. |
| `source_id` | `uuid` | yes | FK → `retailer_sources.id` ON DELETE SET NULL; composite `(source_id, retailer_id)` → `retailer_sources(id, retailer_id)`. |
| `authorization_id` | `uuid` | yes | FK → `source_authorizations.id` ON DELETE SET NULL; composite `(authorization_id, source_id)` → `source_authorizations(id, source_id)`. |
| `unavailable_reason` | `text` | yes | Stable safe code; non-blank when present. |

Keep PK `(request_id, retailer_id)`, current statuses, and existing indexes. Add indexes `(location_id)`, `(source_id)`, `(authorization_id)`. Add check `authorization_id IS NULL OR source_id IS NOT NULL`; trigger `validate_request_retailer_provenance` rejects non-null source/authorization values that do not match the request retailer or where authorization does not belong to the source. Existing rows without a provable location block `NOT NULL`; precheck/cleanup applies.

### 4.16 `generated_collections` (modified)

| New column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `saved_at` | `timestamptz` | yes | `NULL` = preview snapshot; non-null = saved collection. |

Keep one row per request (`UNIQUE (request_id)`), existing ownership FK, status, name, snapshots, warnings, `data_as_of`, `item_count`, `generated_at`, and timestamps. Add partial index `(user_id, saved_at DESC) WHERE saved_at IS NOT NULL`.

**State rule:** no separate state column is needed. `saved_at IS NULL` means preview; `saved_at IS NOT NULL` means saved. Save sets `saved_at` once and may set the name. Rename changes only `name`. `saved_at` cannot return to null. `request_id`, `user_id`, `preferences_snapshot`, `warnings`, `data_as_of`, `item_count`, and `generated_at` are immutable after insert, except that the controlled retention function may clear retailer-derived header metadata (`data_as_of` and retailer-derived warning text) when all retailer data in the collection has expired or been removed. The collection identity, `name`, `saved_at`, preferences snapshot, and shopping item state persist as household-created data.

### 4.17 `generated_collection_items` (modified)

These rows are the household's shopping list when they contain generated deals. Keep existing display columns and checks, with the changes below. Retailer-derived snapshot fields are immutable while `retailer_data_state = 'available'`; shopping state is household-created and independently mutable.

| New column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `display_order` | `integer` | no | Default `0`; `CHECK >= 0`. |
| `location_id` | `uuid` | yes | FK → `retailer_locations.id` ON DELETE SET NULL. Nullable for legacy; new production rows require it while available. |
| `location_name` | `text` | yes | Snapshot display name; retailer-derived. |
| `location_address_text` | `text` | yes | Snapshot address text; retailer-derived. |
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
| `ranking` | `jsonb` | no | Default `'{}'`; `CHECK (jsonb_typeof(ranking) = 'object')`. Bounded ranking metadata: formula/version, score, components, matched interests, conditional flag, 1-based rank. Treated as retailer-derived snapshot metadata and redacted with the item when required. |
| `comparison` | `jsonb` | yes | `CHECK (comparison IS NULL OR jsonb_typeof(comparison) = 'object')`. Optional comparison group/unit-basis/lowest-verified metadata for the saved snapshot. Treated as retailer-derived and redacted when required. |
| `retailer_data_state` | `text` | no | Default `'available'`; `CHECK IN ('available','expired','removed')`. |
| `retailer_data_expires_at` | `timestamptz` | yes | Deadline for retailer-derived snapshot fields. Required for new production rows while available; nullable only for legacy rows. Must be no later than `created_at + interval '30 days'` and no later than the governing authorization's shorter `derived_retention_days` / `price_history_retention_days` deadline. |
| `retailer_data_removed_at` | `timestamptz` | yes | Set by the controlled retention/removal function when retailer-derived fields are redacted. |
| `unavailable_reason` | `text` | yes | Safe household-facing code such as `expired`, `permission_removed`, or `data_removed`; never contains retailer content. |
| `shopping_checked` | `boolean` | no | Default `false`. Household-created check-off state. |
| `shopping_checked_at` | `timestamptz` | yes | Set when checked; cleared when unchecked. |
| `shopping_quantity` | `numeric(10,3)` | no | Default `1`; `CHECK > 0`. Household-created. |
| `shopping_notes` | `text` | yes | Household-created note. |
| `shopping_updated_at` | `timestamptz` | yes | Database-time timestamp of the last shopping-state update. |

**Checks:** keep existing checks, relaxed only as stated. Add `NOT regular_price_reliable OR regular_price IS NOT NULL`; `location_id IS NULL OR (location_name IS NOT NULL AND length(trim(location_name)) > 0)`; `source_id IS NULL OR (source_name IS NOT NULL AND length(trim(source_name)) > 0)`; `source_page_number > 0` when present; `authorization_version > 0` when present; ranking/comparison JSON object checks; `retailer_data_state = 'available'` requires non-null `retailer_data_expires_at` and non-null retailer-derived display identity (`retailer_id`, `retailer_name`, `product_name`); legacy rows without provenance must be migrated to `removed` or archived under an approved precheck, not left as available; `shopping_checked = (shopping_checked_at IS NOT NULL)`; `shopping_quantity > 0`; `retailer_data_state <> 'available'` requires `retailer_data_removed_at IS NOT NULL` and no active retailer-derived values once cleanup commits.

**Migration note for redaction:** existing `retailer_id`, `retailer_name`, and `product_name` columns are `NOT NULL`. Migration `0013` relaxes those `NOT NULL` constraints (and the relevant non-blank checks apply only while `retailer_data_state = 'available'`) so redaction can clear all retailer-derived values without deleting the household's shopping-state row. Existing legacy rows may remain `available` with null new provenance only if the migration precheck accepts them; they must still receive a retention/redaction path.

**Indexes:** keep existing indexes. Add `(source_id)`, `(authorization_id)`, `(location_id)`, `(collection_id, display_order)`, `(retailer_data_expires_at) WHERE retailer_data_expires_at IS NOT NULL`, and `(collection_id, shopping_checked)`.

**Immutability and update rules:** trigger `guard_generated_collection_item_snapshot` rejects direct UPDATE of retailer-derived display, price, promotion, ranking, provenance, and deadline fields while data is available. It allows:
- household updates only to `shopping_checked`, `shopping_checked_at`, `shopping_quantity`, `shopping_notes`, and `shopping_updated_at` (row ownership checked by the application through the owning collection);
- FK-driven `SET NULL` on nullable traceability pointers only inside the authorized controlled retention/removal operation context, not by trigger depth alone;
- controlled retention/removal redaction by the dedicated function/role, which may set `retailer_data_state`, `retailer_data_removed_at`, and `unavailable_reason`, and may clear all retailer-derived fields listed below.

Trigger `validate_saved_snapshot_provenance` checks, on insert and on direct provenance changes, that any non-null location/source/authorization/artifact/page/attempt/candidate values belong together and match the snapshot retailer/location where applicable. Direct DELETE is rejected; cascade delete from `generated_collections` is allowed. Normal runtime cannot redact retailer-derived fields or change the retention deadline.

**Retailer-derived fields to clear on expiry or removal:** `retailer_id`, `canonical_product_id`, `retailer_listing_id`, `promotion_id`, `retailer_name`, `product_name`, `brand`, `category_id`, `category_slug`, `size_quantity`, `size_unit`, `size_reliable`, `image_url`, `product_url`, `regular_price`, `promo_price`, `effective_price`, `unit_price`, `unit_price_unit`, `promotion_type`, `promotion_conditions_text`, `promotion_details`, `valid_from`, `valid_until`, `observed_at`, `data_as_of`, `location_id`, `location_name`, `location_address_text`, `source_id`, `source_name`, `authorization_id`, `authorization_version`, `source_artifact_id`, `source_page_id`, `source_page_number`, `extraction_attempt_id`, `extraction_candidate_id`, `regular_price_reliable`, `validity_text`, `attribution_text`, `disclaimer_text`, `source_retrieved_at`, `ranking` (set to empty JSON object), and `comparison` (set null). `retailer_data_state` becomes `expired` or `removed`, `retailer_data_removed_at` is set, and `unavailable_reason` explains that the deal is no longer available. The row identity, collection link, `display_order`, and all `shopping_*` fields remain so household shopping state is preserved without retailer content.

**Deletion behavior for snapshot provenance:** location, source, authorization, artifact, page, attempt, candidate, listing, and promotion FKs use `ON DELETE SET NULL` so retention cleanup never breaks user-owned snapshots. Any subset of traceability IDs may become null after deletion. A null traceability ID does not make copied retailer data available or imply current permission; read paths apply current permission, removal profile, `retailer_data_state`, and retention deadline at read time.

### 4.18 Household shopping state and `grocery_lists`

- **Generated deals are the shopping list.** The V1 workflow is: generate deals, browse the generated collection, check off items while shopping, and optionally edit shopping quantity or notes. Check-off state lives on `generated_collection_items` as `shopping_*` fields. No transfer step into a separate grocery list is required or designed.
- **Shopping state is user-created.** Checking an item, changing its shopping quantity or note, or unchecking it updates only household-created fields. It does not update retailer-derived fields, provenance, or `retailer_data_expires_at`. Checking an item never extends the 7-day flyer, 30-day extracted-data, or 30-day price-observation retention period.
- **Redaction preserves shopping state.** When retailer data expires or is removed, the item row becomes an unavailable placeholder with retailer-derived fields cleared. The household can still see that it checked the item and can uncheck it or keep the remaining shopping state until it deletes the collection. Unavailable placeholders do not show old prices, promotions, images, product links, retailer content, or attribution.
- **`grocery_lists` and `grocery_list_items` purpose:** retain these existing tables only for household-authored manual lists and custom items that are distinct from generated deals (for example, a manual list with no retailer deal). They are not a destination for generated deals. V1 does not copy, sync, or require transfer of generated deal items into `grocery_list_items`, and no duplicate deal-list workflow is added. Existing manual-list CRUD can remain, but it must not be presented as the generated-deals shopping workflow.
- **Category remap:** `grocery_list_items.category_id` is remapped with the nine canonical categories in migration `0009`. Manual lists hold no retailer-derived price or promotion snapshot, so their household-created fields may persist. They must not be used to bypass snapshot retention by copying retailer prices or promotions.
- **Ownership:** every collection, item, shopping-state update, and manual list mutation requires an authenticated shared-household session and ownership matching the session's `user_id`. No public access or anonymous read path exists.

### 4.19 Composite foreign-key target register

Every composite FK must target an actual primary key or unique constraint. This register is part of the contract:

| Composite FK | Referencing table(s) | Target unique/PK |
| --- | --- | --- |
| `(supersedes_authorization_id, source_id)` | `source_authorizations` | `source_authorizations(id, source_id)` unique |
| `(location_id, retailer_id)` | `retailer_listings`, `user_selected_locations`, `deal_generation_request_retailers` | `retailer_locations(id, retailer_id)` unique |
| `(user_id, retailer_id)` | `user_selected_locations` | `user_selected_retailers(user_id, retailer_id)` PK |
| `(source_id, retailer_id)` | `catalog_collection_runs`, `deal_generation_request_retailers` | `retailer_sources(id, retailer_id)` unique |
| `(authorization_id, source_id)` | `catalog_collection_runs`, `deal_generation_request_retailers`, `source_authorization_events` | `source_authorizations(id, source_id)` unique |
| `(collection_run_id, source_id, authorization_id)` | `source_artifacts` | `catalog_collection_runs(id, source_id, authorization_id)` unique |
| `(artifact_id, collection_run_id)` | `extraction_attempts`, `extraction_candidates`, `price_observations`, `promotions` | `source_artifacts(id, collection_run_id)` unique |
| `(collection_run_id, retailer_id)` | `price_observations`, `promotions` | `catalog_collection_runs(id, retailer_id)` unique |
| `(collection_run_id, source_id)` | `extraction_candidates`, `price_observations`, `promotions` | `catalog_collection_runs(id, source_id)` unique |
| `(collection_run_id, location_id)` | `extraction_candidates`, `price_observations`, `promotions` | `catalog_collection_run_locations(run_id, location_id)` PK |
| `(listing_id, retailer_id, location_id)` | `price_observations`, `promotions` | `retailer_listings(id, retailer_id, location_id)` unique |
| `(listing_id, location_id)` | `extraction_candidates` | `retailer_listings(id, location_id)` unique |
| `(extraction_attempt_id, artifact_id)` | `extraction_candidates` | `extraction_attempts(id, artifact_id)` unique |

Checks that are not expressible as a composite FK use the named triggers in section 5.6: authorization-location retailer match, run-location retailer/coverage match, page-to-artifact match, candidate-to-run/location match, promotion-to-observation match, and snapshot provenance match.

### 4.20 `source_removal_operations` and `source_removal_steps` (new; durable cleanup outbox)

These tables record cleanup work that a database transaction cannot complete by itself. They are a conceptual design, not migration SQL. The operator/retention transaction writes the operation in the same commit as the permission change and database-side redaction. A cleanup worker processes external work later. The lease and fencing contract below is a design requirement; exact worker functions, durations, and deployment settings remain future implementation work.

**`source_removal_operations`:**

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `source_id` | `uuid` | no | FK → `retailer_sources.id` ON DELETE RESTRICT. |
| `authorization_id` | `uuid` | yes | FK → `source_authorizations.id` ON DELETE RESTRICT; composite FK `(authorization_id, source_id)` → `source_authorizations(id, source_id)`. |
| `removal_profile` | `text` | no | Same proposed value check as `default_removal_profile`; valid, complete profile required. |
| `idempotency_key` | `text` | no | Non-blank; unique per removal request. |
| `status` | `text` | no | Default `pending`; `CHECK IN ('pending','in_progress','retry_wait','completed','failed','dead_letter')`. |
| `reason_code`, `last_error` | `text` | yes | Short internal/operational values; safe codes and messages only; never retailer content. |
| `attempt_count` | `integer` | no | Default `0`; `CHECK >= 0`. |
| `max_attempts` | `integer` | no | `CHECK > 0`; bounded per-operation attempt budget (proposed default `5`; exact value is deployment configuration). |
| `next_attempt_at` | `timestamptz` | yes | Retry scheduling hint, evaluated with database time. |
| `lease_owner` | `text` | yes | Non-blank worker/instance identity while claimed; null when not `in_progress`. |
| `lease_expires_at` | `timestamptz` | yes | Database-time lease deadline while `in_progress`; null otherwise. |
| `lease_generation` | `bigint` | no | Default `0`; `CHECK >= 0`. Fencing token incremented on every claim, reclaim, and operator retry. |
| `last_heartbeat_at` | `timestamptz` | yes | Database-time value of the last successful lease renewal or claim. |
| `requested_by` | `text` | no | Non-blank operator/system identifier. |
| `requested_at` | `timestamptz` | no | Default `now()`. |
| `started_at`, `completed_at` | `timestamptz` | yes | Progress timestamps. |
| `created_at`, `updated_at` | `timestamptz` | no | Standard audit columns. |

Checks: `completed_at IS NOT NULL` only when `status = 'completed'`; `last_error IS NOT NULL` when `status IN ('retry_wait','failed','dead_letter')`; `attempt_count <= max_attempts`; `status = 'in_progress'` requires non-null `lease_owner`, `lease_expires_at`, and `last_heartbeat_at`; `status <> 'in_progress'` requires `lease_owner IS NULL AND lease_expires_at IS NULL`. Index `UNIQUE (idempotency_key)`, `(status, next_attempt_at, lease_expires_at)`, `(source_id, requested_at DESC)`, `(authorization_id)`, and partial `(lease_expires_at) WHERE status = 'in_progress'`. Runtime has no direct write access. Only controlled operator/removal functions create operations or perform an operator retry; only restricted cleanup worker functions claim, renew, and update progress. Completed operations and their audit events preserve minimal evidence, not retailer content.

**`source_removal_steps`:**

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `operation_id` | `uuid` | no | FK → `source_removal_operations.id` ON DELETE CASCADE. |
| `step_type` | `text` | no | `CHECK IN ('object_delete','cache_invalidate','verify_cleanup')`. Database-side redaction is complete in the originating transaction, not a deferred step. |
| `target_key` | `text` | no | Non-blank opaque object/cache key or stable verifier reference. Must not contain retailer content or secret values. |
| `status` | `text` | no | Default `pending`; `CHECK IN ('pending','in_progress','retry_wait','completed','failed','dead_letter')`. |
| `attempt_count` | `integer` | no | Default `0`; `CHECK >= 0`. |
| `max_attempts` | `integer` | no | `CHECK > 0`; bounded attempt budget for the step. |
| `next_attempt_at` | `timestamptz` | yes | Retry scheduling hint, evaluated with database time. |
| `lease_owner` | `text` | yes | Non-blank worker/instance identity while the step is claimed; null otherwise. |
| `lease_expires_at` | `timestamptz` | yes | Database-time lease deadline while `in_progress`; null otherwise. |
| `lease_generation` | `bigint` | no | Default `0`; `CHECK >= 0`. Must match the parent operation generation while `in_progress`. |
| `last_heartbeat_at` | `timestamptz` | yes | Database-time value of the last renewal or claim. |
| `last_error` | `text` | yes | Short safe error code/message; never retailer content. |
| `started_at`, `completed_at` | `timestamptz` | yes | Progress timestamps. |
| `created_at`, `updated_at` | `timestamptz` | no | Standard audit columns. |

Checks: `completed_at IS NOT NULL` only when `status = 'completed'`; `last_error IS NOT NULL` when `status IN ('retry_wait','failed','dead_letter')`; `attempt_count <= max_attempts`; `status = 'in_progress'` requires non-null `lease_owner`, `lease_expires_at`, and `last_heartbeat_at`; `status <> 'in_progress'` requires `lease_owner IS NULL AND lease_expires_at IS NULL`. `UNIQUE (operation_id, step_type, target_key)`, index `(operation_id, status)`, `(status, next_attempt_at, lease_expires_at)`. A step is idempotent: repeating a completed delete or invalidation is a no-op. A failed or retrying step never restores reads or permission.

**Claim, lease, renewal, and crash recovery (design requirements):**

1. **Atomic claim:** a restricted cleanup worker function (proposed `claim_removal_operation`) claims in a short transaction using `FOR UPDATE SKIP LOCKED` over eligible operations: `status = 'pending'`, `status = 'retry_wait'` with `next_attempt_at <= clock_timestamp()`, or `status = 'in_progress'` with `lease_expires_at <= clock_timestamp()`. It claims only rows with `attempt_count < max_attempts`. Any eligible row already at `max_attempts` moves to `dead_letter` instead of being claimed. The claim increments `lease_generation` and `attempt_count`, sets `status = 'in_progress'`, records `lease_owner`, `lease_expires_at`, and `last_heartbeat_at` from database time, and clears `next_attempt_at`. Concurrent workers cannot claim the same generation or both update the same row. Steps claimed under the operation use the same owner, lease expiry, and generation.
2. **Lease renewal:** a restricted function (proposed `renew_removal_operation_lease`) accepts `operation_id`, `lease_owner`, `lease_generation`, and a lease duration, never a caller timestamp. It extends `lease_expires_at` from `clock_timestamp()` only when the operation is still `in_progress`, the owner and generation match, and the current lease has not expired. Renewal failure means the worker must stop immediately. Renewal never changes permission or read-denial state.
3. **Crash recovery:** if a worker crashes or stops renewing, the lease expires. Another worker may claim the expired operation after `lease_expires_at <= clock_timestamp()`. The new claim increments `lease_generation`. In-progress steps left under the old generation are reset to `pending` or `retry_wait` in the same short transaction, or are otherwise made claimable under the new generation. No step result from the old worker is accepted after the generation changes.
4. **Stale-worker fencing:** every worker write to an operation or step (claim, renew, step start, step progress, step completion/failure, operation completion/failure) is a conditional update that requires the matching `operation_id`, `lease_generation`, `lease_owner`, `status = 'in_progress'`, and `lease_expires_at > clock_timestamp()`; step writes also require the parent operation to match the same generation and lease. If the update affects zero rows, the worker is stale and must stop. It cannot overwrite a newer worker's result.
5. **No transaction or lock during external calls:** the worker must not hold a database transaction or row lock open while calling B2 storage or external cache services. It claims, renews, and records each step result in separate short transactions. If an external call hangs past lease expiry, another worker may reclaim the operation; the old worker's late result is rejected by fencing, and the external operation must be idempotent.
6. **Idempotency:** repeated object deletion, cache invalidation, and cleanup verification must be safe. A delete of an already-deleted object counts as success when the target is confirmed absent. Repeating a cache invalidation is a no-op. Repeated verification returns the same result. The unique step key prevents duplicate step rows for the same target.
7. **Retry, failure, and dead-letter:** transient errors put the step/operation into `retry_wait` with `next_attempt_at` computed from database time using bounded backoff (exact schedule is deployment configuration). Non-retryable errors set `failed`. Exhausting `max_attempts` sets `dead_letter`. `failed` and `dead_letter` are terminal and must have no active lease. An operator may retry a `failed` or `dead_letter` operation only through a restricted operator function, only after the cause is addressed, and only when no active lease remains. Operator retry sets `pending`, sets `next_attempt_at` from database time, clears lease fields, resets `attempt_count` to `0` for a new bounded budget, increments `lease_generation` to fence stale workers, records previous attempts in bounded audit metadata, and writes an audit event. Retry is never automatic.
8. **Completion:** an operation cannot become `completed` until every required step is `completed` and the `verify_cleanup` step has completed successfully, and the completion update passes the current lease-generation fence. A pending, retrying, failed, or dead-letter step blocks completion. Completed operations are immutable. Reads stay denied from database state regardless of worker status.

Exact worker process design, lease duration, backoff schedule, `max_attempts` value, storage/cache retry API behavior, and backup handling remain unresolved technical/deployment decisions. No worker code or migration is created here.

### 4.21 `retailer_location_events` (new; location lifecycle audit)

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `location_id` | `uuid` | no | FK → `retailer_locations.id` ON DELETE RESTRICT. |
| `occurred_at` | `timestamptz` | no | Default `now()`. |
| `actor_type` | `text` | no | `CHECK IN ('owner','operator','system')`. |
| `actor_id` | `text` | no | Non-blank identifier; never a secret. |
| `action` | `text` | no | `CHECK IN ('location_created','location_updated','location_deactivated','location_reactivated')`. |
| `reason_code`, `reason_text` | `text` | yes | Short internal reason. |
| `changed_fields` | `jsonb` | no | Default `'[]'`; JSON array of bounded field changes. No retailer content. |
| `command_version`, `git_commit`, `trace_id` | `text` | yes | Operator trace metadata. |

Append-only trigger rejects UPDATE and DELETE for all callers. Runtime and operator have no direct INSERT permission. `operator_deactivate_location` writes the location change and its `location_deactivated` event in one transaction. Index `(location_id, occurred_at DESC)`, `(action)`.

### 4.22 `protected_operation_context` (new; private trusted context)

This conceptual table lives in a private schema (proposed `grocerybunny_private`) that is not in any function or session search path and has no `USAGE` or `CREATE` grant for runtime, operator, or `PUBLIC`. It is created and used only by the restricted protected-history mechanism in section 5.13. It is not an application table and stores no retailer content.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `transaction_id` | `xid8` | no | Default `pg_current_xact_id()`; binds the context to the exact database transaction. |
| `operation_action` | `text` | no | `CHECK IN ('retention_purge','removal_purge','provenance_set_null','listing_cascade_cleanup','snapshot_redact')`. |
| `target_table` | `text` | no | `CHECK IN ('price_observations','promotions','generated_collection_items')`. |
| `target_id` | `uuid` | no | Exact affected row identity. |
| `created_by` | `text` | no | Non-blank restricted helper identity. |
| `created_at` | `timestamptz` | no | Default `clock_timestamp()`. |
| `consumed_at` | `timestamptz` | yes | Set by the helper only when it has finished with this target. |

Rules: only the dedicated non-login protected-history execution role and its restricted `SECURITY DEFINER` functions may insert, read, or delete rows. Runtime and operator have no direct table privileges. Every helper call deletes its context rows before returning; rollback removes them automatically. A committed row is not reusable because a later transaction has a different `transaction_id`. A cleanup function may remove old context rows. A custom PostgreSQL setting/GUC is not stored here and is never an authorization source.

---

## 5. Database functions, views, and triggers

### 5.1 Permission gate view `eligible_sources`

Read helper shared by application/worker checks. It is not a security boundary by itself.

All permission timestamps use trusted database time. Functions use `clock_timestamp()`; views use `clock_timestamp()` for the same reason. No caller-supplied `now` parameter is accepted by a permission-enforcing function.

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
  a.authorization_basis,
  a.effective_at,
  a.expires_at,
  a.review_due_at,
  a.retrieval_allowed,
  a.on_demand_allowed,
  a.automated_retrieval_allowed,
  a.temporary_storage_allowed,
  a.rendering_allowed,
  a.text_extraction_allowed,
  a.ocr_allowed,
  a.ai_processing_allowed,
  a.allowed_ai_processors,
  a.raw_storage_allowed,
  a.raw_retention_hours,
  a.page_image_retention_hours,
  a.derived_retention_days,
  a.derived_storage_allowed,
  a.price_history_allowed,
  a.price_history_retention_days,
  a.saved_snapshot_allowed,
  a.export_allowed,
  a.cross_retailer_comparison_allowed,
  a.image_display_allowed,
  a.image_hotlink_allowed,
  a.image_cache_allowed,
  a.conditions_text_allowed,
  a.attribution_text,
  a.disclaimer_text,
  a.default_removal_profile
FROM public.retailer_sources s
JOIN public.source_authorizations a ON a.source_id = s.id
WHERE s.is_enabled = true
  AND s.status = 'active'
  AND a.status = 'approved'
  AND a.superseded_at IS NULL
  AND a.default_removal_profile IS NOT NULL
  AND a.effective_at <= clock_timestamp()
  AND (a.expires_at IS NULL OR a.expires_at > clock_timestamp())
  AND (a.review_due_at IS NULL OR a.review_due_at > clock_timestamp());
```

Every output column has a unique name. The view does not expose legal notes, removal instructions, restrictions, source config, or credential references. It is an internal read helper, not a security boundary.

### 5.2 Restricted run creation function

Use one `SECURITY DEFINER` function with a fixed `search_path`, owned by the dedicated non-login function-owner role. It creates the run and all run-location rows in the caller transaction and validates the complete set. That solves the parent/child ordering problem: a before-insert trigger on the parent cannot see child rows inserted later.

**Database time is mandatory.** The function has no timestamp argument. It evaluates authorization start, expiry, review due, and audit/queue timestamps with `clock_timestamp()` inside the database. A caller cannot pass an earlier date to bypass expiry.

```sql
CREATE OR REPLACE FUNCTION public.create_collection_run(
  p_retailer_id uuid,
  p_source_id uuid,
  p_authorization_id uuid,
  p_location_ids uuid[],
  p_requested_by_user_id uuid DEFAULT NULL,
  p_idempotency_key text DEFAULT NULL
) RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_now timestamptz;
  v_run_id uuid;
  v_source_type text;
  v_source_retailer_id uuid;
  v_source_enabled boolean;
  v_source_status text;
  v_auth_status text;
  v_auth_source_id uuid;
  v_auth_superseded_at timestamptz;
  v_auth_effective_at timestamptz;
  v_auth_expires_at timestamptz;
  v_auth_review_due_at timestamptz;
  v_auth_retrieval boolean;
  v_auth_on_demand boolean;
  v_auth_profile text;
  v_authorized_count integer;
  v_distinct_count integer;
BEGIN
  IF p_location_ids IS NULL OR cardinality(p_location_ids) = 0 THEN
    RAISE EXCEPTION 'run requires at least one location' USING ERRCODE = '23514';
  END IF;

  SELECT count(DISTINCT u.location_id) INTO v_distinct_count
  FROM unnest(p_location_ids) AS u(location_id);
  IF v_distinct_count <> cardinality(p_location_ids) THEN
    RAISE EXCEPTION 'duplicate run location' USING ERRCODE = '23514';
  END IF;

  -- Lock source, then authorization, with separate statements. A joined
  -- FOR SHARE statement does not guarantee this lock acquisition order.
  SELECT s.source_type, s.retailer_id, s.is_enabled, s.status
    INTO v_source_type, v_source_retailer_id, v_source_enabled, v_source_status
  FROM public.retailer_sources s
  WHERE s.id = p_source_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'source_not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT a.status, a.source_id, a.superseded_at, a.effective_at, a.expires_at,
         a.review_due_at, a.retrieval_allowed, a.on_demand_allowed,
         a.default_removal_profile
    INTO v_auth_status, v_auth_source_id, v_auth_superseded_at,
         v_auth_effective_at, v_auth_expires_at, v_auth_review_due_at,
         v_auth_retrieval, v_auth_on_demand, v_auth_profile
  FROM public.source_authorizations a
  WHERE a.id = p_authorization_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'authorization_not_found' USING ERRCODE = 'P0002';
  END IF;

  -- Evaluate database time only after the permission rows are locked.
  v_now := clock_timestamp();

  IF v_source_retailer_id <> p_retailer_id
     OR v_source_enabled IS NOT TRUE
     OR v_source_status <> 'active'
     OR v_auth_source_id <> p_source_id
     OR v_auth_status <> 'approved'
     OR v_auth_superseded_at IS NOT NULL
     OR v_auth_effective_at > v_now
     OR (v_auth_expires_at IS NOT NULL AND v_auth_expires_at <= v_now)
     OR (v_auth_review_due_at IS NOT NULL AND v_auth_review_due_at <= v_now)
     OR v_auth_retrieval IS NOT TRUE
     OR v_auth_on_demand IS NOT TRUE
     OR v_auth_profile IS NULL THEN
    RAISE EXCEPTION 'source or authorization is not eligible for on-demand retrieval'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.catalog_collection_runs (
    retailer_id, trigger, requested_by_user_id, source_id, authorization_id,
    source_type_snapshot, status, idempotency_key, queued_at
  ) VALUES (
    p_retailer_id, 'on_demand', p_requested_by_user_id, p_source_id, p_authorization_id,
    v_source_type, 'queued', p_idempotency_key, v_now
  ) RETURNING id INTO v_run_id;

  -- Lock the selected location rows in deterministic order after the run row.
  PERFORM 1
  FROM public.retailer_locations l
  JOIN public.source_authorization_locations sal
    ON sal.location_id = l.id
   AND sal.authorization_id = p_authorization_id
  WHERE l.id = ANY(p_location_ids)
    AND l.retailer_id = p_retailer_id
    AND l.is_active = true
  ORDER BY l.id
  FOR SHARE OF l;
  GET DIAGNOSTICS v_authorized_count = ROW_COUNT;

  IF v_authorized_count <> cardinality(p_location_ids) THEN
    RAISE EXCEPTION 'one or more run locations are invalid or not authorized'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.catalog_collection_run_locations (run_id, location_id)
  SELECT v_run_id, u.location_id
  FROM unnest(p_location_ids) AS u(location_id);

  RETURN v_run_id;
END;
$$;
```

- The active-run partial unique index remains the retailer lock. If creation hits `23505` on `catalog_collection_runs_one_active_per_retailer`, the API reloads the existing active run and follows the attach rules. Do not create a second run.
- Source and authorization rows are share-locked during creation in the global lock order (source → authorization → run). Operator mutations lock the same rows `FOR UPDATE`. Either a new run commits before the operator change and the operator cancellation includes it, or creation waits and then fails because the authorization is no longer current.
- Run creation requires a valid removal profile, `retrieval_allowed`, and `on_demand_allowed` in addition to status, dates, source status, and complete location coverage. Approval alone never authorizes retrieval.
- Blocked attempts do not create a run. Record `unavailable_reason` on the request-retailer row.

### 5.3 Restricted queued location addition

The function accepts no timestamp argument and uses `clock_timestamp()` internally. It also locks in the global order source → authorization → run, so a concurrent revocation or supersession cannot race with location extension.

```sql
CREATE OR REPLACE FUNCTION public.add_collection_run_location(
  p_run_id uuid,
  p_location_id uuid
) RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = pg_catalog, pg_temp
AS $$
DECLARE
  v_run public.catalog_collection_runs%ROWTYPE;
  v_now timestamptz;
  v_source_retailer_id uuid;
  v_source_enabled boolean;
  v_source_status text;
  v_auth_status text;
  v_auth_source_id uuid;
  v_auth_superseded_at timestamptz;
  v_auth_effective_at timestamptz;
  v_auth_expires_at timestamptz;
  v_auth_review_due_at timestamptz;
  v_auth_retrieval boolean;
  v_auth_on_demand boolean;
  v_auth_profile text;
BEGIN
  -- Read identifiers without a lock only to locate the rows to lock in order.
  SELECT * INTO v_run
  FROM public.catalog_collection_runs
  WHERE id = p_run_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'run_not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT s.retailer_id, s.is_enabled, s.status
    INTO v_source_retailer_id, v_source_enabled, v_source_status
  FROM public.retailer_sources s
  WHERE s.id = v_run.source_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'source_not_found' USING ERRCODE = 'P0002';
  END IF;

  SELECT a.status, a.source_id, a.superseded_at, a.effective_at, a.expires_at,
         a.review_due_at, a.retrieval_allowed, a.on_demand_allowed,
         a.default_removal_profile
    INTO v_auth_status, v_auth_source_id, v_auth_superseded_at,
         v_auth_effective_at, v_auth_expires_at, v_auth_review_due_at,
         v_auth_retrieval, v_auth_on_demand, v_auth_profile
  FROM public.source_authorizations a
  WHERE a.id = v_run.authorization_id
  FOR SHARE;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'authorization_not_found' USING ERRCODE = 'P0002';
  END IF;

  v_now := clock_timestamp();

  IF v_source_retailer_id <> v_run.retailer_id
     OR v_source_enabled IS NOT TRUE
     OR v_source_status <> 'active'
     OR v_auth_source_id <> v_run.source_id
     OR v_auth_status <> 'approved'
     OR v_auth_superseded_at IS NOT NULL
     OR v_auth_effective_at > v_now
     OR (v_auth_expires_at IS NOT NULL AND v_auth_expires_at <= v_now)
     OR (v_auth_review_due_at IS NOT NULL AND v_auth_review_due_at <= v_now)
     OR v_auth_retrieval IS NOT TRUE
     OR v_auth_on_demand IS NOT TRUE
     OR v_auth_profile IS NULL THEN
    RAISE EXCEPTION 'location_not_authorized' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_run
  FROM public.catalog_collection_runs
  WHERE id = p_run_id
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'run_not_found' USING ERRCODE = 'P0002';
  END IF;

  IF v_run.status <> 'queued' THEN
    RAISE EXCEPTION 'run_not_queued' USING ERRCODE = '23514';
  END IF;

  PERFORM 1
  FROM public.retailer_locations l
  JOIN public.source_authorization_locations sal
    ON sal.location_id = l.id
   AND sal.authorization_id = v_run.authorization_id
  WHERE l.id = p_location_id
    AND l.retailer_id = v_run.retailer_id
    AND l.is_active = true
  FOR SHARE OF l;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'location_not_authorized' USING ERRCODE = '42501';
  END IF;

  INSERT INTO public.catalog_collection_run_locations (run_id, location_id)
  VALUES (p_run_id, p_location_id)
  ON CONFLICT (run_id, location_id) DO NOTHING;
END;
$$;
```

**Lock protocol:** all permission-sensitive transactions use this order: `retailer_sources` → `source_authorizations` → `catalog_collection_runs` → `catalog_collection_run_locations` and `retailer_locations` (location rows in deterministic `id` order). Lock each table with a separate statement; do not rely on a joined `FOR SHARE OF s, a` statement to choose lock order. Read the parent run without a lock only to find the source/authorization IDs. Lock source `FOR SHARE`, then authorization `FOR SHARE`, then set `v_now := clock_timestamp()`, then validate permission. Next lock the parent run row `FOR UPDATE`, recheck `queued`, then lock and recheck the selected location row. An operator mutation takes `FOR UPDATE` on source/authorization first. The claim helper must use the same order and lock the same run row `FOR UPDATE` before checking `status = 'queued'` and changing it to `running`. Then:

- If extension commits first, the claim transaction sees the new run-location row after it acquires the lock and the worker loads the complete set.
- If claim commits first, the extension sees `status = 'running'` and the API applies the running-run branch (`collection_busy_other_location` when uncovered).
- An operator revocation/supersession locks source/authorization first. If creation or extension is in progress, the operator waits; after it commits, the operator cancellation sees the new run/location. If the operator commits first, creation/extension waits and then fails the permission recheck.

The worker must not start with a location list read before the claim lock.

### 5.4 Restricted lease, state, and worker-check functions (future implementation; helpers not changed here)

Lease and permission decisions also use trusted database time. Existing JS helpers in `src/db/collection-runs.js` become thin wrappers that call restricted `SECURITY DEFINER` functions; they no longer pass `now`. Lock order is always source → authorization → run → run locations. The retail scope and `runId` filter stay.

| Restricted function (or helper wrapper) | Required behavior |
| --- | --- |
| `public.claim_collection_run(p_retailer_id, p_run_id, p_lease_duration_ms)` | Transaction: read run only to find source/authorization; lock source `FOR SHARE`, then authorization `FOR SHARE` with separate statements; set `v_now := clock_timestamp()` after those locks; require current approved/effective/not-expired/not-review-overdue authorization equal to run `authorization_id`, valid removal profile, `retrieval_allowed = true`, and `on_demand_allowed = true`; lock the retailer's target queued run row `FOR UPDATE` (filter by `runId`); recheck `status = 'queued'`; lock all referenced `retailer_locations` rows `FOR SHARE` in `id` order; recheck every run location is active and in `source_authorization_locations` for this authorization; set `running`, `started_at`, `heartbeat_at`, `lease_expires_at` using post-lock `clock_timestamp()`; return run plus reloaded locations. Refuse and raise permission error if any check fails. |
| `public.reclaim_expired_collection_run(p_retailer_id, p_run_id, p_lease_duration_ms)` | Same source → authorization → run → locations lock and permission recheck, including all run locations. Lock a `running` row for the retailer/run whose `lease_expires_at <= clock_timestamp()`; increment `attempt_count`; set `heartbeat_at`/`lease_expires_at` from post-lock DB time; return new attempt and locations. Never reclaim an unexpired lease. |
| `public.heartbeat_collection_run(p_run_id, p_attempt_count, p_lease_duration_ms)` | Read run to find source/authorization; lock source `FOR SHARE`, authorization `FOR SHARE`, then run `FOR UPDATE`, then all run locations `FOR SHARE` in `id` order; set DB time after locks; require current approved/non-superseded authorization, source enabled/active, valid removal profile, all run locations active and authorized, `id`, `status = 'running'`, `attempt_count = expected`, and `lease_expires_at > clock_timestamp()`; update heartbeat/lease from DB time. Zero rows or any permission/location failure means stop. |
| `public.finish_collection_run(p_run_id, p_attempt_count, p_status, p_error_code, p_error_summary, p_counts)` | Lock source → authorization → run → locations in the same order; recheck current authorization, valid removal profile, source, and all run locations before finalizing; conditional update only when `running` and matching attempt; set terminal status, `finished_at = clock_timestamp()`, safe errors/counts. Zero rows, stale attempt, or permission/location failure means stop. |
| `public.assert_run_operation_allowed(p_run_id, p_attempt_count, p_action, p_processor DEFAULT NULL)` | Read run to find source/authorization; lock source `FOR SHARE`, authorization `FOR SHARE`, run `FOR UPDATE`, then all run locations `FOR SHARE` in `id` order; set `v_now := clock_timestamp()` after these locks; require run `running`, lease unexpired, matching attempt, current approved/non-superseded authorization equal to run `authorization_id`, valid removal profile, source enabled/active, all run locations still authorized/active, and the exact flags for `p_action` (section 5.7). Raises on denial. Worker calls it before every protected operation and inside every catalog write transaction. |
| Catalog write fence | Every catalog write transaction locks source/authorization/run/locations in the global order, calls `assert_run_operation_allowed` with the worker attempt and action, verifies run/location/provenance consistency, and writes in the same transaction. No write after cancellation/revocation/narrowing, lease loss, or attempt mismatch. |

**Remaining database limitation:** run creation, queued location addition, claim/reclaim/heartbeat/finish, and authorization changes are behind restricted functions. Catalog/history writes still need the worker to call `assert_run_operation_allowed` inside its transaction. If runtime keeps direct INSERT/UPDATE on catalog tables, a buggy or malicious runtime path could skip that call and bypass authorization, operation-flag, or retention rules. Full database enforcement of catalog write flags requires moving catalog persistence behind restricted functions later. Until then, do not claim those flags are database-enforced. The contract marks this as a required implementation boundary, not an implemented control.

### 5.5 SECURITY DEFINER hardening and role model

All restricted functions use the same rules:

- **Dedicated owner:** a NOLOGIN role such as `grocerybunny_func_owner` owns every `SECURITY DEFINER` function. It has no login password, no superuser, no table ownership, and no `CREATE` on schemas. It has only the explicit `SELECT`/`INSERT`/`UPDATE` table privileges and schema `USAGE` needed by the functions. It is not the runtime role and is not used for migrations.
- **Safe search path:** every function sets `SET search_path = pg_catalog, pg_temp`. Every table, view, type, and helper function reference in the body is schema-qualified with `public.` or `pg_catalog.`. Do not put `public` in the function search path, so a user-created object in `public` cannot shadow a sensitive reference.
- **Default execute revoked:** run `REVOKE ALL ON FUNCTION public.<name>(<signature>) FROM PUBLIC;` for every restricted function. Revoking only from the runtime role does not remove PostgreSQL's default `PUBLIC` execute grant.
- **Explicit grants:** grant `EXECUTE` on runtime functions only to `grocerybunny_runtime`; grant `EXECUTE` on operator functions only to `grocerybunny_operator`. Do not grant operator functions to runtime or runtime functions to operator. No role gets `EXECUTE` through `PUBLIC`.
- **No bypass writes:** revoke direct `INSERT`/`UPDATE`/`DELETE` on `catalog_collection_runs`, `catalog_collection_run_locations`, `retailer_sources`, `source_authorizations`, `source_authorization_locations`, and `source_authorization_events` from runtime and operator. Run state transitions call the restricted functions. Authorization mutations call the operated functions in section 5.8. Runtime may keep only read access needed by the app gate; revoke `TRUNCATE`, ownership, and schema `CREATE`.
- **Catalog write limitation:** do not claim role separation enforces catalog/history activity flags at the database until catalog persistence is moved behind restricted functions. The current contract clearly separates DB-enforced run/authorization boundaries from worker-enforced catalog checks.

**Required deployment sequence (future implementation, not run here):**

1. Create the roles and schemas with the migration/owner role outside application code. Verify no runtime or operator connection uses the owner role.
2. Revoke `CREATE` on schema `public` from `PUBLIC`; set schema/object ownership to the migration owner; create `grocerybunny_func_owner` with `NOLOGIN`.
3. Apply migrations as the migration owner. Create each `SECURITY DEFINER` function, set its owner to `grocerybunny_func_owner`, and grant only the required table privileges to that owner.
4. Revoke `ALL` on every restricted function from `PUBLIC`. Revoke direct table writes on permission/run tables from runtime and operator. Grant `USAGE` on schema `public` and only the needed read `SELECT` privileges to runtime; grant operator audit/status read access through functions or a restricted view.
5. Grant `EXECUTE` on runtime functions to `grocerybunny_runtime`; grant `EXECUTE` on operator functions to `grocerybunny_operator`.
6. Point the application `DATABASE_URL` at `grocerybunny_runtime`. Point the operator command environment at `grocerybunny_operator`. Keep the direct/migration credential out of runtime code.
7. Verify with `has_table_privilege`, `has_function_privilege`, a direct-write denial test, a `PUBLIC` execute denial test, and a function call under each login role.
8. Repeat verification after every deployment that grants or creates functions. A migration that creates a function without fixing owner/search_path/grants is incomplete.

Role creation and grants are not part of this design pass. Until these roles exist and the runtime uses the non-owner role, direct table writes remain possible and database enforcement cannot be claimed secure.

**Protected-history exception:** the restricted protected-history functions in section 5.13 are owned by a dedicated non-login protected-history execution role (proposed `grocerybunny_retention`), not `grocerybunny_func_owner`. The same fixed search path, schema qualification, `PUBLIC` execute revocation, and explicit-grant rules apply. Runtime and operator have no membership in that role, and the role has no login. Exact role names and grants remain deployment work and require executable verification.

**What is design, migration, and deployment:** this section specifies the target ownership, search-path, grant, and role rules. Proposed migrations create table/trigger/function definitions, but a normal Drizzle migration does not create login roles or change the runtime connection. The deployment/ops step must create or verify the roles, transfer function ownership to the non-login function owner, apply the grants/revokes, and point runtime/operator connections at the correct roles. Until that step is complete and verified, `SECURITY DEFINER` ownership and restricted execution are **not implemented** and must not be described as enforced.

### 5.6 Other triggers and guards

| Trigger/function | Table | Rule |
| --- | --- | --- |
| `validate_authorization_location_retailer` | `source_authorization_locations` | Reject when location retailer differs from source retailer. |
| `validate_authorization_supersedes` | `source_authorizations` | If `supersedes_authorization_id` is set, the referenced row must belong to the same source, have a smaller `version`, and differ from the new row. |
| `guard_authorization_scope` | `source_authorizations` | Reject DELETE. After a version has been approved or has left `pending`, reject changes to source/version/dates/basis/evidence/scope flags/processors/retention/removal profile; allow only controlled status changes and setting `superseded_at`. While `pending`, only controlled operator functions may change scope, locations, or removal profile. Approved/suspended/expired/revoked/excluded rows cannot lose or change their removal profile. |
| `guard_authorization_locations` | `source_authorization_locations` | Allow INSERT/UPDATE/DELETE only while the parent authorization is `pending` and not superseded; rows for approved/historical versions are immutable. |
| `guard_source_authorization_event` | `source_authorization_events` | Reject UPDATE/DELETE for all callers; append-only. |
| `validate_run_location_scope` | `catalog_collection_run_locations` | Parent run must be `queued` for new rows; location must belong to run retailer, be active, and be in `source_authorization_locations` for run `authorization_id`. |
| `validate_price_observation_provenance` | `price_observations` | Page belongs to artifact; attempt belongs to artifact/run; candidate matches run/location; observation timestamp falls inside run window. Composite FKs cover run/source/location/artifact links. |
| `validate_promotion_provenance` | `promotions` | Same page/attempt/candidate checks. If linked, the observation must be reliable and match listing, retailer, location, and run; require observation timestamp ≤ promotion timestamp and both inside the run window. |
| Updated `guard_price_observation_history` | `price_observations` | Keep `0007` immutability and delete rules. Never use `pg_trigger_depth() > 1` alone as proof of a legitimate action. A privileged FK-driven `SET NULL` on nullable provenance pointers (`page_id`, `extraction_attempt_id`, `extraction_candidate_id`) is allowed only inside the non-forgeable trusted context in section 5.13: trusted non-login execution role plus a matching private-schema `protected_operation_context` row for the current transaction, action, and target, and only when the named pointer changes non-null → null while every price/display/location/identity field is unchanged. A controlled DELETE is allowed only for a row whose `retention_expires_at <= clock_timestamp()` or that is covered by a valid removal operation. Runtime and normal operator paths cannot trigger the exception, including through nested triggers or GUC forgery. Exact mechanism requires PostgreSQL verification and owner-approved role deployment. |
| Updated `guard_promotion_history` | `promotions` | Include new immutable fields. Keep lifecycle updates. Apply the same non-forgeable context check from section 5.13 instead of relying on trigger depth for FK-driven `SET NULL` on nullable provenance pointers when all other fields are unchanged; for `regular_price_observation_id` → null, allow `regular_price_reliable` true → false in the same authorized action and verified target. Allow controlled DELETE only for an expired/removed row under a valid removal operation; runtime cannot call it. |
| `guard_collection_run_provenance` | `catalog_collection_runs` | Reject changes to `retailer_id`, `source_id`, `authorization_id`, `source_type_snapshot`, `trigger`, `queued_at` after insert. |
| `validate_request_retailer_provenance` | `deal_generation_request_retailers` | Reject non-null source/authorization values that do not match the request retailer or where authorization does not belong to source. |
| `guard_generated_collection_header` | `generated_collections` | Reject changes to ownership/snapshot metadata fields; allow `name` and `saved_at` (only null → non-null). |
| `validate_saved_snapshot_provenance` | `generated_collection_items` | On insert and direct provenance changes, reject non-null provenance values that do not belong together or do not match the snapshot retailer/location. Do not block FK-driven `SET NULL`. |
| `guard_generated_collection_item_snapshot` | `generated_collection_items` | Reject direct changes to retailer-derived display/snapshot/provenance/deadline fields; allow household updates only to `shopping_checked`, `shopping_checked_at`, `shopping_quantity`, `shopping_notes`, and `shopping_updated_at`; allow FK `SET NULL` on nullable traceability pointers and controlled redaction only inside the non-forgeable trusted context in section 5.13 (trusted role plus private context row for current transaction/action/target), not by trigger depth or a GUC alone; allow the controlled retention/removal function to redact retailer-derived fields and set `retailer_data_state`, `retailer_data_removed_at`, and `unavailable_reason`; reject direct DELETE; cascade delete from collection allowed. |
| `guard_generated_collection_header` (retention addition) | `generated_collections` | Allow the controlled retention/removal function to clear retailer-derived header metadata when all retailer-derived item data is expired or removed; never allow normal runtime to change ownership, request, or saved identity fields. |
| Retention/removal cleanup function | `price_observations`, `promotions`, `retailer_listings`, `extraction_candidates`, `extraction_attempts`, `source_pages`, `source_artifacts`, `generated_collection_items`, `source_removal_operations` | Dedicated non-login retention role owns the function; runtime and normal operator have no execute grant. The function locks affected permission rows, checks each deadline or removal profile using `clock_timestamp()`, purges in dependency order, redacts snapshot fields, records minimal `takedown_step`/`retention_purged` events, and cannot delete audit history. It establishes the non-forgeable private-schema operation context in section 5.13; the guards verify trusted role, current transaction, action, target, and exact deltas. Trigger depth and custom GUCs are not authorization. External deletion/cache work is enqueued in `source_removal_steps` and is not claimed complete in the database transaction. Exact role/operation-context mechanism must be verified with PostgreSQL tests; do not loosen guards for ordinary updates. |
| `guard_removal_operation_progress` | `source_removal_operations`, `source_removal_steps` | Only the controlled operator/retention functions create operations or perform an operator retry; only restricted cleanup worker functions claim, renew leases, and update progress using the operation/step lease owner and fencing generation from section 4.20. Runtime and normal operator cannot write these tables. Lease columns are set/cleared only by these restricted transitions. Completed operations are immutable; no completed step may move back to pending. |
| `guard_retailer_location_event` | `retailer_location_events` | Append-only; reject UPDATE/DELETE for all callers. Only `operator_deactivate_location` and other controlled location functions insert events. |

**Redaction path:** owner decisions OD-02, OD-03, OD-13, OD-14, and OD-20 require removal. The controlled retention/removal function/role above is the only intended redaction/deletion path; it is design-only and not implemented. The `0007` guards currently trust `pg_trigger_depth() > 1` for FK-driven exceptions. That depth alone does not prove a legitimate FK action: a nested trigger run by another caller can also reach depth > 1. The future updated guards must use the non-forgeable context contract in section 5.13: trusted non-login execution role plus private-schema context row bound to the transaction, action, and target; exact column-delta checks; and no trust in a GUC or session setting. Trigger depth may be recorded for diagnostics but must not authorize the change. Direct calls, nested triggers, GUC forgery, and equivalent protected changes outside that context must still fail. Runtime cannot bypass the guard. Exact role names, operation-context implementation, audit retention, and storage/cache removal mechanics remain owner/deployment decisions and require executable PostgreSQL tests.

### 5.7 Operation-specific permission requirements

Authorization status is separate from activity scope. An approved, effective, non-expired authorization is necessary but not sufficient. Every operation checks its required flags and prerequisites in the server gate and at the database/worker checkpoints below.

| Operation | Required authorization flags and prerequisites | Where checked |
| --- | --- | --- |
| Create run | Current approved, non-superseded, effective, not expired, review not due; source enabled/active; `retrieval_allowed` AND `on_demand_allowed`; source type/adapter allowlist; every location active and authorized. | Application gate, then `create_collection_run` database function using `clock_timestamp()`. |
| Add location to queued run | Same as run creation for the run's source/authorization; location covered and active. | Application gate, then `add_collection_run_location` database function using `clock_timestamp()`. |
| Claim/reclaim/heartbeat/finish run | Current approved authorization equal to run `authorization_id`; valid removal profile; source enabled/active; every run location active and in authorization scope; `retrieval_allowed` AND trigger flag (`on_demand_allowed` for V1 on-demand; `automated_retrieval_allowed` only if an approved automated trigger is added later); lease/attempt conditions. | Restricted claim/reclaim/heartbeat/finish functions use post-lock DB time. Each rechecks current authorization, source, and every run location before changing state; worker permission check runs before work. |
| Worker retrieval (discovery/fetch) | Current approved authorization equal to run `authorization_id`; source enabled/active; `retrieval_allowed`; trigger flag: `on_demand_allowed` for V1 on-demand runs, or `automated_retrieval_allowed` for an approved automated run. | Worker gate before every request/retry and before retry; `assert_run_operation_allowed` with DB time. No network call on denial. |
| Temporary processing/holding content | `temporary_storage_allowed`; rendering/text/OCR flags as used; current authorization and run lease. | Worker gate before each processing step. |
| Render / extract text / OCR | `rendering_allowed` for rendering; `text_extraction_allowed` for text layer; `ocr_allowed` for OCR; temporary storage as needed. | Worker gate before each step. No silent fallback to OCR or AI. |
| AI model call and retry | `ai_processing_allowed`; exact processor in `allowed_ai_processors`; temporary processing/storage flags; production model approval outside DB. | Worker gate before every model request and retry. |
| Keep raw source bytes | `raw_storage_allowed`; `raw_retention_hours` non-null; object storage only if approved; set expiry from authorization. | Worker/storage step before writing pointer/object. Without flag, keep ephemeral only if temporary storage allowed. |
| Store derived catalog rows (listings, accepted candidates, mappings) | `derived_storage_allowed`; current authorization; run still active and not cancelled. | Worker gate and catalog write transaction fence (`assert_run_operation_allowed`). |
| Store price observations and promotions (history) | `price_history_allowed` AND `derived_storage_allowed`; current authorization; same-run reliable observation check for promotions. | Worker gate and catalog write transaction fence; DB triggers enforce price-reliability/provenance and history guards. |
| Current display/API | Authenticated shared-household session; current approved authorization; source enabled/active; valid removal profile; location covered; display is private to the household only; `conditions_text_allowed` for condition text; `image_display_allowed` to display images, `image_hotlink_allowed` to hotlink them, `image_cache_allowed` to cache/resize them; attribution/disclaimer text; no public or anonymous display route exists. | Read query/API permission join at read time; hidden immediately on expiry/revocation/narrowing. |
| Cross-retailer comparison | Private household display rights plus `cross_retailer_comparison_allowed` for every retailer in the comparison. | Comparison query/API; exclude any retailer lacking the flag. |
| Save snapshot | `saved_snapshot_allowed` AND display rights; current authorization and location coverage at save time; copy a retailer-data retention deadline no later than the applicable limit. | Save transaction gate; recheck current permission/removal. |
| Read saved snapshot | Ownership; current authorization/status/removal profile; `retailer_data_state = 'available'` and `retailer_data_expires_at > clock_timestamp()` for retailer-derived fields; hide/redact when required. Historical snapshot is not current price evidence. | Saved collection read API gate at read time. |
| Check off or edit shopping state | Authenticated shared-household session; ownership through the collection; item row exists. No retailer retrieval or display permission is required for household-created state alone. | Household-owned update endpoint. Checking off never changes `retailer_data_expires_at` and never re-enables redacted retailer data. |
| Export | `export_allowed`, `saved_snapshot_allowed`, and private household display rights for each source; exclude or redact expired/removed retailer data. | Export generation gate; block disallowed or expired sources. |

**Rule:** no operation assumes that approval or one flag grants every activity. Missing a required flag fails closed. Public availability, robots rules, and technical access never replace a flag. V1 is a private household application: there is no public display, public collection, public deal page, or commercial multi-user display permission.

### 5.8 Controlled authorization mutation functions and audit atomicity

An append-only event table alone does not stop an authorization change without an event. Direct table writes are blocked; every source/authorization mutation goes through a restricted operator function owned by `grocerybunny_func_owner`. The operator role has no direct `INSERT`/`UPDATE`/`DELETE` on these tables. Runtime has no execute grant on these functions.

| Controlled function (name proposed) | Mutation and audit behavior |
| --- | --- |
| `operator_create_source(...)` | Insert source with `is_enabled = false`, `status = pending`; insert `source_created` event. No approval or enablement in this call. |
| `operator_create_authorization(...)` | Insert pending version with `authorization_basis`, evidence, scope, and allowed locations; removal profile may be null only while pending. Insert `version_created` event containing version and location IDs. Does not approve or enable. |
| `operator_set_pending_removal_profile(...)` | Only while version is `pending` and not superseded; validate a supported, complete profile; set `default_removal_profile`; insert `removal_profile_updated` event with old and new profile. Approved/historical rows rejected. |
| `operator_replace_pending_authorization_locations(...)` | Only while version is `pending` and not superseded; replace location rows; insert `scope_updated` event with old and new location IDs. Approved/historical rows rejected. |
| `operator_approve_authorization(...)` | Lock source/authorization `FOR UPDATE`; require pending row, complete evidence consistent with `authorization_basis`, non-null supported `default_removal_profile`, valid active locations, dates; reject missing/incomplete/unsupported profile or basis evidence; approve; if it supersedes an earlier non-superseded version (including a suspended version), lock the old version, set `superseded_at = clock_timestamp()`, cancel active runs bound to the old version, and insert `approved` plus `superseded` events (and run-cancelled details in `changed_fields`). The source remains disabled until separate activation. |
| `operator_activate_source(...)` | Lock source/current authorization; require approved/effective/not-expired/not-review-overdue, non-null supported removal profile, valid locations, adapter/endpoint check; if the profile is missing or unsupported, refuse activation and record `activation_refused` in a separate permitted audit path or raise without changing state; set `is_enabled = true`, `status = active`; insert `activated` event with the profile. Separate from approval. |
| `operator_suspend_authorization(...)` | Lock source/authorization; require non-null supported removal profile; set authorization `status = suspended`, disable source (`is_enabled = false`, `status = suspended`), cancel active runs for that source/version, insert `suspended` event with the profile. |
| `operator_revoke_authorization(...)` | Lock source/authorization; require non-null supported removal profile; set `status = revoked`, disable source, cancel active runs, perform immediate database-side removal/redaction required by the mandatory baseline, enqueue any external cleanup as `source_removal_operations`/`source_removal_steps` in the same transaction, record profile/reason, insert `revoked` event. Immediate default-deny; never claims external cleanup is complete. |
| `operator_reinstate_authorization(...)` | Only same version with unchanged evidence/scope, non-null supported removal profile, still effective, not expired/review overdue, and no other non-superseded approved version for that source; set `approved`; source stays disabled until activation; insert `reinstated` event with the profile. |
| `operator_deactivate_location(...)` | Restricted operator function in section 5.12. Locks source(s) → authorization(s) → affected active run(s) → target location in deterministic ID order; marks the location inactive; cancels or blocks affected active runs; writes `location_deactivated` events; commits atomically. Workers recheck location state and cannot continue with a deactivated location. |
| Retention/removal execution | Controlled retention/removal function/role runs the selected profile's immediate database side, clears expired retailer data, redacts snapshots, inserts minimal `takedown_step` / `retention_purged` audit events, and enqueues external object/cache steps in the same transaction. Runtime and normal operator do not run destructive retention cleanup. A separate restricted cleanup worker processes outbox steps; its progress is auditable and retryable. |
| `operator_exclude_authorization(...)` / `operator_mark_expired(...)` | Set terminal/excluded or expired status, disable source where required, insert matching event. |

**Atomicity rule:** inside each function, the authorization/source/location mutation, the corresponding `source_authorization_events` inserts, and any required `source_removal_operations`/`source_removal_steps` enqueue happen in one database transaction. If any audit or outbox insert fails, the function raises and the whole transaction rolls back. There is no separate commit between the change, the audit event, and the durable cleanup record. External B2 deletion and external cache invalidation are never part of this database transaction; the worker processes them after commit. Read paths deny access from the committed database state immediately.

**Allowed direct operations:** schema migrations/owner maintenance may create tables, functions, and fixed reference rows under review. Runtime and operator may read through approved views/functions; they may not directly insert, update, or delete `retailer_sources`, `source_authorizations`, `source_authorization_locations`, or `source_authorization_events`. Any emergency takedown must use the controlled operator functions so the audit path is preserved.

### 5.9 Authorization scope concurrency and version immutability

- **Immutable versions:** an approved version's scope, authorization basis, evidence, dates, processors, retention, removal profile, and location rows do not change. A change creates a new pending version. A pending version's locations and removal profile may change only through controlled operator functions with audit events.
- **Supersession:** approving a newer version locks the source, locks the new version, and locks any earlier non-superseded version (including a suspended version) in the same transaction. It sets `superseded_at = clock_timestamp()` on the earlier version, keeps its historical scope for provenance, and cancels active runs bound to it. No two non-superseded versions may be `approved` or `suspended` at the same time; the partial unique index enforces this. A new run uses the new version only after it is approved and, for retrieval, the source is activated.
- **Reinstatement:** a suspended version can return to `approved` only when it is the same version, its evidence/scope/removal profile are unchanged, it is still effective, not expired, not review-overdue, and no other non-superseded approved version exists for the source. The source remains disabled until explicit activation. The same transaction locks source and authorization first and writes a `reinstated` event.
- **Location narrowing/removal:** new location rows belong to the new version. Approval cancels runs bound to the superseded version; runs using removed locations cannot continue. Existing catalog/snapshot provenance keeps old authorization IDs. No grandfathering.
- **Revocation/suspension:** status changes, immediate database-side denial/redaction, outbox enqueue, and active-run cancellation happen in one operator transaction. Current display reads fail immediately after commit, even if external object deletion or cache invalidation is still pending or failed. Workers recheck at every protected step and write fence, so a process already running stops before its next call or write.
- **Serialization and actual lock order:** operator mutations lock `retailer_sources` then `source_authorizations` (`FOR UPDATE`). Run creation and queued extension lock the same rows separately in that order (`FOR SHARE`), then lock the run row, then location rows in sorted order. Worker claim/reclaim/heartbeat/finish/assert use source → authorization → run → locations, with separate lock statements. Set `clock_timestamp()` **after** acquiring the source and authorization locks and use it for all expiry, review, and lease checks. A joined `FOR SHARE OF s, a` statement must not be used as proof of lock order. Location deactivation uses the restricted operation in section 5.12, follows the same source → authorization → run → location order, and cancels or blocks affected active runs.
- **Verification requirement:** PostgreSQL lock acquisition order, wait behavior, and post-lock DB time must be verified with real concurrent sessions and tests. Use deliberate lock holders and inspect `pg_locks` or blocking behavior. Confirm that an authorization that expires while a transaction waits for a lock is denied after the wait. Confirm no deadlock between create, claim, heartbeat, location deactivation, and operator revocation. Do not claim the locking design is proven safe from the intended order alone.
- **Default deny:** a permission result is never cached in a job event or in memory. Every protected operation checks current database state and DB time. Expiry/review date, removal profile, revocation, suspension, supersession, source status, scope flag, and every run location are re-evaluated each time.

### 5.10 History, deletion, and retention

**Retention schedule.** These limits are maximums; a shorter retailer, contractual, or legal limit always wins. Store the deadline on each affected row and enforce it with database time.

| Data | Maximum retention | Starting point and enforcement |
| --- | --- | --- |
| Original flyer files and source page images | 7 days | Raw artifact deadline from `retrieved_at`; page image deadline from page `created_at`. Both capped at 168 hours and the authorization's shorter raw/page limit. Ephemeral raw bytes are deleted at run finish and never later than 7 days. |
| Extracted retailer data (listings, candidates, extracted snapshot fields, raw model output) | 30 days | Deadline from source extraction/observation time; capped at 30 days and the authorization's shorter `derived_retention_days`. Raw model output deadline capped at 30 days. |
| Price observations | 30 days | `retention_expires_at` from `observed_at`; capped at 30 days and the authorization's shorter `price_history_retention_days`. |
| Promotions and retailer-derived snapshot fields | 30 days | Promotions use their own `retention_expires_at`; snapshot items use `retailer_data_expires_at`. Both capped at 30 days and the source's shorter limit. Expired promotions leave active deals immediately even before retention cleanup. |
| Household-created collection shell, saved collection identity, shopping state, preferences, manual lists | User-controlled persistence | Retain until the household deletes them or a permission, retention, or legal requirement requires removal. They must not retain retailer-derived prices, promotions, images, or content beyond the applicable limit. |
| Audit events | Minimal permission/removal evidence only | Append-only. Exact duration is unresolved and subject to legal/contractual limits; do not describe it as permanent. No retailer product content. |

**What is retailer-derived vs user-created in a saved collection:**

- **User-created and persistent:** collection identity, `saved_at`, collection `name`, household preferences snapshot, item row identity, `display_order`, and all `shopping_*` fields (checked state, quantity, notes).
- **Retailer-derived and time-limited:** retailer and source identity, product/listing identity, product name and brand, category and size, prices, promotion fields, conditions, validity dates, image and product URLs, location fields, provenance pointers, ranking/comparison metadata, attribution/disclaimer text, and retrieval timestamps. These fields must be cleared or redacted at the retail deadline or immediately on permission removal.
- **Collection shell:** may remain with its identity, name, and shopping placeholders. It must not keep prices, promotions, images, product text, or retailer content after redaction. When all items are redacted, retailer-derived header metadata (`data_as_of`, retailer-derived warnings) is also cleared.

**Cleanup and foreign-key ordering.** The controlled retention/removal function runs as a dedicated non-login retention role, not the normal runtime or operator role. It locks the relevant source/authorization rows in the global order, skips any row that still has a valid authorization unless a removal profile requires removal, checks deadlines with clock_timestamp(), and processes in this order:

1. Purge expired/removed promotions first, then price observations, so their RESTRICT references to artifacts, runs, locations, and sources are released. History guards must permit this controlled deletion only for rows at or past their retention deadline or under a valid removal profile.
2. Purge rejected/unverified candidates, extraction attempts, page images, and source artifacts in dependency order. Candidate/attempt/page pointers with nullable references release their references as needed. Do not delete a source row, authorization row, or run row that still has required historical provenance.
3. Delete or deactivate expired listings only after their observations/promotions are handled. The existing listing-delete cascade remains a protected FK path; normal catalog cleanup should deactivate first.
4. Redact expired or removed `generated_collection_items` retailer-derived fields in the same transaction as the database-side removal or expiry decision. Do not defer this redaction to the external cleanup worker. The item row, collection shell, and `shopping_*` state remain. Set `retailer_data_state` to `expired` or `removed`, set `retailer_data_removed_at`, set `unavailable_reason`, and clear all fields listed in section 4.17.
5. Snapshots do not block artifact deletion because their traceability FKs are `ON DELETE SET NULL`. Clearing those pointers is allowed only inside the authorized controlled operation context; the guard never protects retailer content beyond its deadline.
6. For raw object bytes, page images, and external caches at their deadlines or under a removal profile, enqueue durable `source_removal_operations`/`source_removal_steps` in the same transaction as the database-side removal/redaction. Do not delete B2 objects or invalidate external caches as if they were part of the database transaction.
7. A separate restricted cleanup worker processes the outbox using the claim, lease, renewal, fencing, crash-recovery, retry, dead-letter, and completion contract in section 4.20. No database transaction or row lock stays open during external storage or cache calls. Each step is idempotent and retryable. A database row deletion is not reported as externally complete until the worker verifies the corresponding object/cache removal and every required step is completed. Reads stay denied from the database state regardless of worker status.
8. Clear or update derived read caches and export artifacts using the same permission/deadline gate. Audit a minimal `retention_purged`/`takedown_step` event; never store retailer content in audit events.

**Preserving `0007` history protections.** Existing `0007` behavior is preserved for all normal roles, with explicit narrow extensions:

| Existing `0007` guard | Current behavior | M1 change and implication |
| --- | --- | --- |
| `guard_price_observation_history` | Rejects every direct UPDATE; rejects direct DELETE, except FK-cascade DELETE when `pg_trigger_depth() > 1`. | Add nullable provenance FKs (`page_id`, `extraction_attempt_id`, `extraction_candidate_id`) with `ON DELETE SET NULL`. The updated guard must not trust trigger depth or a GUC alone. An FK-driven SET NULL is allowed only inside the non-forgeable trusted context in section 5.13: trusted non-login execution role plus private-schema context row for the current transaction, action, and exact target; only those nullable provenance columns may change non-null → null, and every price/identity/location/artifact field must be unchanged. Direct UPDATE and direct DELETE still fail for runtime and operator, and nested triggers or forged session settings outside the trusted context still fail. The controlled retention/removal role may delete only rows at or past `retention_expires_at` under the valid removal profile. |
| `guard_promotion_history` | Rejects direct DELETE except FK-cascade DELETE at depth > 1; rejects changes to price/terms and non-lifecycle fields; allows `status`, `last_seen_at`, `superseded_at`, `updated_at`. | Apply the same non-forgeable context check from section 5.13 for narrow FK SET NULL on nullable provenance pointers. Permit one paired action for `regular_price_observation_id` → null together with `regular_price_reliable` → false only inside the authorized operation and exact target; no other field may change. Direct term changes/deletes still fail, nested triggers and forged context outside the trusted context fail, and lifecycle updates remain allowed. Controlled delete is limited to expired or removed rows under a valid removal operation. |
| Listing deletion cascade | `price_observations` and `promotions` FK to listing is ON DELETE CASCADE; the delete guards allow FK cascade at depth > 1. | Preserve the protection for normal callers. A cascade is permitted only inside an authorized controlled retention/removal operation. Catalog listings should normally be deactivated, not deleted; this cascade is only for approved administrative or retention cleanup. |
| Snapshot immutability | Older draft allowed only FK SET NULL changes. | Allow household updates to `shopping_*` fields and controlled redaction by the retention/removal role. FK SET NULL on traceability pointers is allowed only inside the authorized operation context, not by trigger depth alone. Retailer-derived snapshot fields remain immutable for normal roles while available. |

**Missing or incomplete removal profile:** no activation, approval, reinstatement, or eligibility path may treat a null, blank, defaulted, or unsupported removal profile as valid. Pending authorizations may temporarily be null while being prepared; approval refuses until a valid profile is set. A pending removal-profile change is audited with `removal_profile_updated`. A profile cannot be changed after approval; a new version is required. Every accepted profile includes the owner-approved mandatory baseline in section 4.3. The four proposed names and their additional cleanup levels are implementation choices awaiting owner approval.

**PostgreSQL verification requirements:** Run executable PostgreSQL tests on the target PostgreSQL/Neon version for every history-guard exception. Required cases are listed in section 5.13: unauthorized protected updates; forged session settings/GUCs; direct privileged-helper calls; unauthorized role switching or privilege escalation; nested-trigger bypass attempts; context cleanup after commit and rollback; pooled-connection/transaction reuse; and valid controlled operations with only permitted column changes. Also test legitimate FK-driven `SET NULL`/cascade inside the trusted context, the controlled retention-role delete exception, and `clock_timestamp()` after lock acquisition. Do not use `pg_trigger_depth() > 1` or a custom GUC alone as authorization; if the explicit mechanism cannot distinguish these cases reliably, do not loosen the guard and do not proceed. No SQL in this document is tested truth.

### 5.11 Promotion regular-price reliability enforcement

- A promotion does not inherit reliability from the mere existence of an observation for the same listing/location.
- `regular_price_reliable = (regular_price_observation_id IS NOT NULL)` is a table check. A link without reliability or a reliable flag without a link is rejected.
- `validate_promotion_provenance` requires the linked observation to have `regular_price_reliable = true`, same `listing_id` (same product identity), same `retailer_id`, same `location_id`, same `collection_run_id`, and `observed_at <= promotion.observed_at`; both timestamps must fall inside the run window. Cross-run reuse is not allowed in V1.
- If the linked observation is deleted by an authorized controlled retention action, the FK SET NULL action inside that operation context clears the link and sets `regular_price_reliable = false` in the same update. Savings display must treat missing/unreliable regular price as no verified savings.
- Saved snapshot items copy `regular_price_reliable`; check `NOT regular_price_reliable OR regular_price IS NOT NULL`. The UI/API must not show a savings amount or percent from a null/unreliable regular price.

### 5.12 Restricted location-deactivation coordination

A restricted operator function (proposed name `operator_deactivate_location`) sets `retailer_locations.is_active = false` and coordinates all affected active runs. Only the operator role may execute it. It is owned by `grocerybunny_func_owner` with a fixed search path. Runtime and normal direct table writes cannot deactivate a location or cancel runs.

**Required lock and cancellation sequence:**

1. Pre-read the target location and candidate affected runs only to identify IDs to lock. Do not use that pre-read as proof of current state and do not lock the location first.
2. Lock every `retailer_sources` row for the location's retailer in deterministic `id` order with `FOR UPDATE`. This blocks new run creation, queued location addition, and worker state checks for those sources.
3. Lock every `source_authorizations` row for those sources in deterministic `id` order with `FOR UPDATE`.
4. Lock every active (`queued` or `running`) run for those sources whose `catalog_collection_run_locations` include the target location, in deterministic `id` order with `FOR UPDATE`. Re-scan after these locks to catch a run that committed before the source lock was acquired.
5. Lock the target `retailer_locations` row with `FOR UPDATE` last, then recheck that it belongs to the retailer and is still active. This is the global source → authorization → run → run-location/location order; never lock the location row first and then try to cancel runs.
6. Set `is_active = false` and `updated_at` from database time. Cancel each affected queued or running run that includes the target location: set a terminal cancelled state, safe `error_code = 'location_deactivated'`, and `finished_at` from database time. Runs for the same source that do not include this location remain unaffected if their locations stay active and authorized. Workers already inside a protected step lose the next heartbeat, assertion, finish, or catalog write fence and must stop.
7. Insert the `location_deactivated` audit event in `retailer_location_events` and, for each affected source, the matching audit event in `source_authorization_events` with run IDs in bounded `changed_fields`. The location change, run cancellation, and audit inserts commit in one transaction.

**Worker requirement:** every claim, reclaim, heartbeat, finish, `assert_run_operation_allowed`, and catalog write fence rechecks `is_active = true` for every run location after acquiring locks. No worker may proceed from a location list cached before the lock. A deactivated location never becomes usable again without a separate explicit audited operator action; deactivation never auto-reactivates.

**Deadlock avoidance:** all permission-sensitive paths use the same source → authorization → run → locations order. The operator locks all relevant sources before any authorization, all authorizations before any run, and all runs before the location. Multiple source, authorization, and run rows are locked in deterministic `id` order. Worker and run-creation paths lock the same parent rows before checking location rows, so a location deactivation cannot wait on a run while a worker waits on the source in the opposite order.

**Required concurrency tests:**

- Race location deactivation with run creation using that location: creation either commits first and the operator cancels the new run, or deactivation commits first and creation fails the active-location recheck; no run survives with the deactivated location.
- Race deactivation with queued location addition for that location: either addition commits first and the run is cancelled, or addition fails the active-location check.
- Race deactivation with claim, reclaim, heartbeat, finish, and catalog write fence: the worker either stops before claim/write or its next check fails; no catalog write, lease extension, or finalization succeeds after deactivation commits.
- Run a worker mid-run on a multi-location run: after one location is deactivated, the run cannot continue, and the worker's next protected operation is denied.
- Inspect `pg_locks`/blocking during deactivation with deliberate lock holders to confirm the source → authorization → run → location order and no deadlock with worker state functions or operator revocation.
- Confirm an unaffected run on a different active location of the same source remains usable, unless its authorization is also revoked or narrowed.

### 5.13 Protected history mutation authorization (non-forgeable operation context)

This section defines the trusted mechanism for protected history mutations and delete exceptions in `guard_price_observation_history`, `guard_promotion_history`, and `guard_generated_collection_item_snapshot`. It preserves the `0007_hardening.sql` protections. It does not weaken direct update/delete rules. The mechanism is a design contract only; no SQL, role, or test is implemented here.

**Security contract:**

- **Ordinary runtime access cannot authorize protected mutations.** The runtime role has no direct permission for the protected changes and no membership in the privileged execution role. It cannot grant itself privileges or set its role to the trusted non-login role.
- **Privileged function is the only context creator.** A dedicated non-login privileged execution role (proposed `grocerybunny_retention`; exact role name needs deployment approval) owns the protected-history `SECURITY DEFINER` functions. These functions have a fixed `SET search_path = pg_catalog, pg_temp`, fully schema-qualified references, `EXECUTE` revoked from `PUBLIC`, runtime, and operator, and only the specific controlled entry point granted to the intended operator or cleanup-worker role. The helper validates the actual calling login role (`session_user`) and permitted action before it does any work. Function ownership, fixed search path, schema ACLs, and execute grants must prevent runtime from invoking or impersonating the mechanism.
- **The helper establishes the context, then the trigger verifies it.** The helper validates the requested action, target rows, deadlines or valid removal profile, and locks permission rows in the global order. It inserts exact `protected_operation_context` records in the same transaction (section 4.22), performs only the permitted mutation, and deletes the context records before returning. If any check or insert fails, the whole transaction rolls back, including context rows. The trigger independently verifies:
  1. The execution role (`current_user`) is the trusted non-login protected-history role, not runtime, operator, migration owner, or `PUBLIC`.
  2. A private `protected_operation_context` row exists for `pg_current_xact_id()`, with an allowed `operation_action`, the exact `target_table`, and the exact `target_id` of the affected row.
  3. The action is permitted for that target table and the context row is not already consumed.
  4. The existing exact-column-delta rules still pass: only named nullable provenance pointers may become null; promotion `regular_price_observation_id` may become null only with `regular_price_reliable` true → false; every other field remains unchanged; snapshot redaction changes only permitted fields; DELETE is limited to a row at or past its retention deadline or covered by a valid removal operation.
- **Guard triggers are invoker functions.** The history guard triggers must not be `SECURITY DEFINER`, because that would hide the calling execution role from the `current_user` check. When runtime attempts a direct protected change, the trigger runs as runtime; it fails the trusted-role check (or fails to read the private context table) and denies the change. Only inside the privileged helper does the trigger run as the trusted non-login role.
- **Trigger depth is never authorization.** `pg_trigger_depth() > 1` may be recorded for diagnostics, but a legitimate FK-driven `SET NULL` or cascade is accepted only when it occurs inside this verified privileged execution context. Nested triggers invoked by runtime, operator, or another role still fail.
- **No trust in a custom GUC or session setting.** A transaction-local GUC may optionally carry an operation or correlation identifier as a lookup hint, but the trigger must not use it as proof of authorization. Runtime can set custom GUCs in its own session, so the guard independently requires the trusted execution role plus a matching private-schema context row for the current transaction, action, and target. Runtime cannot write the private table, cannot assume the trusted role, and cannot execute the helper; a forged GUC therefore fails the role and context checks. The same rule applies if a helper sets a GUC: the helper's authority comes from its restricted execution and validated caller, not from the setting.
- **Context is transaction-bound.** Context rows are keyed to `pg_current_xact_id()` and deleted by the helper before return or removed by rollback. A later transaction, including on a reused pooled connection, has a different transaction ID and cannot use an old row. Committed context rows are not reusable authorizations. The contract does not rely on clearing session state to prevent leaks.
- **`0007` protections remain in force.** Direct `UPDATE` of observations and direct term/price updates on promotions remain rejected. Direct `DELETE` outside the authorized context remains rejected. The update only replaces the trigger-depth exception with this explicit authorization path.

**Required PostgreSQL tests (must run on the target PostgreSQL/Neon version):**

- Direct unauthorized protected-column updates on `price_observations` and `promotions`, including price, terms, provenance, and deadline fields.
- Attempts to forge context with custom session settings or transaction-local GUCs, using the expected names and values, from runtime and operator sessions.
- Attempts to invoke each privileged helper directly as runtime, operator, `PUBLIC`, or an unrelated role.
- Unauthorized role switching, role membership abuse, and privilege escalation attempts (`SET ROLE`, grants, function-owner impersonation, SECURITY DEFINER misuse).
- Nested-trigger attempts to bypass the guard, including triggers that reach `pg_trigger_depth() > 1`.
- Context cleanup after successful commit and after rollback, including a failed helper that inserted a partial context record.
- Transaction reuse and pooled-connection safety: after commit or rollback, a new transaction on the same connection cannot reuse an old context row or GUC to authorize a protected change.
- Valid controlled operations changing only permitted columns and targets, including legitimate FK-driven `SET NULL`/cascade inside the helper, paired promotion reliability changes, and snapshot redaction; invalid targets or extra column changes must fail.

**Outstanding work:** exact role/schema names, `protected_operation_context` SQL, helper signatures, function grants, migration SQL, and all tests above remain future implementation and deployment work. Do not describe the mechanism as enforced until these exist and pass on the target PostgreSQL version.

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

Auth tables `SESSION`, `ACCOUNT`, and `VERIFICATION` are unchanged and omitted for clarity. The nine canonical categories are referenced by products, listings, interests, household selections, manual lists, and snapshots. `GROCERY_LISTS`/`GROCERY_LIST_ITEMS` are retained only for household-authored manual or custom lists, not for generated deals. Generated deal rows in `GENERATED_COLLECTION_ITEMS` carry the household's check-off/shopping state.

### 6.1 Household preference tables (new)

In this section, `user_id` is the single shared household account ID. No member, profile, or membership table is added. Authentication, session verification, and ownership checks still apply.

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
| 1 | `0009_reference_locations_preferences.sql` | Create `retailer_locations` and `retailer_location_events`; insert/update exactly the nine canonical categories; map category FKs and dedupe user selections; deactivate legacy aliases; reject the migration if legacy `holiday` has references that need classification; update/inactivate retailers and insert Jewel-Osco; create `user_product_interests`, `user_selected_locations`, `user_preference_state`; backfill preference state for existing household account selections. `grocery_list_items.category_id` is remapped with the same nine categories; no generated deal is copied into a manual list. | `0000`–`0008`; existing category/retailer/user tables. |
| 2 | `0010_sources_authorizations_events.sql` | Create `retailer_sources`, `source_authorizations`, `source_authorization_locations`, `source_authorization_events`, `source_removal_operations`, `source_removal_steps`; add no public/commercial display flags; add `authorization_basis`, `derived_retention_days`, max retention checks, mandatory removal-profile checks, pending-profile function, and update/supersession/activation checks; checks/indexes; composite FK for same-source supersession; partial unique for non-superseded approved/suspended versions; location-retailer validation trigger; authorization scope immutability and pending-change triggers; append-only audit and location-event triggers; removal-outbox lease, renewal, fencing, retry, dead-letter, and progress guards; controlled operator mutation functions with atomic audit inserts and durable outbox enqueue; restricted cleanup worker claim/renew/progress/complete/fail functions and operator retry function definitions (grants are deployment work). No source or authorization seed rows and no default removal profile. | `0009` for locations; `retailers`. |
| 3 | `0011_collection_run_coordination.sql` | Precheck legacy runs; alter `catalog_collection_runs` with source/authorization/source_type/error columns and composite targets/FKs; create `catalog_collection_run_locations` and scope trigger; create `eligible_sources` with explicit columns and no removed display fields, and require a valid removal profile; create restricted run/queued-location/claim/reclaim/heartbeat/finish/assert functions with separate source → authorization → run → location lock statements and post-lock DB time; add `operator_deactivate_location` with the same lock order and affected-run cancellation; add provenance guard trigger; revoke PUBLIC function execute. | `0010`; existing runs table. |
| 4 | `0012_catalog_extraction_provenance.sql` | Precheck legacy catalog rows; create `source_artifacts`, `source_pages`, `extraction_attempts`; alter `retailer_listings` for location, versioned uniqueness, and `retention_expires_at`; create `extraction_candidates` with retention deadline; alter `price_observations` and `promotions` for location/source/artifact/page/attempt/candidate/regular-price provenance and retention deadlines; add composite FKs/indexes; replace listing FKs; add promotion reliability checks/trigger; create the private schema, `protected_operation_context`, and protected-history helper/context functions from section 5.13; update history guards to replace trigger-depth-only authorization with the trusted role plus private transaction-bound context check (never a GUC alone), narrow FK SET NULL allowances, and controlled retention-role delete exception; add provenance triggers and controlled retention/removal function definitions with outbox enqueue. | `0009` locations; `0011` runs and restricted functions; existing listings/observations/promotions. |
| 5 | `0013_generation_snapshot_contract.sql` | Precheck legacy request-retailer rows; alter `deal_generation_request_retailers` for location snapshot/source/authorization/unavailable reason; add `generated_collections.saved_at` and header-retention cleanup support; relax retailer-derived NOT NULL columns on items as needed for redaction; add item location/source/authorization/artifact/page/attempt/candidate/attribution/reliability/ranking/comparison/display-order fields, `retailer_data_state`, `retailer_data_expires_at`, `retailer_data_removed_at`, `unavailable_reason`, and `shopping_*` household state fields; add checks/indexes; add header/item snapshot guards, shopping-state update permissions, retention redaction path, and snapshot provenance validation. Manual lists are not changed into a generated-deal workflow. | `0009`, `0010`, `0011`, `0012`; existing generation tables. |
| 6 | Deployment/ops step (not a Drizzle migration) | Create non-login function-owner, protected-history execution, retention/removal, cleanup-worker, non-owner runtime, and operator roles; transfer function ownership to the proper non-login owners (protected-history helpers to the protected-history role); restrict private-schema ACLs so runtime/operator have no USAGE/CREATE; apply fixed search paths and schema-qualified objects; revoke PUBLIC execute; apply explicit grants/revokes and ensure runtime/operator have no membership in trusted roles; verify runtime cannot insert runs/run-locations or write permission/outbox tables, cannot execute operator, retention, protected-history, or cleanup functions, cannot write the private context table or forge context with GUCs, and operator cannot bypass audit; verify worker lease/renewal/fencing/recovery behavior and verify the protected-history trusted context and retention/removal delete path work only for authorized targets and expired/removed rows. | All migrations; Neon roles exist; runtime/operator/retention/worker URLs use their roles. |

**Within-migration order for `0012`:** alter `retailer_listings` first, create `source_artifacts`, create `source_pages`, create `extraction_attempts`, create `extraction_candidates`, then alter `price_observations`, then `promotions`. Update history guards and controlled retention/removal functions after the new columns and FKs exist. This satisfies FK targets.

**Within-migration order for `0013`:** alter request-retailer rows, alter collections header, relax display NOT NULL columns needed for redaction, add item columns/FKs/checks/indexes, backfill/redaction prechecks, then create guards and validate shopping/retention triggers.

**Migration versus deployment:** proposed migrations define SQL objects only. They do not create login roles or change connection strings. `SECURITY DEFINER` ownership, restricted grants, and the retention-role delete path are deployment work and remain unproven until executed on a test branch and verified.

**Coordination consistency:** the retailer partial unique index stays unchanged. The new helper scope is still `retailerId` plus explicit `runId`; do not add a source-scoped lock. Inngest key `collection:<retailerId>` is a later application guard, not a migration object.

---

## 8. Existing-data compatibility and backfill strategy

### 8.1 Precheck expectations

Run these checks on the target local/Neon dev branch before applying migrations. Production is expected to have no live catalog collection, no runs, no artifacts, and no server saved collections from the new model.

| Data | Expected state | If incompatible rows exist |
| --- | --- | --- |
| `retailers` | `marianos`, `garden-fresh`, `walmart`, `target` seeded; no `jewel-osco` | Migration inserts/updates as designed. Historical Walmart/Target rows stay referenced. |
| `categories` | Ten existing rows, including legacy aliases and `holiday` | Insert the missing canonical rows; map FKs; deactivate aliases. Active canonical categories must be exactly nine after migration. If any row references legacy `holiday`, stop and require classification into one of the nine categories. |
| `canonical_products`, `retailer_listings`, `price_observations`, `promotions` | No production catalog rows; dev/test data may exist | No location/source/provenance can be proven. Stop migration and obtain owner approval to archive/delete dev/test rows. Do not assign a default location or fake source/authorization. |
| `catalog_collection_runs` | No production rows | Do not invent `source_id`/`authorization_id`. Archive/delete dev runs under approved cleanup before setting `NOT NULL`. |
| `deal_generation_request_retailers` | No rows lacking a selected location | Stop and obtain cleanup approval; do not invent a default store. |
| `generated_collections` / items | Possibly none; old demo/test rows may exist | Do not infer saved state. Keep `saved_at` null; new location/provenance fields stay null for legacy rows. Legacy retailer-derived item fields still need a retention/redaction deadline and cleanup path; do not leave them indefinitely. If the owner wants legacy rows removed, archive/delete under approved cleanup. |
| Better Auth tables | Owned by Better Auth | No change. Profile trigger from `0007` stays in place. |

### 8.2 Category and preference backfill

- Insert canonical category rows before mapping.
- Map all category FK columns listed in section 3.2 in one transaction. For `user_selected_categories`, map each legacy row to the canonical category ID and keep one row per `(user_id, canonical_category_id)`; add a temporary mapping table or CTE inside the migration, not a permanent table.
- Deactivate legacy category rows only after all FK mappings complete. If any reference cannot be mapped, stop. Legacy `holiday` has no automatic mapping; if referenced, stop and require classification into one of the nine categories.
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
- **Snapshot triggers:** do not drop the snapshot guard for normal fixes. The controlled retention/removal function and role are the only intended redaction exception and must be audited. Do not disable history guards to bypass retention cleanup; fix the controlled exception and test it.
- **Data loss limits:** dropped snapshots or audit rows cannot be restored from code; backups/branch retention are the recovery path. State this in the migration runbook.

---

## 10. Required tests and acceptance criteria

No tests are implemented by M1. These are required cases for the implementation milestone. Use synthetic fixtures and local test doubles; no live retailer/provider calls.

### 10.1 Reference, locations, and preferences

- Fresh migrations `0000`–`0013` apply cleanly. Reference tests assert exactly the three in-scope retailers are active, Walmart/Target inactive, Sam's absent, Garden Fresh display name updated, and Jewel-Osco present.
- Canonical categories: exactly nine active and no extra top-level category; names and slugs match section 3.2; legacy aliases inactive; FK mapping for products, listings, manual lists, household selections, and snapshot IDs correct; duplicate `meat` + `seafood` selection collapses to one canonical row; legacy `holiday` reference blocks migration until classified; snapshot `category_slug` text not silently rewritten.
- Locations: unique retailer/slug and external ID; composite FKs reject a listing/selection/request using another retailer's location; no default column or fallback; inactive location cannot be selected or used for a new run.
- Preferences: `PUT`/import replacement is all-or-nothing. A missing, inactive, or unauthorized location for one retailer rolls back changes for all retailers; a validation error after valid fields changes no rows; concurrent requests serialize through state-row lock; repeated import is idempotent; initial state backfill prevents automatic browser overwrite; uninitialized user import is explicit; cross-retailer location rejected; unique normalized interest rejects duplicate; interest limit and label length checks reject invalid payloads; server state wins after initialization.

### 10.2 Sources, permissions, and audit

- Defaults: source created with `is_enabled = false`, `status = 'pending'`, all authorization flags `false`; no migration seed creates an approved authorization or enabled source.
- Source status/enable checks reject inconsistent combinations; source `config` non-object rejected; location-retailer trigger rejects cross-retailer authorization location.
- Authorization: version unique; at most one non-superseded `approved` or `suspended` row per source; approved row requires reviewer, evidence consistent with `authorization_basis`, non-null supported removal profile, and valid retention caps; null/blank/defaulted/unsupported removal profile prevents approval, activation, reinstatement, and eligibility; `authorization_basis` and evidence type cannot misrepresent a terms assessment as written permission; manual household retrieval requires `on_demand_allowed = true` and `automated_retrieval_allowed = false`; retention/AI/derived-storage dependency checks hold; no public or commercial display field exists; `eligible_sources` excludes pending, suspended, expired, review-overdue, revoked, excluded, superseded, disabled, and profile-less rows; date boundaries tested with DB `clock_timestamp()`; supersedes must be same source and lower version; approved scope/location/profile changes rejected.
- Audit and controlled mutations: every create/approve/suspend/revoke/reinstate/supersede/scope-change/removal-profile-change goes through operator functions; `source_authorization_events` rejects UPDATE/DELETE; audit insert failure rolls back the permission change; removal profile changes use `removal_profile_updated`; operator and runtime cannot directly write source/authorization/location/event tables; runtime cannot execute operator functions. A pending profile may be set/changed only while pending; activation of a version with a missing or unsupported profile is refused.
- Runtime privilege test: runtime role cannot directly `INSERT`/`UPDATE`/`DELETE` runs or run locations, cannot update/delete authorization records, cannot execute functions as `PUBLIC`, and can execute only the granted runtime functions.

### 10.3 Collection runs and coordination

- `create_collection_run` succeeds only with an enabled active source, current approved/effective/not-expired/not-review-overdue authorization, non-null valid removal profile, `retrieval_allowed` and `on_demand_allowed`, active locations belonging to the retailer, at least one location, no duplicate inputs, and complete authorization coverage. Empty, duplicate, cross-retailer, inactive, uncovered, expired, suspended, revoked, superseded, profile-less, or missing-flag inputs fail; no partial run or location rows commit. Caller-supplied timestamp cannot change the decision.
- Direct inserts by runtime are denied. Existing partial unique index allows one active run per retailer and blocks a second source or location. `23505` path reloads the existing run.
- Queued location addition: function requires queued status, valid removal profile, `retrieval_allowed` + `on_demand_allowed`, current authorization, and coverage; locks source then authorization then run then location. Race test with concurrent claim: either the worker sees every added location after the extension commit, or the extension sees `running` and returns the busy/waiting branch. No lost location.
- Restricted state functions: claim/reclaim/heartbeat/finish/assert lock source then authorization then run then all run locations; every one rechecks current authorization, source status, valid removal profile, and every run location active/covered; expiry/review/lease checks use `clock_timestamp()` after locks; stale attempt heartbeat/finalize rejected; catalog write fence/assert rejects stale/cancelled/revoked/superseded/expired worker. Expired/revoked run cannot be claimed even if caller passes old time.
- Overlapping versions: approval of a new version supersedes an earlier approved or suspended version in the same transaction; reinstatement is refused if another non-superseded approved version exists; a suspended version cannot coexist as current with a newer approved version; runs bound to the superseded version are cancelled.
- Lock verification: use two concurrent sessions and deliberately held locks to prove source → authorization → run → locations acquisition order, prove an authorization that expires during a lock wait is denied with post-lock DB time, and prove no deadlock between create, claim, heartbeat, location deactivation, and revocation. A description of intended order is not evidence of safe locking.
- Location deactivation: `operator_deactivate_location` follows source → authorization → run → location, marks the location inactive, cancels affected active runs, and writes audit events in one transaction. Race tests cover run creation, queued location addition, claim, reclaim, heartbeat, finish, and catalog write with deactivation. An unaffected run on another active location of the same source keeps working. Workers recheck every run location and never use a cached lock-free location list.
- Inngest event behavior is later M5/M6; schema tests only verify lock/lease invariants.

### 10.4 Catalog, extraction, and snapshots

- Listings: location-scoped unique source key and external ID; cross-retailer location FK rejected; same product at two stores creates two listings; old location-less rows are not fabricated.
- Provenance: artifact/run/source/authorization consistency FKs reject mismatches; page/attempt/candidate triggers reject cross-run/cross-artifact/cross-location links; candidate location must be in run locations; accepted candidate requires a listing at the same location.
- Price reliability: a promotion cannot set `regular_price_reliable = true` without a link; a link to an observation with `regular_price_reliable = false`, different listing/retailer/location/run, observation time after promotion time, or outside run window is rejected. Missing/unreliable regular price gives no verified savings. FK set null clears the link and sets the flag false.
- History guards: observation UPDATE/DELETE rejected; promotion term UPDATE/DELETE rejected; lifecycle fields allowed; FK-driven `SET NULL` on allowed provenance pointers works only inside the non-forgeable trusted context in section 5.13; forged GUCs/session settings, direct helper calls, role switching/escalation, nested triggers, and direct attempts to make the same changes fail; context is cleaned after commit and rollback and cannot leak across pooled transactions; `0007` protections remain in force for normal callers. Controlled retention/removal delete succeeds only for rows at or past their deadline or under a valid removal profile and fails for unexpired rows.
- Snapshots and shopping state: new collection has `saved_at IS NULL`; Save sets it once and only changes name; repeated Save is idempotent per request; item retailer-derived display fields cannot be updated by normal runtime; household updates to `shopping_checked`, `shopping_checked_at`, `shopping_quantity`, `shopping_notes`, and `shopping_updated_at` succeed and do not change `retailer_data_expires_at`; checking off does not extend retention; traceability `SET NULL` works; direct item DELETE rejected; cascade delete with collection works; ranking/comparison JSON object checks hold; location/source/authorization provenance copied; legacy rows remain nullable and are not inferred as saved.
- Retention/redaction and async cleanup: 7-day raw artifact/page-image deadlines, 30-day extracted/price deadlines, and shorter authorization deadlines are enforced; expired/removed items clear all retailer-derived fields, set `retailer_data_state` and `retailer_data_removed_at`, preserve collection identity, unaffected deals, and shopping state, and expose no old price, promotion, image, link, or retailer content; artifact deletion succeeds after dependent promotions/observations are purged; snapshot FKs do not block cleanup. The database transaction records `source_removal_operations`/`source_removal_steps` and does not claim external deletion complete. A cleanup worker processes B2 object deletion and cache invalidation idempotently, retries failures, records progress, and never restores access. Reads stay denied while cleanup is pending or failed. Manual `grocery_lists` rows are not populated by generated deals.
- Removal worker lease and fencing: concurrent workers claim eligible pending, retryable, or expired-lease operations with `FOR UPDATE SKIP LOCKED`; a claimed operation/step records owner and lease expiration; renewal extends only the current unexpired owner/generation; a crashed worker's expired lease can be reclaimed; the new claim increments `lease_generation`; the stale worker's renewal, step progress/completion, or operation completion/failure is rejected and cannot overwrite the newer result; no database transaction or row lock stays open during external storage/cache calls; transient errors retry with bounded backoff, attempt exhaustion reaches `dead_letter`, operator retry is restricted to terminal `failed`/`dead_letter` operations with no active lease, and completion is refused until every required step and `verify_cleanup` is complete.
- Removal profile baseline: for every proposed profile, verify immediate collection stop, immediate read denial, removal/redaction from active catalogs, saved collections, and caches, preservation of collection identity/unaffected deals/shopping state, safe removal explanation, and no exposure of old price/promotion/retailer content. Verify no profile weakens the baseline.
- Precheck tests: migration aborts with a clear message when legacy runs/catalog/request rows cannot be mapped; no fake authorization/location is created. Legacy `holiday` references block migration.

### 10.5 Migration and rollback checks

- Apply migrations on a fresh test database; verify all constraints/indexes exist and seed counts match expectations. Apply on a dev snapshot with incompatible rows and verify the precheck stops before destructive changes. Verify branch restore/rollback procedure and that rollback does not reactivate out-of-scope retailers or enable sources.

### 10.6 DC3.9 correction test matrix

| Test area | Required case | Expected result |
| --- | --- | --- |
| Expired authorization and timestamp manipulation | Approval expired at DB time; caller tries earlier date via API body or function argument; function signature has no timestamp input. | Function ignores caller time; creation/extension/claim denied; no run/location written. Attempting to pass an extra time argument fails at call boundary. |
| Expired at exact boundary | `effective_at = clock_timestamp()`, `expires_at = clock_timestamp()`, review due at boundary. | Start inclusive, expiry/review exclusive as defined; deny at/after expiry and review due. DB time only. |
| Missing activity permissions | Approved/effective authorization with `retrieval_allowed = false`; with `on_demand_allowed = false`; with `ai_processing_allowed = false`; with `raw_storage_allowed = false`; with `derived_storage_allowed = false`; with `price_history_allowed = false`; with `saved_snapshot_allowed = false`; with display/comparison flags false. | Each operation denied at its specified checkpoint; no partial run, network call, model call, raw object, catalog row, history row, or snapshot as applicable. |
| Worker trigger flag | V1 on-demand run: worker requires `retrieval_allowed` + `on_demand_allowed`. Future automated trigger: worker requires `retrieval_allowed` + `automated_retrieval_allowed`. Missing trigger flag stops before adapter call. | No adapter call on denial; run cancelled/failed safely. |
| Revocation and supersession | Create run; revoke auth; also test suspend, exclude, mark expired, and approve superseding version. | Operator transaction disables source, cancels active runs, writes audit; worker stops at next check/write; old run never writes; new run requires new version. |
| Authorization-location scope changes | Pending version adds/removes location; approve new version; old version scope/location rows attempted update. | Approved old rows immutable; pending change audited; approval supersedes old version and cancels old runs; new version uses new scope. |
| Concurrent run creation and location extension | Race create/add-location with approve/supersede/revoke; race add-location with operator revocation. | Global lock order serializes; either run commits before operator and is cancelled, or creation waits and fails permission check. No run outlives revocation. |
| Worker claim races | Concurrent claim, reclaim, queued location extension, heartbeat, finish. | One winner; row locks; attempt fencing; stale worker loses lease and cannot write/finalize; worker sees full location set. |
| Unauthorized direct table writes | Runtime attempts direct INSERT/UPDATE/DELETE on runs, run locations, sources, authorizations, authorization locations, events; attempts direct DML on price/promotion/catalog tables where privilege should be restricted; attempts execute operator functions; PUBLIC attempts execute restricted functions. | Direct writes denied for restricted tables; operator functions denied to runtime; PUBLIC execute denied; only granted functions/selects succeed. Catalog limitation explicitly recorded if direct writes remain. |
| Audit-event atomicity | Force audit insert failure in create/approve/suspend/revoke/supersede/scope-update function. | Entire mutation rolls back; no partial status/location/source/run change; no event row. Successful mutation always has matching event in same transaction. |
| Cross-source and cross-location FK violations | Try supersedes from another source/higher version; source auth on another retailer's location; listing/request location on another retailer; run location outside authorization; observation/promotion with mismatched run/source/location/retailer; candidate/artifact/page/attempt mismatch; snapshot provenance mismatch. | Each rejected by composite FK, check, or named trigger; error is safe and no partial row commits. |
| History immutability and deletion | Direct UPDATE/DELETE on observation; direct term UPDATE/DELETE on promotion; approved listing delete cascade; provenance page cleanup causing FK SET NULL; snapshot pointer cleanup. | Direct updates/deletes rejected; lifecycle updates allowed; FK SET NULL and cascade allowed only inside the non-forgeable trusted context in section 5.13, only for named nullable pointers with all other fields unchanged; promotion link null also sets reliability false; direct attempts and nested triggers outside that context fail; audit/history preserved. |
| Protected history operation context | Direct unauthorized protected-column updates; forge context with custom session settings/GUCs using expected names/values; invoke privileged helpers directly as runtime/operator/PUBLIC/unrelated role; unauthorized role switching, membership abuse, or privilege escalation; nested triggers reaching depth > 1; context cleanup after commit and rollback; transaction reuse on pooled connections; valid controlled operations changing only permitted columns/targets. | Only the trusted non-login execution role plus matching private-schema transaction-bound context row for the exact action/target authorizes a protected change; exact column-delta rules remain; GUCs, direct calls, role switching, and nested triggers fail; stale context does not leak to later transactions; `0007` protections remain in force. Tests must run on the target PostgreSQL/Neon version. |
| Trigger-depth and nested-trigger bypass | As runtime/operator, create or invoke a nested trigger that performs protected observation/promotion DELETE or SET NULL so `pg_trigger_depth() > 1`. Repeat with direct DML, direct function calls, role changes, and function-owner context attempts. | No protected change succeeds unless it runs inside the trusted non-login protected-history context with exact allowed targets/deltas. Trigger depth alone never authorizes. `0007` protections remain in force. Tests must run on the target PostgreSQL/Neon version. |
| Removal worker lease and fencing | Race concurrent claims of pending/retryable/expired-lease operations; expire a worker lease while it is mid-external-call; let a new worker reclaim; have the stale worker try renew, step completion, and operation completion/failure; test transient retries, max-attempt exhaustion to `dead_letter`, non-retryable `failed`, operator retry with/without active lease, and completion with pending/failed verification step. Confirm no transaction or row lock is held during external storage/cache calls. | Atomic claim with `FOR UPDATE SKIP LOCKED` gives one owner; claim/reclaim increments `lease_generation` and sets lease owner/expiry; renewal and every worker write require matching current lease and fence; stale worker writes affect zero rows and stop; crash recovery safely resumes; retry/backoff/dead-letter/operator-retry rules hold; completion requires all required steps and successful `verify_cleanup`; reads stay denied throughout. |
| Unreliable regular-price observations | Link promotion to observation with `regular_price_reliable = false`; same listing but wrong run/location/retailer/time; observation after promotion; missing regular price snapshot. | Link/flag rejected; no verified savings claim; snapshot check rejects reliable flag with null regular price. |
| Removed display permissions and nine categories | Search schema/views/SQL/permission matrix for the two removed display-permission columns; assert exactly nine active canonical categories and no extra top-level category; test manual household retrieval basis and evidence; try public/anonymous read and public-share routes. | No removed field exists anywhere; no public or commercial display permission field replaces it; only the nine categories are active; anonymous/public access is denied; manual assessment records the actual basis and never claims written permission. |
| Mandatory removal profile | Create pending authorization with null/blank/unsupported profile; attempt approve, activate, reinstate, and eligibility read; set a pending profile through the operator function; change profile after approval; attempt activation through direct SQL. | Null/blank/unsupported profile blocks approval, activation, reinstatement, and eligibility; pending profile set/change is audited with `removal_profile_updated`; approved profile is immutable; activation fails without a valid profile; no default profile is assumed. The owner-approved mandatory baseline applies to every profile; proposed profile names are not treated as approved. |
| Removal profile baseline and async cleanup | Trigger each proposed profile; check collection stop, active catalog/saved-collection/cache removal, preservation of collection identity/unaffected deals/shopping state, safe explanation, and no old retailer content. Simulate external object/cache deletion failure and retry. | Every profile meets the mandatory baseline and never weakens it. The database transaction commits permission denial, DB redaction, run cancellation, and outbox entry; it does not claim external deletion complete. Reads deny while cleanup is pending or failed; worker retries idempotently and records progress/failure; successful external cleanup never re-enables access. |
| Lock order and lock-wait expiry | Hold a lock on source/authorization in session A; start run creation/claim/reclaim/heartbeat in session B with authorization expiring during the wait; inspect `pg_locks`/blocking; repeat with location deactivation and operator revocation. | Session B waits in source → authorization → run → locations order; after wait it uses post-lock `clock_timestamp()` and denies expired authorization; no stale location passes; no deadlock; all run locations rechecked on claim/reclaim/heartbeat/finish/assert. |
| Location deactivation coordination | Race `operator_deactivate_location` with run creation, queued location addition, claim, reclaim, heartbeat, finish, catalog write, and operator revocation; test a worker mid-run on a multi-location run; test an unaffected run on another active location. | Deactivation locks source → authorization → run → location in deterministic order, marks the location inactive, cancels affected active runs, and writes audit events atomically. Creation/addition either commits first and is cancelled or fails; workers stop before the next protected operation/write; no reverse lock order or deadlock; unaffected runs continue. |
| Retention cleanup and redaction | Set 7-day raw/page deadlines and 30-day extracted/price deadlines; shorten via authorization; expire data; run controlled cleanup; check saved item, collection shell, shopping state, artifacts, FKs, caches, outbox rows/leases/generations, and audit event; try normal runtime delete/redact; simulate worker crash, expired lease, stale worker result, retry, dead-letter, operator retry, and duplicate delivery. | Expired raw bytes and retailer-derived fields removed at deadline; shorter limit wins; snapshot item keeps identity/shopping state but clears all retailer content; artifact FK cleanup succeeds; shopping check-off did not extend deadline; runtime cannot delete/redact; outbox records external work and reads deny regardless of pending/failed cleanup; worker steps are idempotent, leased, fenced, retryable, and dead-lettered safely; audit contains only minimal evidence. |
| Role/search-path hardening | Inspect function owner, `SECURITY DEFINER`, configured search_path, schema qualification, ACLs; attempt object shadowing with a user-created table/function in a writable schema; inspect function ownership and grants after deployment. | Function owned by non-login function owner; fixed `pg_catalog, pg_temp`; all sensitive references qualified; no PUBLIC execute; shadow object has no effect; retention role is separate; migration-created objects are not claimed secure before deployment transfer and verification. |

---

## 11. DC3.9 security and integrity correction record

This correction pass preserves the M1 architecture and settled DC3.8 decisions. It corrects the issues below; each item is design-only.

| # | Issue found | Resolution in this revision | Remaining limitation / risk |
| --- | --- | --- | --- |
| 1 | `create_collection_run` and `add_collection_run_location` took caller `p_now`, so a caller could claim an expired authorization was still valid. | Removed every timestamp argument from permission-enforcing functions. They use internal `clock_timestamp()` for effective, expiry, review, and queue/audit time. Added the same rule to `assert_run_operation_allowed`, claim/reclaim/heartbeat/finish functions, and `eligible_sources`. Added expiry/time-manipulation tests. | Database time depends on trusted server clock/timezone. Application must not pass timestamps to permission functions. Tests must cover boundary semantics. |
| 2 | Approval status was checked, but operation flags were not tied to each operation. | Added section 5.7 matrix and flags in run functions; worker checks retrieval + trigger flag; AI, raw, derived, history, display, comparison, snapshot, export flags each have a named checkpoint and denial behavior. | Catalog/history write flags are still enforced by worker gate plus transaction guard, not fully by DB table privileges, unless catalog persistence moves behind restricted functions. Recorded as remaining risk. |
| 3 | Authorization location scope could race with run creation, extension, claim, and revocation; approved scope could be edited. | Approved versions and their location rows are immutable. Scope changes create a new version; approval supersedes old version and cancels old runs atomically. Defined global lock order source → authorization → run → locations and worker rechecks at every protected step. Added concurrency/revocation tests. | Requires all mutation and worker paths to use the same lock order and restricted functions. Any direct owner SQL outside the procedure can bypass. |
| 4 | SECURITY DEFINER functions lacked a concrete owner/search_path/grant model. | Added non-login `grocerybunny_func_owner`, fixed `pg_catalog, pg_temp` search path, `public.`-qualified references, PUBLIC execute revocation, explicit runtime/operator grants, direct-write revokes, and deployment sequence. | Not effective until roles exist and runtime uses a non-owner role. Currently role separation is not implemented; until then database enforcement cannot be claimed secure. |
| 5 | Append-only audit table did not prove audit events are written with every mutation. | Added controlled operator functions for source creation, authorization creation, pending scope changes, approval, supersession, activation, suspend, revoke, reinstate, exclude, and expiry recording. Each mutation and event insert is one transaction. Direct DML on permission tables revoked. | Operator function implementation is future work; role grants/verification and operator access controls remain owner-approved deployment work. |
| 6 | Supersession FK could point to another source/version; some cross-entity links relied only on application checks; composite FK targets were not registered. | Added same-source composite supersession FK plus earlier-version trigger; added run-location scope, request provenance, and snapshot provenance guards; added composite FK target register and tightened candidate/attempt/artifact links. Existing data is never given invented authorization. | Trigger checks require tests. Page/attempt/candidate provenance still uses named triggers where nullable composite SET NULL would be unsafe. |
| 7 | History guard interaction with new FK `SET NULL` actions was not explicit; new regular-price consistency could conflict with immutable promotion guard. | Documented exact `0007` behavior and narrow extensions: FK-driven SET NULL only at trigger depth > 1 for named nullable pointers, all other fields unchanged; paired regular-price link null with reliability false. Direct updates/deletes remain blocked. Documented retention/removal/audit interplay. | Superseded by the explicit operation-context requirement in section 5.10 and section 11.3; trigger depth alone is not authorization. Mechanism still requires executable PostgreSQL tests and role deployment. |
| 8 | Promotion reliability could be inferred from an observation existing at the same listing/location (or any observation link). | Enforced `regular_price_reliable = (regular_price_observation_id IS NOT NULL)` plus trigger that requires linked observation reliable, same listing/retailer/location/run, observation time ≤ promotion time, and both within run window. FK set-null clears reliability. Tests added. | V1 deliberately rejects cross-run observation reuse; any future history reuse rule needs a new owner decision and schema trigger update. |
| 9 | `eligible_sources` selected `a.*`, risking duplicate column names; SQL/grants/signatures were not fully aligned; completion metadata falsely said no commit existed. | View now lists explicit unique columns, uses `clock_timestamp()`, omits sensitive notes/config. Function signatures, grants, roles, and table grants are aligned. | Completion metadata corrected in section 11.3. SQL remains design reference; implementation must generate/review real migration SQL and test on a branch. |

### 11.1 Validation recheck performed

Rechecked this M1 document against DC3.1–DC3.8, existing Drizzle schema, migrations `0000`–`0008`, existing `src/db/collection-runs.js` lease helpers, `0007` history guards, the three-retailer scope, and the nine canonical categories. Confirmed the settled DC3.8 decisions remain consistent except where superseded by the current owner decisions. Added the DC3.9 correction test matrix in section 10.6. No application/schema/migration/database/deployment/role changes were made in this pass.

### 11.2 Owner-decision reconciliation record

This pass reconciles M1 with the current owner decisions and corrects remaining determined issues. It is design-only and does not change migrations, code, database, or roles.

- Removed both public-display and commercial-display permission fields everywhere in M1: table contract, activity flags, `eligible_sources`, permission matrix, tests, and explanations. No public or commercial display permission field replaces them.
- Reduced the canonical top-level category set to exactly nine: Produce; Meat, poultry & seafood; Dairy & eggs; Bakery & bread; Pantry & cooking essentials; Frozen foods; Snacks & sweets; Beverages; Household essentials. Legacy `holiday` has no automatic mapping; references block migration until classified.
- Made generated deal items the household shopping list. Added household-owned `shopping_checked`, `shopping_checked_at`, `shopping_quantity`, `shopping_notes`, and `shopping_updated_at` fields to `generated_collection_items`. Retained `grocery_lists`/`grocery_list_items` only for distinct manual/custom lists; no generated deal copy or duplicate workflow is designed.
- Made the removal profile mandatory before approval or activation. Added pending-profile validation/audit, activation refusal for missing/unsupported profiles, and the profile behavior contract. Exact profile names and behavior still require owner approval.
- Added retention caps: raw artifacts and page images no later than 7 days; extracted data, listings, candidates, raw model output, promotions, and snapshot retailer fields no later than 30 days; price observations no later than 30 days. Added `derived_retention_days` and per-row deadline fields. Shorter source limits win.
- Reconciled saved snapshots with retention: retailer-derived fields have a deadline and redaction path; household identity and shopping state persist; retailer fields are cleared; dependent promotion/observation cleanup occurs before artifact deletion; snapshot FKs use `SET NULL`; external bytes/caches are removed too.
- Distinguished source-assessment evidence from written permission: added `authorization_basis` and assessment evidence types; public access alone remains insufficient; manual household retrieval is on-demand only, not automated, bulk, unattended, access-bypassing, or reusable outside the household.
- Corrected concurrency wording: separate lock statements in source → authorization → run → locations order; evaluate `clock_timestamp()` after locks; claim/reclaim/heartbeat/finish/assert recheck all run locations and authorizations; approval supersedes suspended versions; reinstatement cannot overlap an approved version. Lock behavior still needs real PostgreSQL tests.
- Clarified schema/migration/deployment boundaries: proposed migrations define objects; role creation, function-owner transfer, grants, runtime connection switch, and retention-role behavior remain deployment work and are not implemented or proven.
- Added/updated test cases for removed fields, nine categories, mandatory removal profile, manual evidence basis, lock-wait expiry, overlapping versions, retention cleanup, shopping state, and snapshot redaction.

### 11.3 Review-finding correction record (committed as `0113e879`)

That pass corrected four review findings on the owner-reconciled M1 contract and edited only this document. It was committed and pushed as `main` commit `0113e8791f76e5a2453461bf960b70d214c7f7dd`. No migration, application code, database, role, or live infrastructure was changed.

| # | Finding | Resolution in this revision | Remaining limitation / risk |
| --- | --- | --- | --- |
| 1 | Removal profiles could weaken the OD-02/OD-03 baseline, and proposed profile names could be mistaken for owner-approved decisions. | Section 4.3 now states the mandatory owner-approved baseline for every profile: stop collection, make retailer data unavailable, remove or redact from active catalogs/saved collections/caches, preserve collection identity and unaffected deals, and explain removal without exposing retailer content. Profiles may add stronger cleanup only. The four names and their differences are marked as proposed implementation choices, not owner-approved. | Owner must approve any concrete profile catalog and detailed behavior before implementation. |
| 2 | Wording implied PostgreSQL could atomically delete external B2 objects or invalidate caches in the database transaction. | Added the durable async cleanup sequence in section 4.3 and conceptual `source_removal_operations`/`source_removal_steps` in section 4.20. The operator transaction disables access, performs immediate database redaction, cancels or blocks runs, and enqueues external steps. A separate worker deletes objects and invalidates caches idempotently, with retry, progress, failure state, and audit. Read paths deny immediately even if cleanup is pending or failed. | Worker implementation, storage/cache APIs, retry/backoff limits, dead-letter handling, backup handling, and cleanup ownership remain unresolved technical/deployment decisions. |
| 3 | `pg_trigger_depth() > 1` alone was treated as proof of a legitimate FK-driven change. | Section 5.10 and section 5.6 now preserve `0007` protections but require an explicit privileged mechanism for protected FK `SET NULL`/cascade and retention deletes. Authorization must come from a dedicated non-login retention/removal role, restricted functions, and a transaction-scoped operation context, plus exact column-delta checks. Trigger depth is not authorization. Added required PostgreSQL tests for legitimate FK actions, direct equivalents, nested triggers, and bypass attempts. | Exact operation-context SQL and role grants remain design work. They must pass executable tests on the target PostgreSQL/Neon version before use; do not loosen guards if the mechanism cannot distinguish the cases. |
| 4 | Location deactivation lock order and affected-run coordination were incomplete. | Added restricted `operator_deactivate_location` in section 5.12 and the location lifecycle audit table in section 4.21. It locks source → authorization → affected active run → target location in deterministic ID order, marks the location inactive, cancels affected runs, and writes audit events in one transaction. Workers recheck every run location and cannot continue. Added concurrency tests for creation, location addition, claim/reclaim/heartbeat/finish, catalog write, mid-run work, unaffected runs, and deadlocks. | Requires implementation as a restricted function and real concurrent-session verification. Exact function signature and error codes need review. |
| 5 | Document metadata described an earlier commit and correction pass inaccurately. | That pass corrected its metadata and identified the baseline commit `9779105` and the design-only status. It was later committed and pushed as `0113e8791f76e5a2453461bf960b70d214c7f7dd`. Current metadata is in the header, section 11.4, and section 13. | None for that pass; implementation review still required. |

### 11.4 Final technical correction record (current pass)

This final pass addresses only review findings A (removal worker reliability) and B (non-forgeable protected-history authorization). It edits only this document. The correction baseline is `main` at commit `0113e8791f76e5a2453461bf960b70d214c7f7dd`; the prior review-finding pass is committed and pushed there. No migration, application code, database, role, or live infrastructure was changed. The pass is committed and pushed after verification.

| # | Finding | Resolution in this revision | Remaining limitation / risk |
| --- | --- | --- | --- |
| A | Removal worker lease, crash recovery, and stale-worker protection were not fully specified. | Section 4.20 now defines lease owner, lease expiry, last heartbeat, fencing `lease_generation`, `max_attempts`, `dead_letter`, atomic claim with `FOR UPDATE SKIP LOCKED`, lease renewal, crash reclaim, stale-worker rejection on every write, no transaction/lock during external calls, idempotency, retry/backoff/failure/dead-letter, restricted operator retry, and completion only after all required steps plus `verify_cleanup`. Section 10 adds worker lease/fencing tests. | Exact worker code, lease duration, backoff schedule, `max_attempts` value, storage/cache retry API, dead-letter operations, and backup handling remain future technical/deployment decisions. |
| B | Protected history mutation context needed stronger guarantees against forgery and GUC spoofing. | Added private-schema `protected_operation_context` in section 4.22 and the full security contract in section 5.13. Only a restricted privileged helper running as a dedicated non-login execution role can create a transaction-bound context row. Guards verify trusted role, current transaction, permitted action, exact target, and exact column deltas. GUCs/session settings are never trusted alone. Added required PostgreSQL tests for unauthorized updates, GUC forgery, direct helper calls, role switching/escalation, nested triggers, context cleanup after commit/rollback, pooled-connection reuse, and valid controlled changes. | Exact role/schema names, context-table/helper SQL, migrations, grants, and executable PostgreSQL tests remain future implementation and deployment work. |
| C | Document metadata still described the earlier correction pass as uncommitted. | Header, section 11.3, section 11.4, and section 13 now record the actual baseline `0113e8791f76e5a2453461bf960b70d214c7f7dd` and state that the prior correction is committed and pushed. | None for this document; independent technical re-review remains required. |

---

## 12. Unresolved owner decisions and approvals

### 12.1 Settled decisions applied (not reopened)

- Owner decisions applied: no public or commercial display permission fields; exactly nine canonical top-level categories; generated deals are the shopping list with integrated check-off state; removal profile is mandatory before activation/approval; original flyers at most 7 days, extracted retailer data at most 30 days, price observations at most 30 days, shorter limits win.
- D1 retailer scope: Mariano's, Garden Fresh Market, Jewel-Osco only; Walmart/Target inactive; Sam's Club excluded.
- D2 one explicitly household-selected confirmed location per retailer; no default fallback; 60089 reference area; Mariano's Lake Zurich; nearest suitable Garden Fresh Market and Jewel-Osco subject to household confirmation; location-scoped listings, pricing, runs, requests, ranking, comparison, and snapshots.
- D3 exactly nine canonical categories and the legacy mappings in section 3.2.
- D4 shared household account; server preferences and selected locations authoritative; explicit confirmed browser import; atomic save/import; demo collections separate.
- D5 retailer-scoped active-run lock; one source per run; explicit run locations; restricted complete-set run creation; row-locked queued extension; attempt fencing; retailer Inngest key.
- D6 DC3.3 permission gate authoritative; DB restricted functions final guard; default deny; public availability never permission; expiry/revocation immediate; no scheduled enforcement dependency.
- D7 saved collections keep household identity and shopping state; retailer-derived data is removed or redacted at its retention deadline or on removal, without deleting unaffected deals or collection identity.
- D8 manual household-initiated retrieval may use an evidence-based terms/assessment basis; it never records written permission unless written permission exists and never permits unattended crawling, bulk collection, access-control bypass, or reuse outside the household.

### 12.2 M1 schema choices that need owner approval

1. Approve this schema contract and generated migration diff, including new tables, columns, composite FKs, checks, indexes, and triggers.
2. Approve `source_authorization_events`, the append-only audit requirement (DC3.3 gap), and the minimal audit-event actions.
3. Approve snapshot and shopping schema additions: `saved_at`, `display_order`, `ranking`/`comparison` JSONB, `shopping_*` household state fields, `retailer_data_state`, `retailer_data_expires_at`, redaction/placeholder behavior, and modified snapshot guards.
4. Approve any removal-profile catalog and detailed behavior contract, including the proposed names (`hide_current`, `hide_redact_snapshots`, `purge_derived`, `full_takedown`) and what each profile removes from snapshots, derived tables, raw storage, and caches. The mandatory OD-02/OD-03 baseline and the requirement for a valid profile are owner-approved; the four proposed names and their extra cleanup levels are not.
5. Approve the deployment prerequisite of separate non-owner runtime, operator, function-owner, protected-history execution, retention/removal, and cleanup-worker roles, including exact role names, grant ownership, private-schema ACLs, and the non-forgeable protected-history context in section 5.13.
6. Decide whether catalog/history persistence moves behind restricted functions in a later milestone to make activity-flag enforcement fully database-enforced, or whether worker gate plus transaction guard is accepted for V1.
7. Approve the verified DB mechanism for authorized FK-driven SET NULL/cascade and controlled retention/removal delete exceptions in section 5.13. It must use the trusted non-login role, private transaction-bound context table, exact target/action checks, and exact column deltas; it must not trust `pg_trigger_depth()` or a GUC alone, and must pass the tests in sections 5.13 and 10.
8. Approve the new schema fields for source-assessment evidence (`authorization_basis`, `derived_retention_days`, max retention checks) and confirm the allowed assessment evidence labels.
9. Confirm the exact nearest suitable Garden Fresh Market and Jewel-Osco locations for the 60089 area and the household location verification process.
10. Approve the durable removal outbox (`source_removal_operations`/`source_removal_steps`) with the lease/fencing/recovery fields, protected-history context table/private schema, and the restricted `operator_deactivate_location` audit/schema additions.

### 12.3 Remaining product/legal/operational decisions (not settled by M1)

- Exact nearest suitable Garden Fresh Market and Jewel-Osco locations and the location verification process; no default location is inferred.
- Source priority policy for the three retailers and conflict precedence when multiple approved sources overlap.
- Stale fallback UX: withhold stale-only branches or show labeled stale data without verified savings.
- Prohibited and age-restricted item policy.
- Exact backup handling, external-cache deletion procedure, cleanup-worker ownership/process design, lease duration, retry/backoff schedule, `max_attempts`, dead-letter handling and operator retry operations, audit retention duration, and unavailable-deal presentation on revocation/narrowing. The retention limits, mandatory removal baseline, and durable async cleanup requirement are settled; operational mechanics remain open.
- Exact TTLs, retry/timeout/budget values, cache policy, approved production AI/OCR model/processor, raw storage provider, and storage configuration within the 7-day/30-day limits.
- Legacy demo saved-collection UX; demo collections remain separate and are not migrated.
- Ranking/comparison final policy confirmation (baseline weights and missing-price behavior) and API operational details (rate limits, CSRF/CORS, idempotency conflict handling, provenance exposure).
- Evidence document storage, approval workflow, separation of duties, and operator audit access.
- Partial-run publication policy and exact retention operation schedule within the 7-day/30-day maximums.
- Whether preference API idempotency needs stored replay responses beyond the atomic replace semantics and state-row lock.
- Whether operator approval needs a second reviewer/two-person rule and how operator access to audit/evidence is logged.
- Exact removal procedure for backups, derived data, and external caches; cleanup-worker retry/failure escalation and dead-letter operations; protected-history private-schema/context SQL, role grants, and executable tests; audit record retention duration; exact presentation of unavailable deals.

External blockers remain separate: no source has an approved evidence assessment yet; no approved data-access/source contract; no approved production model/OCR; and no approved production storage/retention arrangement. No engineering decision here substitutes for those approvals.

---

## 13. Files reviewed and no-implementation confirmation

**Reviewed:** `src/db/schema/*` (`auth.js`, `reference.js`, `users.js`, `catalog.js`, `collections.js`, `generation.js`, `lists.js`, `helpers.js`, `index.js`); `src/db/client.js`, `src/db/seed.js`, `src/db/collection-runs.js`; `drizzle/0000`–`0008` and `drizzle/meta/_journal.json`; `docs/database-foundation.md`; `docs/product-requirements.md`; `docs/architecture/owner-design-decisions.md`; `src/data/productCatalog.js`; DC3.2, DC3.3, DC3.5, DC3.7, DC3.8; current tests that encode schema expectations.

**No implementation or live change:** This document is the only file modified in this final technical correction pass. Earlier documentation passes were committed and pushed as `main` commit `9779105` (owner reconciliation) and `main` commit `0113e8791f76e5a2453461bf960b70d214c7f7dd` (review-finding correction). The baseline for this pass is `0113e8791f76e5a2453461bf960b70d214c7f7dd`. Other working-tree changes already present before this pass were preserved. No application code, schema file, migration, seed, dependency, database content, database role, environment variable, deployment configuration, or live infrastructure was changed. No retailer or provider was contacted. No source was enabled. No migration was generated or applied. This final correction pass is committed and pushed to `main` after verification. This document is a design and schema contract, not executable SQL and not PostgreSQL-verified SQL. It is ready for independent technical re-review, not approved and not implementation-ready; separate technical review, executable PostgreSQL tests, deployment work, and owner approval are still required.
