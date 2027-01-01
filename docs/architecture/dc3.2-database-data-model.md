# DC3.2 — Database and Data Model

**Status:** Design proposal for owner review. No schema file, migration, seed, database, application code, or dependency was changed. No migration was applied.

**Date:** 2027-01-01

**Scope:** Proposed Neon PostgreSQL data model for Grocery Bunny's shared retailer data and user-specific deal collections. It builds on the 21-table database foundation and the DC3.1 data collection architecture.

**Labels:**

- **Existing** — already implemented in `src/db/schema/` and `drizzle/`.
- **Required V1** — proposed table or change needed for the first real collection and generation flow.
- **Optional future** — deliberately deferred; not part of the V1 schema.
- **Provisional** — recommended choice that needs owner approval.
- **Open** — unresolved decision.

This document is not legal advice. No retailer permission is assumed.

---

## 1. Basis and design rules

### 1.1 Inputs reviewed

- `AGENTS.md` — approved stack, data principles, auth ownership rules, and deferred features.
- `docs/architecture/dc3.1-data-collection-architecture.md` — rights-first pipeline, service boundaries, provenance, and adapter model.
- `docs/database-architecture-review.md` and `docs/database-foundation.md` — original schema rationale and implemented deviations.
- Existing Drizzle schema in `src/db/schema/` and migrations `drizzle/0000` through `drizzle/0008`.
- DC1, DC2, DC2.1 retailer and permission findings.

### 1.2 Existing schema to preserve

| Group | Existing tables | DC3.2 treatment |
| --- | --- | --- |
| Better Auth | `user`, `session`, `account`, `verification` | Keep as managed by Better Auth. Do not duplicate. App tables reference `user.id`. |
| Reference and preferences | `retailers`, `categories`, `user_profiles`, `user_selected_retailers`, `user_selected_categories` | Keep. Retailer scope cleanup is a later seed/data task. Final V1 uses server-side preferences and one explicitly selected location per retailer (DC3.8 D2/D4). Add product-interest, selected-location, and preference-state tables in the later schema milestone; browser preferences are legacy input, not authority. |
| Product catalog | `canonical_products`, `retailer_listings`, `product_match_candidates` | Keep. Add location and source-key version to listings. |
| Collection and offers | `catalog_collection_runs`, `price_observations`, `promotions` | Keep. Add source, authorization, location, artifact, extraction, and regular-price provenance. |
| User generation | `deal_generation_requests`, `deal_generation_request_retailers`, `generated_collections`, `generated_collection_items` | Keep. Add explicit location and source provenance to request-retailer rows and saved snapshots. |
| Grocery lists | `grocery_lists`, `grocery_list_items` | Keep unchanged. |

### 1.3 Drizzle and Neon conventions

The proposal follows the conventions already used in the repository:

- **IDs:** `uuid` primary keys with `DEFAULT gen_random_uuid()` via Drizzle `.defaultRandom()`.
- **Time:** `timestamptz` everywhere through the existing `timestampTz()` helper. Store UTC. Use `date` only for true calendar dates without a time.
- **Money:** `numeric(12,2)` for prices and discounts; `numeric(12,4)` only for computed unit prices; `char(3)` uppercase ISO currency, default `USD`. Never use floating point for money.
- **Quantities:** `numeric(10,3)` with a documented unit vocabulary. Keep `size_reliable` separate.
- **Status and type fields:** `text NOT NULL` plus named `CHECK` constraints. Do not add PostgreSQL enums for values that may grow.
- **JSONB:** only for bounded metadata, evidence, validation errors, and preference snapshots. Do not put prices, dates, or permission booleans that need querying or constraints into JSONB.
- **Audit columns:** application tables use `created_at` and `updated_at` from `timestamps()`. `updated_at` is maintained by Drizzle. Better Auth tables keep their own convention.
- **Names:** `snake_case` tables and columns in PostgreSQL; camelCase properties in Drizzle schema files.
- **Partial unique indexes:** use `.where(sql\`...\`)` for active-run and active-authorization rules.
- **Composite foreign keys:** use Drizzle `foreignKey({...})` when two IDs must belong to the same owner or retailer.
- **Constraints:** money, quantity, date order, non-blank names, and status values are database checks. Cross-table rules that a check cannot express use a composite FK or a small database trigger. Application checks remain necessary but are not the only guard.
- **Migrations:** generate with Drizzle Kit, review SQL, test on a local or Neon branch, then migrate through `DATABASE_URL_DIRECT`. Runtime uses the pooled `DATABASE_URL`. No `drizzle-kit push` against shared or production databases.

### 1.4 Scope of V1 additions

V1 adds only what the rights-first pipeline needs:

1. Store/location scope.
2. Multiple sources per retailer.
3. Versioned written-permission records with scoped restrictions.
4. Artifact and page metadata without storing raw payloads in the database.
5. Extraction attempt and candidate records for provenance and validation.
6. Source and provenance links on runs, listings, observations, promotions, and snapshots.
7. A location and permission snapshot on generated collections.

It does not add scheduled jobs, admin roles, sharing, email delivery, alerts, or a review workflow UI.

---

## 2. Table classification

### 2.1 Existing tables kept unchanged

These tables keep their current columns, keys, constraints, and indexes. Their full column lists are in `src/db/schema/` and `docs/database-architecture-review.md`.

| Table | Purpose | PK / main keys | Relationships | Retention and sensitivity |
| --- | --- | --- | --- | --- |
| `user` | Better Auth identity, username, optional placeholder email. | PK `id`; unique email, username. | Parent of sessions, accounts, profiles, user data. | Auth-managed; personal and sensitive. |
| `session` | Better Auth login session. | PK `id`; unique token. | FK `user_id` cascade. | Expire and clean up; token/IP/agent sensitive. |
| `account` | Better Auth credential account. | PK `id`; unique provider/account pair. | FK `user_id` cascade. | Auth-managed; password hash/tokens sensitive. |
| `verification` | Better Auth one-time token records. | PK `id`; indexes identifier, expiry. | Not user-owned. | Expire and clean up; token sensitive. |
| `categories` | Shared category list. | PK `id`; unique slug. | Referenced by products, listings, preferences, lists. | Permanent reference; deactivate only. |
| `user_profiles` | Timezone, currency, unit, display settings, optional contact email. | PK/FK `user_id` cascade. | One per user. | User-owned; contact email private. |
| `user_selected_retailers` | User's selected retailers. | PK `(user_id, retailer_id)`; both cascade. | User and retailer links. | User-owned; cascade on account deletion. |
| `user_selected_categories` | User's selected categories. | PK `(user_id, category_id)`; both cascade. | User and category links. | User-owned; cascade on account deletion. |
| `canonical_products` | Shared normalized product identity. | PK `id`; index category; no unique brand/name/size. | One to many confirmed listings; match candidates. | Permanent catalog; deactivate instead of delete when referenced. |
| `product_match_candidates` | Uncertain listing-to-product matches. | PK `id`; unique `(listing_id, canonical_product_id)`. | Listing and canonical FKs cascade; reviewer user FK set null. | Shared catalog audit; no user deal data. |
| `deal_generation_requests` | User generation request and status. | PK `id`; unique `(user_id, idempotency_key)` where present; unique `(id, user_id)`. | User cascade; request-retailer and collection children. | User-owned; retains until request/account deletion. |
| `generated_collections` | Saved collection header and snapshot metadata. | PK `id`; unique `request_id`; composite owner FK. | User/request cascade; item children. | User-owned private; historical snapshot. |
| `grocery_lists` | User grocery list header. | PK `id`; partial unique default per user. | User cascade; item children. | User-owned private; delete with user/list. |
| `grocery_list_items` | User list line items. | PK `id`; indexes list/checked/category. | List cascade; optional product/retailer/category FKs set null. | User-owned private; no stale estimated price stored. |

No Better Auth table is duplicated. Existing constraints such as optional-email rules, ownership FKs, profile trigger, and Better Auth uniqueness stay in place.

### 2.2 Existing tables changed in V1

`retailers` (seed scope only), `retailer_listings`, `catalog_collection_runs`, `price_observations`, `promotions`, `deal_generation_request_retailers`, `generated_collection_items`.

### 2.3 New Required V1 tables

| Table | Purpose |
| --- | --- |
| `retailer_locations` | Stores/branches covered by prices and offers. |
| `retailer_sources` | One collection source per retailer and method. |
| `source_authorizations` | Versioned written-permission record and scope. |
| `source_authorization_locations` | Which locations a permission covers. |
| `catalog_collection_run_locations` | Which locations one collection run covers. |
| `source_artifacts` | Metadata for one fetched snapshot; optional private storage pointer. |
| `source_pages` | Page/image manifest for a document artifact. |
| `extraction_attempts` | Parser or model metadata, status, cost, and raw-output reference. |
| `extraction_candidates` | Unvalidated or validated deal candidates with evidence and review state. |
| `user_product_interests` | Server-side user product interests; canonical category; owner-scoped. |
| `user_selected_locations` | One explicitly selected active location per user and retailer; composite FK checks the retailer-location pair. |
| `user_preference_state` | Server timestamp/state that distinguishes never-initialized from intentionally empty/reset preferences. |

### 2.4 Optional future extensions

- Review workflow UI and reviewer roles.
- Scheduled refresh runs and prewarming.
- Current-only offer storage for a source whose permission forbids history.
- Additional per-retailer locations beyond one explicitly selected location per retailer (explicit selection is V1; DC3.8 D2).
- Sharing, alerts, email, advanced recommendations, and analytics.
- Media proxy/cache metadata for retailer images.

---

## 3. Entity relationship diagram

```mermaid
erDiagram
  USER ||--o| USER_PROFILES : has
  USER ||--o{ USER_SELECTED_RETAILERS : selects
  USER ||--o{ USER_SELECTED_CATEGORIES : selects
  USER ||--o{ DEAL_GENERATION_REQUESTS : creates
  USER ||--o{ GENERATED_COLLECTIONS : owns
  USER ||--o{ GROCERY_LISTS : owns

  RETAILERS ||--o{ RETAILER_LOCATIONS : has
  RETAILERS ||--o{ RETAILER_SOURCES : has
  RETAILERS ||--o{ RETAILER_LISTINGS : lists
  RETAILERS ||--o{ CATALOG_COLLECTION_RUNS : runs
  RETAILERS ||--o{ DEAL_GENERATION_REQUEST_RETAILERS : requested

  RETAILER_SOURCES ||--o{ SOURCE_AUTHORIZATIONS : has_versions
  RETAILER_SOURCES ||--o{ CATALOG_COLLECTION_RUNS : collects
  SOURCE_AUTHORIZATIONS ||--o{ SOURCE_AUTHORIZATION_LOCATIONS : covers
  RETAILER_LOCATIONS ||--o{ SOURCE_AUTHORIZATION_LOCATIONS : covered_by
  SOURCE_AUTHORIZATIONS ||--o{ CATALOG_COLLECTION_RUNS : authorizes
  SOURCE_AUTHORIZATIONS ||--o{ SOURCE_ARTIFACTS : covers

  RETAILER_LOCATIONS ||--o{ RETAILER_LISTINGS : scopes
  RETAILER_LOCATIONS ||--o{ CATALOG_COLLECTION_RUN_LOCATIONS : included_in
  CATALOG_COLLECTION_RUNS ||--o{ CATALOG_COLLECTION_RUN_LOCATIONS : includes
  CATALOG_COLLECTION_RUNS ||--o{ SOURCE_ARTIFACTS : fetches
  SOURCE_ARTIFACTS ||--o{ SOURCE_PAGES : contains
  SOURCE_ARTIFACTS ||--o{ EXTRACTION_ATTEMPTS : parsed_by
  SOURCE_PAGES ||--o{ EXTRACTION_ATTEMPTS : processed_by
  EXTRACTION_ATTEMPTS ||--o{ EXTRACTION_CANDIDATES : yields

  CANONICAL_PRODUCTS ||--o{ RETAILER_LISTINGS : matched_to
  RETAILER_LISTINGS ||--o{ PRODUCT_MATCH_CANDIDATES : candidates
  CANONICAL_PRODUCTS ||--o{ PRODUCT_MATCH_CANDIDATES : proposed

  RETAILER_LISTINGS ||--o{ PRICE_OBSERVATIONS : observes
  RETAILER_LISTINGS ||--o{ PROMOTIONS : offers
  PRICE_OBSERVATIONS ||--o{ PROMOTIONS : regular_price_for
  CATALOG_COLLECTION_RUNS ||--o{ PRICE_OBSERVATIONS : records
  CATALOG_COLLECTION_RUNS ||--o{ PROMOTIONS : records
  CATALOG_COLLECTION_RUNS ||--o{ EXTRACTION_CANDIDATES : produces
  EXTRACTION_CANDIDATES ||--o{ PROMOTIONS : validates_into
  EXTRACTION_CANDIDATES ||--o| RETAILER_LISTINGS : resolves_to

  DEAL_GENERATION_REQUESTS ||--o{ DEAL_GENERATION_REQUEST_RETAILERS : splits_by_retailer
  DEAL_GENERATION_REQUEST_RETAILERS }o--o| CATALOG_COLLECTION_RUNS : uses
  RETAILER_LOCATIONS ||--o{ DEAL_GENERATION_REQUEST_RETAILERS : scopes
  DEAL_GENERATION_REQUESTS ||--o| GENERATED_COLLECTIONS : saves
  GENERATED_COLLECTIONS ||--o{ GENERATED_COLLECTION_ITEMS : contains
  RETAILER_LISTINGS ||--o{ GENERATED_COLLECTION_ITEMS : trace_to
  PROMOTIONS ||--o{ GENERATED_COLLECTION_ITEMS : snapshot_of
  GROCERY_LISTS ||--o{ GROCERY_LIST_ITEMS : contains
```

**Reading the diagram:** the top-left chain is the rights and collection path. The center is the shared product and offer catalog. The right/bottom is user generation and saved snapshots. Auth tables `SESSION`, `ACCOUNT`, and `VERIFICATION` are omitted from the diagram for clarity and are unchanged.

---

## 4. Existing tables and proposed changes

Existing tables not listed in section 4.2 keep their current columns, constraints, and indexes.

### 4.1 Retailers (seed/data change only)

**Purpose:** retailer reference row.

**Existing:** `id`, `slug`, `name`, `timezone`, `website_url`, `monogram`, `is_active`, `catalog_fresh_for_minutes`, timestamps.

**Proposed V1 change:** no new columns. After owner approval, set Walmart and Target `is_active = false` and stop seeding them. Seed Mariano's, Garden Fresh, and Jewel-Osco as the in-scope set. Do not delete historical rows. Do not create Sam's Club.

**Constraints:** keep `UNIQUE (slug)` and non-blank checks. Freshness TTL remains per retailer; source-specific overrides can use `retailer_sources.freshness_override_minutes`.

**Retention:** permanent reference data.

### 4.2 Retailer listings (modified)

**Purpose:** one retailer-, location-, and product-specific listing. A listing is the anchor for price history, promotions, and matching.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| Existing columns | — | — | Keep all current listing fields: `retailer_id`, `canonical_product_id`, match fields, `source_key`, `external_id`, `gtin`, title, brand, description, category, retailer category, size, image URL, product URL, active state, `first_seen_at`, `last_seen_at`, timestamps. |
| `location_id` | `uuid` | no | **New.** FK → `retailer_locations.id` ON DELETE RESTRICT. |
| `source_key_version` | `integer` | no | **New.** Default `1`; `CHECK > 0`. Records which derivation rule produced `source_key`. |

**PK:** `id uuid`.

**Foreign keys:** `retailer_id` → `retailers`; `location_id` → `retailer_locations`; `canonical_product_id` → `canonical_products` ON DELETE RESTRICT, only when confirmed; `category_id` → `categories`.

**Unique constraints and indexes:**

- Replace `UNIQUE (retailer_id, source_key)` with **`UNIQUE (retailer_id, location_id, source_key)`**.
- Replace partial unique `(retailer_id, external_id)` with **`UNIQUE (retailer_id, location_id, external_id) WHERE external_id IS NOT NULL`**.
- Add unique index **`(id, retailer_id, location_id)`** as the target for composite provenance FKs from observations and promotions.
- Keep indexes on `(retailer_id, canonical_product_id)`, `(canonical_product_id)`, `(retailer_id, is_active, category_id)`, and `(category_id)`.
- Add index `(location_id, is_active)`.

**Integrity:** keep `match_status` and canonical-product consistency checks. Keep GTIN digits check and non-blank title/source key checks. Add a composite FK `(retailer_id, location_id)` → `retailer_locations(retailer_id, id)` so a listing cannot point at another retailer's store.

**Relationships:** one listing has many `price_observations`, `promotions`, and `product_match_candidates`. A listing may be referenced by many `extraction_candidates` and `generated_collection_items`.

**Duplicate detection:** use the same location plus external ID first; otherwise use the versioned deterministic source key. Do not merge listings across locations. Do not merge different variants by title alone.

**Retention:** retain and deactivate (`is_active = false`) rather than delete. Deletion is restricted when confirmed canonical links exist. Historical observations and promotions depend on the listing.

### 4.3 Catalog collection runs (modified)

**Purpose:** shared collection attempt for one retailer source. It owns execution status, leases, counts, and provenance for one fetched snapshot.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| Existing columns | — | — | Keep `retailer_id`, `trigger`, `requested_by_user_id`, status, idempotency key, lease/heartbeat fields, attempt count, counts, error summary/details, timestamps. |
| `source_id` | `uuid` | no | **New.** FK → `retailer_sources.id` ON DELETE RESTRICT. |
| `authorization_id` | `uuid` | no | **New.** FK → `source_authorizations.id` ON DELETE RESTRICT. The permission version that allowed this run. |
| `source_type_snapshot` | `text` | no | **New.** Snapshot of `retailer_sources.source_type` at run time, for audit. |
| `error_code` | `text` | yes | **New.** Stable machine code such as `permission_blocked`, `access_control`, `rate_limited`, `invalid_source`, or `extraction_error`. |
| `next_attempt_at` | `timestamptz` | yes | **New.** Optional scheduling hint for retry visibility. Inngest still owns retry timing. |

**PK:** `id uuid`.

**Foreign keys:** `retailer_id` → `retailers`; `source_id` → `retailer_sources`; `authorization_id` → `source_authorizations`; `requested_by_user_id` → `user` ON DELETE SET NULL. Add composite FK `(source_id, retailer_id)` → `retailer_sources(id, retailer_id)` so the source belongs to the same retailer.

**Unique constraints and indexes:**

- **Keep the existing partial unique `(retailer_id) WHERE status IN ('queued','running')`** as the V1 coordination lock (DC3.8 D5). Do not use source-scoped active uniqueness in V1. One run selects one source; multiple sources or locations for one retailer are serialized and cannot run concurrently.
- Keep unique `idempotency_key` where not null.
- Keep indexes on `(retailer_id, finished_at)`, `(status, lease_expires_at)`, and `(requested_by_user_id)`.
- Add indexes on `(source_id, finished_at DESC)` and `(authorization_id)`.
- Add index `(source_id, status, finished_at DESC)` for freshness and last-success queries.

**Permission invariant (required):** a run cannot be created unless `source_id` is enabled, `authorization_id` is the current approved authorization for that source, the authorization covers the source type, the authorization is effective, not expired, and review is not overdue, at least one run location is supplied, and every run location is covered by `source_authorization_locations`. Enforce this in the application gate and with a restricted `SECURITY DEFINER` database function (fixed `search_path`) that inserts the run and all `catalog_collection_run_locations` rows together and validates the complete set before commit. Do not use a `BEFORE INSERT` trigger on the run table: child location rows do not exist yet at that point. Revoke direct `INSERT`/`UPDATE`/`DELETE` on both tables from the runtime role and grant only `EXECUTE` on restricted functions. A separate restricted function adds locations to a `queued` run under a row lock after checking status and authorization coverage. The functions raise an error for unauthorized or uncovered inserts. Do not create a run just to record a blocked attempt; record the reason on the request-retailer row instead.

**Status and timestamps:** keep existing `trigger IN ('on_demand')`, status set, terminal timestamp rule, and lease checks. Keep `attempt_count` and heartbeat behavior. Keep the retailer-scoped helpers in `src/db/collection-runs.js`. Update them later to accept `runId`/expected `attempt_count` fencing, check source/authorization/location scope, add a catalog write fence and finish helper, and enforce the retailer active-run lock (DC3.6 section 5; DC3.8 D5). Do not claim by `source_id`.

**Retention:** keep runs for diagnostics and provenance. Suggested initial range: 180 days for successful/partial runs; failed or blocked diagnostics may be kept longer if needed. Do not delete runs that observations or promotions reference. Use `ON DELETE RESTRICT` from those tables.

### 4.4 Price observations (modified)

**Purpose:** append-only regular-price observation for a listing at a location. A row exists only when the source gives a usable regular price. Missing regular price means no row.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| Existing columns | — | — | Keep `listing_id`, `collection_run_id`, `observed_at`, `regular_price`, `currency`, `created_at`. |
| `retailer_id` | `uuid` | no | **New.** Must match the listing and run retailer. |
| `location_id` | `uuid` | no | **New.** Must match the listing and run location. |
| `source_id` | `uuid` | no | **New.** FK → `retailer_sources`. |
| `artifact_id` | `uuid` | no | **New.** FK → `source_artifacts`. |
| `page_id` | `uuid` | yes | **New.** FK → `source_pages`; null for structured API/feed data with no page. |
| `extraction_attempt_id` | `uuid` | yes | **New.** FK → `extraction_attempts`. Nullable only for legacy/backfill rows. |
| `extraction_candidate_id` | `uuid` | yes | **New.** FK → `extraction_candidates` ON DELETE SET NULL. |
| `regular_price_reliable` | `boolean` | no | **New.** Default `false`. True only when the source supplies a comparable regular price for the same item and unit. MSRP, median price, or an unclear "was" value is not reliable. |

**PK:** `id uuid`.

**Foreign keys:** replace the single `listing_id` FK with composite **`(listing_id, retailer_id, location_id)` → `retailer_listings(id, retailer_id, location_id)` ON DELETE CASCADE**. Also FK `retailer_id` → `retailers`, `location_id` → `retailer_locations`, `collection_run_id` → `catalog_collection_runs` ON DELETE RESTRICT, and the new provenance FKs. Add `(collection_run_id, retailer_id, location_id)` consistency through the listing FK and run-location checks.

**Unique constraints and indexes:**

- Keep **`UNIQUE (collection_run_id, listing_id)`** for retry idempotency.
- Keep `(listing_id, observed_at DESC)` and `(collection_run_id)`.
- Add index `(listing_id, observed_at DESC) WHERE regular_price_reliable = true` for verified savings lookups.
- Add indexes on `(source_id)`, `(artifact_id)`, `(page_id)`, and `(extraction_candidate_id)`.

**Integrity:** `regular_price >= 0`; currency format check; observed timestamp not in the future (application check; optional check against `now()`). History guard trigger from migration `0007` stays: reject direct UPDATE and DELETE. Add a check or trigger that `observed_at` belongs to the run window and provenance IDs belong to the same run/artifact/page. Prefer a small trigger or shared insertion function over many redundant checks.

**Retention:** append-only while permission allows price history. A source without `price_history_allowed` must not be enabled on this table. Old rows are archived or retained per the authorization and owner policy. Do not delete rows referenced by saved collection snapshots; snapshots copy values, so catalog retention can be independent after snapshot creation.

### 4.5 Promotions (modified)

**Purpose:** append-only observed promotional offer and its terms. Sale price and conditions live here. Regular price stays in the linked price observation.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| Existing columns | — | — | Keep `listing_id`, `collection_run_id`, `promotion_type`, `promo_price`, discount fields, buy/get/min quantities, `min_subtotal`, `membership_required`, `coupon_code`, `conditions_text`, `valid_from`, `valid_until`, `validity_text`, `status`, `source_promotion_key`, `fingerprint`, `observed_at`, `last_seen_at`, `superseded_at`, `source_url`, timestamps. |
| `retailer_id` | `uuid` | no | **New.** Must match listing and run. |
| `location_id` | `uuid` | no | **New.** Must match listing and run. |
| `source_id` | `uuid` | no | **New.** FK → `retailer_sources`. |
| `artifact_id` | `uuid` | no | **New.** FK → `source_artifacts`. |
| `page_id` | `uuid` | yes | **New.** FK → `source_pages`. |
| `extraction_attempt_id` | `uuid` | yes | **New.** FK → `extraction_attempts`. |
| `extraction_candidate_id` | `uuid` | yes | **New.** FK → `extraction_candidates` ON DELETE SET NULL. |
| `regular_price_observation_id` | `uuid` | yes | **New.** FK → `price_observations` ON DELETE SET NULL. Set only when a reliable regular price was observed for the same listing/run. |
| `regular_price_reliable` | `boolean` | no | **New.** Default `false`. Copied from the linked observation; if no reliable link, savings must not be shown. |
| `confidence` | `numeric(4,3)` | yes | **New.** `CHECK 0..1`. Null for deterministic high-certainty values or when not meaningful. Store candidate confidence for extraction-based offers. |
| `uncertainty_notes` | `text` | yes | **New.** Short user-safe or operator note; not a raw model dump. |

**PK:** `id uuid`.

**Foreign keys:** composite **`(listing_id, retailer_id, location_id)` → `retailer_listings(id, retailer_id, location_id)` ON DELETE CASCADE**; `collection_run_id` → runs ON DELETE RESTRICT; `regular_price_observation_id` → `price_observations` ON DELETE SET NULL; provenance FKs as above. Add a composite check or trigger that a linked regular price observation has the same `listing_id`, `collection_run_id`, and location.

**Unique constraints and indexes:**

- Keep **`UNIQUE (collection_run_id, listing_id, fingerprint)`**.
- Keep indexes on `(listing_id, valid_until, status)`, `(listing_id, observed_at DESC)`, `(status, valid_until)`, and `(collection_run_id)`.
- Add indexes on `(source_id)`, `(artifact_id)`, `(page_id)`, `(extraction_candidate_id)`, `(regular_price_observation_id)`, and `(retailer_id, location_id, status, valid_until)`.
- Add index `(valid_until) WHERE status = 'active'` for expiry scans.

**Integrity:** keep all current money, quantity, date order, type, status, and fingerprint checks. Add a check that `regular_price_observation_id IS NULL OR regular_price_reliable = true`. Keep the history guard: reject direct DELETE and changes to price/terms fields; allow lifecycle updates to `status`, `last_seen_at`, `superseded_at`, and `updated_at`. `promo_price` may be null for non-price promotions such as BOGO or coupon-only offers.

**Retention:** append-only history where authorized. Keep old promotions for price history unless retention rules require removal. Use `superseded_at` for replacement, not deletion. A saved snapshot keeps its own copy.

### 4.6 Deal generation request retailers (modified)

**Purpose:** per-user, per-retailer outcome and link to a shared collection run.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| Existing columns | — | — | Keep request, retailer, run link, status, error summary, `data_as_of`, completed time, timestamps. |
| `location_id` | `uuid` | no | **New.** The resolved store/location for this retailer branch. Use the user's explicitly selected active location; no default fallback (DC3.8 D2). |
| `source_id` | `uuid` | yes | **New.** FK → `retailer_sources` ON DELETE SET NULL; the source actually used, if any. |
| `authorization_id` | `uuid` | yes | **New.** FK → `source_authorizations` ON DELETE SET NULL; permission version used for display. |
| `unavailable_reason` | `text` | yes | **New.** Stable code such as `permission_required`, `stale_data`, `collection_failed`, or `no_matching_deals`. |

**PK:** keep `(request_id, retailer_id)`. If one user may pick two locations for one retailer in a future version, this key must become `(request_id, retailer_id, location_id)`; V1 uses one explicitly selected location per retailer branch (DC3.8 D2).

**Indexes:** keep `(catalog_collection_run_id)`, `(retailer_id)`. Add `(location_id)`, `(source_id)`, and `(authorization_id)`.

**Retention:** user-owned; cascade with the generation request and account deletion. Keep request history until the user or account deletes it.

### 4.7 Generated collection items (modified)

**Purpose:** immutable display snapshot of one deal in a saved collection. Catalog changes must not change it.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| Existing columns | — | — | Keep all displayed product, retailer, price, unit, promotion, image, URL, observation, and data-as-of fields. |
| `location_id` | `uuid` | yes | **New.** FK → `retailer_locations` ON DELETE SET NULL; copied location scope. Nullable for old snapshots, required for new production rows. |
| `location_name` | `text` | yes | **New.** Snapshot label such as store name. |
| `source_id` | `uuid` | yes | **New.** FK → `retailer_sources` ON DELETE SET NULL. |
| `source_name` | `text` | yes | **New.** Snapshot source label. |
| `authorization_id` | `uuid` | yes | **New.** FK → `source_authorizations` ON DELETE SET NULL. |
| `authorization_version` | `integer` | yes | **New.** Snapshot version used at generation time. |
| `source_artifact_id` | `uuid` | yes | **New.** FK → `source_artifacts` ON DELETE SET NULL. |
| `source_page_id` | `uuid` | yes | **New.** FK → `source_pages` ON DELETE SET NULL. |
| `source_page_number` | `integer` | yes | **New.** Copied flyer page number when applicable. |
| `extraction_attempt_id` | `uuid` | yes | **New.** FK → `extraction_attempts` ON DELETE SET NULL. |
| `extraction_candidate_id` | `uuid` | yes | **New.** FK → `extraction_candidates` ON DELETE SET NULL. |
| `regular_price_reliable` | `boolean` | no | **New.** Default `false`; copied reliability state. |
| `validity_text` | `text` | yes | **New.** Copied printed date wording. |
| `attribution_text` | `text` | yes | **New.** Attribution required by permission at generation time. |
| `disclaimer_text` | `text` | yes | **New.** Disclaimer shown with the deal. |
| `source_retrieved_at` | `timestamptz` | yes | **New.** When the source artifact was fetched. |

**PK:** `id uuid`. **FK ownership:** existing cascade to `generated_collections`. Keep nullable traceability FKs with `ON DELETE SET NULL`.

**Constraints:** keep non-blank names, non-negative prices, valid currency, size/unit reliability check, unit-price reliability check, and validity order. Add `regular_price_reliable = false` when `regular_price IS NULL`; a reliable regular price cannot be null. Add `source_page_number IS NULL OR source_page_number > 0`.

**Indexes:** keep collection, canonical, listing, promotion, retailer, and category indexes. Add indexes on `(source_id)`, `(authorization_id)`, and `(location_id)` for revocation and cleanup queries.

**Retention:** user-owned; retained until the collection or account is deleted. If a permission requires removal, redact or delete affected snapshot rows under the approved takedown process. Snapshot values are immutable by application convention and by a trigger that rejects changes to display fields after insert; only cascade deletion and FK `SET NULL` are allowed. This adds a stronger guard than the current convention.

### 4.8 Generated collections and requests (minor notes)

`generated_collections` and `deal_generation_requests` keep their existing columns. The saved collection still has one row per request (`UNIQUE (request_id)`) and copies preferences, warnings, and `data_as_of`. Ownership stays enforced by the composite FK and backend session checks. No new table is needed for saving.

---

## 5. New Required V1 tables

### 5.1 `retailer_locations`

**Purpose:** store or branch scope for prices, offers, runs, and saved snapshots. It prevents a price from existing without a known location.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK, default `gen_random_uuid()`. |
| `retailer_id` | `uuid` | no | FK → `retailers.id` ON DELETE RESTRICT. |
| `slug` | `text` | no | Stable store key inside the retailer, such as `buffalo-grove`; non-blank. |
| `external_location_id` | `text` | yes | Store ID used by a source or partner API. Digits or text; source-specific. |
| `name` | `text` | no | Display name, non-blank. |
| `address_line_1`, `address_line_2` | `text` | yes | Street address; line 2 nullable. |
| `city`, `region`, `postal_code` | `text` | yes | City, state/region, ZIP. |
| `timezone` | `text` | no | IANA timezone, default `America/Chicago`. |
| `is_default` | `boolean` | no | Default `false`. At most one default per retailer for V1. |
| `is_active` | `boolean` | no | Default `true`. False hides the store from new requests. |
| `created_at`, `updated_at` | `timestamptz` | no | Standard audit columns. |

**PK:** `id uuid`.

**Unique constraints and indexes:**

- `UNIQUE (retailer_id, slug)`.
- Partial `UNIQUE (retailer_id, external_location_id) WHERE external_location_id IS NOT NULL`.
- Optional reference hint only: if `is_default` is kept, partial `UNIQUE (retailer_id) WHERE is_default = true`. It must not resolve a user's missing selection; V1 requires an explicit selected location (DC3.8 D2).
- Unique index `(id, retailer_id)` for composite FKs from listings and runs.
- Index `(retailer_id, is_active)`.

**Relationships:** one location has many `retailer_listings`, `source_authorization_locations`, `catalog_collection_run_locations`, and `deal_generation_request_retailers`. A location is referenced by `generated_collection_items` as a traceability FK and by copied snapshot text.

**Retention:** permanent reference data. Deactivate stores; do not delete locations referenced by catalog history or snapshots.

### 5.2 `retailer_sources`

**Purpose:** one allowed collection source and method for a retailer. A retailer may have several sources over time.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `retailer_id` | `uuid` | no | FK → `retailers.id` ON DELETE RESTRICT. |
| `slug` | `text` | no | Stable source key, such as `garden-fresh-weekly-pdf`; non-blank. |
| `name` | `text` | no | Operator-facing label. |
| `source_type` | `text` | no | `CHECK IN ('official_api','partner_feed','permitted_pdf','permitted_webpage','permitted_image')`. These values refine DC3.1's `permitted_web_image` by separating a permitted webpage from a permitted image source. |
| `adapter_key` | `text` | no | Stable adapter identifier selected by code. Non-blank. |
| `priority` | `integer` | no | Default `100`; `CHECK > 0`. Lower value is preferred when several sources are approved. |
| `is_enabled` | `boolean` | no | Default `false`. Must be true **and** have an active authorization. |
| `status` | `text` | no | `CHECK IN ('pending','active','suspended','blocked','retired')`; default `pending`. |
| `config` | `jsonb` | no | Default `'{}'`. Non-secret settings only: endpoint path, public URL, adapter options. Never credentials. Check `jsonb_typeof(config) = 'object'`. |
| `credential_ref` | `text` | yes | Name or key of a server-side secret in the deployment environment. Never the secret value. |
| `freshness_override_minutes` | `integer` | yes | Optional override; `CHECK > 0`. Null uses `retailers.catalog_fresh_for_minutes`. |
| `rate_limit_per_hour` | `integer` | yes | Optional source budget; `CHECK > 0`. |
| `last_attempt_at` | `timestamptz` | yes | Last run start or attempt, maintained at run creation. |
| `last_success_at` | `timestamptz` | yes | Last succeeded or partial run finish. |
| `cooldown_until` | `timestamptz` | yes | Circuit-breaker hint after repeated failures. Does not grant permission. |
| `created_at`, `updated_at` | `timestamptz` | no | Standard audit columns. |

**PK:** `id uuid`.

**Unique constraints and indexes:**

- `UNIQUE (retailer_id, slug)`.
- Unique index `(id, retailer_id)` for composite FKs from runs.
- Index `(retailer_id, is_enabled, priority)` for adapter selection.
- Index `(status)` and `(retailer_id, last_success_at DESC)` for freshness and operations.

**Relationships:** one source has many `source_authorizations`, `catalog_collection_runs`, `source_artifacts`, `price_observations`, and `promotions`.

**Integrity:** `status = 'active'` should be set only by the activation process after a valid authorization exists. The restricted run-creation function is the final guard. Do not store secrets in `config`; runtime role access to `config` and `credential_ref` is operator-only.

**Retention:** permanent registry history. Retire or disable sources; do not delete rows referenced by runs or catalog history. Sensitive/restricted: endpoint configuration and credential reference names are internal only.

### 5.3 `source_authorizations`

**Purpose:** versioned written permission record and scope. This is the authoritative record for the rights-first gate.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `source_id` | `uuid` | no | FK → `retailer_sources.id` ON DELETE RESTRICT. |
| `version` | `integer` | no | `CHECK > 0`; increments per source. |
| `status` | `text` | no | `CHECK IN ('pending','approved','suspended','expired','revoked','excluded')`; default `pending`. |
| `supersedes_authorization_id` | `uuid` | yes | Self-FK → `source_authorizations.id` ON DELETE SET NULL. |
| `effective_at` | `timestamptz` | no | When this permission starts. |
| `expires_at` | `timestamptz` | yes | End date if the agreement has one. `CHECK (expires_at IS NULL OR expires_at > effective_at)`. |
| `review_due_at` | `timestamptz` | yes | Date by which the owner must review or renew. Gate blocks when this is in the past. |
| `approved_by` | `text` | yes | Owner or legal approver name. Required when `status = 'approved'`. |
| `evidence_type` | `text` | yes | `CHECK IN ('written_agreement','partner_contract','written_consent','other')`. |
| `evidence_reference` | `text` | yes | Contract number, email reference, or document title. Required when approved. Do not store the full legal document in the database. |
| `evidence_sha256` | `char(64)` | yes | Optional hash of the stored agreement file. Check lowercase hex when present. |
| `evidence_notes` | `text` | yes | Short scope notes. Internal only. |
| `retrieval_allowed` | `boolean` | no | Default `false`. General permission to retrieve. |
| `on_demand_allowed` | `boolean` | no | Default `false`. Permission for user-triggered on-demand runs. |
| `automated_retrieval_allowed` | `boolean` | no | Default `false`. Permission for automated retrieval under this agreement. |
| `temporary_storage_allowed` | `boolean` | no | Default `false`. Permission to hold fetched content during processing. |
| `rendering_allowed` | `boolean` | no | Default `false`. PDF/page rendering. |
| `text_extraction_allowed` | `boolean` | no | Default `false`. Text-layer extraction. |
| `ocr_allowed` | `boolean` | no | Default `false`. OCR processing. |
| `ai_processing_allowed` | `boolean` | no | Default `false`. Permission to send content to an external model. |
| `allowed_ai_processors` | `text[]` | no | Default `'{}'`. Named providers/processors allowed. Empty means no AI processor. |
| `raw_storage_allowed` | `boolean` | no | Default `false`. Permission to keep raw bytes beyond the run. |
| `raw_retention_hours` | `integer` | yes | Required and `> 0` when `raw_storage_allowed = true`. |
| `page_image_retention_hours` | `integer` | yes | Required and `> 0` when page images may be retained; otherwise null. |
| `derived_storage_allowed` | `boolean` | no | Default `false`. Permission to store extracted offers in the shared catalog. |
| `price_history_allowed` | `boolean` | no | Default `false`. Permission to keep append-only observations and promotions. |
| `price_history_retention_days` | `integer` | yes | Optional fixed retention period; `CHECK > 0`. Null means no fixed period in the agreement. |
| `saved_snapshot_allowed` | `boolean` | no | Default `false`. Permission to copy offers into saved collections. |
| `export_allowed` | `boolean` | no | Default `false`. Permission to include offers in PDF/PNG exports. |
| `commercial_display_allowed` | `boolean` | no | Default `false`. Commercial use in Grocery Bunny. |
| `public_display_allowed` | `boolean` | no | Default `false`. Display to signed-out visitors. |
| `cross_retailer_comparison_allowed` | `boolean` | no | Default `false`. Use in comparison views. |
| `image_display_allowed` | `boolean` | no | Default `false`. Show product/flyer images. |
| `image_hotlink_allowed` | `boolean` | no | Default `false`. Hotlink original image URLs. |
| `image_cache_allowed` | `boolean` | no | Default `false`. Cache or resize images. |
| `conditions_text_allowed` | `boolean` | no | Default `false`. Reproduce conditions and disclaimers. |
| `attribution_text` | `text` | yes | Required attribution shown to users. |
| `disclaimer_text` | `text` | yes | Required disclaimer shown to users. |
| `removal_instructions` | `text` | yes | What to do on expiry or revocation. |
| `restrictions_notes` | `text` | yes | Other written limits. Internal only. |
| `superseded_at` | `timestamptz` | yes | Set when a newer version replaces this row. |
| `created_at`, `updated_at` | `timestamptz` | no | Standard audit columns. |

**PK:** `id uuid`.

**Unique constraints and indexes:**

- `UNIQUE (source_id, version)`.
- Partial `UNIQUE (source_id) WHERE status = 'approved' AND superseded_at IS NULL` — one current approved version per source.
- Index `(source_id, status, effective_at DESC)`.
- Index `(expires_at)` and `(review_due_at)` for review and expiry checks.
- Index `(supersedes_authorization_id)`.

**Checks:**

- Approved rows require non-blank `approved_by` and `evidence_reference`, and `evidence_type IS NOT NULL`.
- `ai_processing_allowed = true` requires `allowed_ai_processors` to have at least one value; the gate also checks that the chosen provider is listed.
- `raw_storage_allowed = true` requires `raw_retention_hours > 0`.
- `price_history_allowed = true` requires `derived_storage_allowed = true`.
- `saved_snapshot_allowed = true` requires `derived_storage_allowed = true`.
- `expires_at` and `review_due_at` must be after `effective_at` when present.
- `evidence_sha256` must be 64 lowercase hex characters when present.

**Permission gate view (proposed):** create a read view `eligible_sources` that selects enabled sources joined to an approved, current authorization where `effective_at <= now()`, `expires_at IS NULL OR expires_at > now()`, `review_due_at IS NULL OR review_due_at > now()`, and `superseded_at IS NULL`. The worker and the restricted run-creation function use the same rule. A view is not a security boundary by itself; the restricted function, revoked direct table privileges, and restricted runtime role enforce it.

**Retention:** keep permission history and evidence references permanently for audit, even after revocation. These rows are **sensitive and restricted**: only the owner/operator and backend permission gate should read `evidence_notes`, `restrictions_notes`, `removal_instructions`, and scope details. Never expose them through user APIs.

### 5.4 `source_authorization_locations`

**Purpose:** explicit store scope for one authorization version.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `authorization_id` | `uuid` | no | FK → `source_authorizations.id` ON DELETE CASCADE. |
| `location_id` | `uuid` | no | FK → `retailer_locations.id` ON DELETE RESTRICT. |
| `created_at` | `timestamptz` | no | Default `now()`. |

**PK:** `(authorization_id, location_id)`.

**Indexes:** `(location_id)`.

**Integrity:** every run location must appear here for the run's authorization. If an authorization covers no locations, it cannot authorize a run. A future all-locations flag is not needed for V1; insert one row per covered store.

**Retention:** kept with the authorization history. Do not delete while runs reference the authorization.

### 5.5 `catalog_collection_run_locations`

**Purpose:** which store locations one collection run covers. One flyer or feed can cover several stores.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `run_id` | `uuid` | no | FK → `catalog_collection_runs.id` ON DELETE CASCADE. |
| `location_id` | `uuid` | no | FK → `retailer_locations.id` ON DELETE RESTRICT. |
| `created_at` | `timestamptz` | no | Default `now()`. |

**PK:** `(run_id, location_id)`.

**Indexes:** `(location_id)` and `(run_id)` (PK covers the second).

**Integrity:** insert only locations covered by the run's authorization. The restricted run-creation function inserts the run and this location set together and validates the complete set before commit; a run must have at least one location. Direct inserts by the runtime role are denied. A queued run may gain another covered location only through the restricted add-location function, which locks the parent run row `FOR UPDATE`, requires `status = 'queued'`, and rechecks authorization coverage. The claim helper takes the same row lock before changing `queued` to `running`, so claim and location extension cannot interleave.

**Retention:** kept with the run. Cascade deletion is allowed only when the run itself is archived under retention policy.

### 5.6 `source_artifacts`

**Purpose:** metadata for one fetched snapshot. Raw bytes are not stored here. A private storage pointer is kept only when permission allows raw retention.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `collection_run_id` | `uuid` | no | FK → `catalog_collection_runs.id` ON DELETE RESTRICT. |
| `source_id` | `uuid` | no | FK → `retailer_sources.id` ON DELETE RESTRICT. |
| `authorization_id` | `uuid` | no | FK → `source_authorizations.id` ON DELETE RESTRICT. |
| `url` | `text` | no | Requested URL or feed endpoint. |
| `resolved_url` | `text` | yes | Final URL after allowed redirects. |
| `retrieved_at` | `timestamptz` | no | Fetch time. |
| `http_status` | `integer` | yes | `CHECK (http_status BETWEEN 100 AND 599)` when present. |
| `content_type` | `text` | no | MIME type, normalized lowercase. |
| `byte_size` | `bigint` | no | `CHECK >= 0`. |
| `sha256` | `char(64)` | no | Lowercase hex content hash. |
| `raw_storage_mode` | `text` | no | `CHECK IN ('ephemeral','object_storage','not_retained')`. Default `ephemeral`. |
| `raw_storage_key` | `text` | yes | Private object key. Required only for `object_storage`. |
| `raw_retention_expires_at` | `timestamptz` | yes | Required for `object_storage`; `CHECK > retrieved_at`. |
| `page_count` | `integer` | yes | `CHECK >= 0`; null for a structured payload with no page model. |
| `document_valid_from`, `document_valid_until` | `timestamptz` | yes | Flyer/publication validity window when printed. Check end after start. |
| `validity_text` | `text` | yes | Printed validity wording, if any. |
| `metadata` | `jsonb` | no | Default `'{}'`. Bounded non-sensitive metadata: ETag, content language, parser hints. Never raw body, credentials, or cookies. |
| `created_at` | `timestamptz` | no | Default `now()`. |

**PK:** `id uuid`.

**Unique constraints and indexes:**

- `UNIQUE (collection_run_id, sha256)` prevents duplicate artifact rows for the same fetched content in one run.
- Index `(collection_run_id)`, `(source_id)`, `(authorization_id)`, and `(raw_retention_expires_at) WHERE raw_retention_expires_at IS NOT NULL`.
- Index `(source_id, retrieved_at DESC)` for recent snapshots.

**Checks:** `sha256` matches `^[0-9a-f]{64}$`; `raw_storage_mode = 'object_storage'` requires `raw_storage_key` and `raw_retention_expires_at`; other modes require both to be null. `metadata` must be a JSON object. The artifact's source, run, and authorization must match.

**Retention:** metadata follows the run/catalog retention. Raw bytes: `ephemeral` means delete after the run finishes; `object_storage` means delete at `raw_retention_expires_at` and at authorization end, whichever is sooner; `not_retained` means no raw bytes were kept. This table is **permission-restricted** because URLs and storage keys can expose internal operations.

### 5.7 `source_pages`

**Purpose:** page/image manifest for one artifact. It gives provenance for flyer pages without storing raw text or image bytes in PostgreSQL.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `artifact_id` | `uuid` | no | FK → `source_artifacts.id` ON DELETE CASCADE. |
| `page_number` | `integer` | no | `CHECK > 0`. For structured feeds use `1` or a record page. |
| `page_kind` | `text` | no | `CHECK IN ('structured','pdf_text','pdf_page_image','web_image')`. |
| `width_px`, `height_px` | `integer` | yes | Positive when known. |
| `page_sha256` | `char(64)` | yes | Optional hash of rendered page or page image. |
| `has_text_layer` | `boolean` | no | Default `false`. |
| `image_storage_mode` | `text` | no | `CHECK IN ('not_retained','ephemeral','object_storage')`; default `not_retained`. |
| `image_storage_key` | `text` | yes | Private object key only for `object_storage`. |
| `image_retention_expires_at` | `timestamptz` | yes | Required for `object_storage`. |
| `metadata` | `jsonb` | no | Default `'{}'`. Bounded non-sensitive hints. |
| `created_at` | `timestamptz` | no | Default `now()`. |

**PK:** `id uuid`.

**Unique constraints and indexes:** `UNIQUE (artifact_id, page_number)`; index `(artifact_id)`; index `(image_retention_expires_at) WHERE image_retention_expires_at IS NOT NULL`.

**Checks:** positive dimensions; lowercase hex hash when present; `object_storage` requires key and retention date; other modes require both null.

**Retention:** page metadata follows the artifact/run. Page image bytes follow the authorization's page-image retention and must be deleted on schedule or on revocation. Page metadata is **internal/permission-restricted**. Do not store OCR text or raw HTML here.

### 5.8 `extraction_attempts`

**Purpose:** immutable record of one parser or model attempt. It records method, model metadata, cost, status, and optional raw-output storage pointer.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `collection_run_id` | `uuid` | no | FK → `catalog_collection_runs.id` ON DELETE RESTRICT. |
| `artifact_id` | `uuid` | no | FK → `source_artifacts.id` ON DELETE RESTRICT. |
| `page_id` | `uuid` | yes | FK → `source_pages.id` ON DELETE SET NULL; null for whole-artifact structured extraction. |
| `extraction_key` | `text` | no | Deterministic key for retry idempotency, such as `p1-structured-v1` or `p2-vision-attempt2`. Non-blank. |
| `method` | `text` | no | `CHECK IN ('structured_adapter','pdf_text_parser','vision_model','manual_review')`. |
| `attempt_number` | `integer` | no | Default `1`; `CHECK > 0`. |
| `status` | `text` | no | `CHECK IN ('succeeded','failed','rejected')`. |
| `parser_version` | `text` | yes | Adapter/parser version. |
| `provider` | `text` | yes | Model gateway or processor name, such as `openrouter`. |
| `model_id` | `text` | yes | Exact model ID used, for example `particle-ai/particle-1:free`. |
| `prompt_version` | `text` | yes | Version of extraction instructions. |
| `schema_version` | `text` | yes | Version of extraction JSON schema. |
| `started_at` | `timestamptz` | no | Attempt start. |
| `finished_at` | `timestamptz` | yes | Required for terminal status. |
| `latency_ms` | `integer` | yes | `CHECK >= 0`. |
| `input_tokens`, `output_tokens` | `integer` | yes | `CHECK >= 0`. |
| `reported_cost_usd` | `numeric(12,6)` | yes | `CHECK >= 0`. Null when not reported. |
| `cost_verified` | `boolean` | no | Default `false`. True only after required verification. |
| `raw_output_storage_mode` | `text` | no | `CHECK IN ('not_retained','ephemeral','object_storage')`; default `not_retained`. |
| `raw_output_storage_key` | `text` | yes | Private pointer only for `object_storage`. |
| `raw_output_sha256` | `char(64)` | yes | Optional hash. |
| `raw_output_retention_expires_at` | `timestamptz` | yes | Required for `object_storage`. |
| `error_code` | `text` | yes | Stable code such as `rate_limited`, `model_unavailable`, or `invalid_json`. |
| `error_summary` | `text` | yes | Short non-sensitive diagnostic; no prompt or secret. |
| `metadata` | `jsonb` | no | Default `'{}'`. Bounded metadata such as route, generation ID, verification result. No raw output. |
| `created_at` | `timestamptz` | no | Default `now()`. |

**PK:** `id uuid`.

**Unique constraints and indexes:** `UNIQUE (collection_run_id, extraction_key)`; indexes on `(artifact_id)`, `(page_id)`, `(collection_run_id, status)`, `(model_id)`, and `(raw_output_retention_expires_at) WHERE raw_output_retention_expires_at IS NOT NULL`.

**Checks:** terminal status requires `finished_at` and `finished_at >= started_at`; `vision_model` requires `provider`, `model_id`, `prompt_version`, and `schema_version`; `raw_output_storage_mode = 'object_storage'` requires key and retention; other modes require null key/retention; hashes are lowercase hex.

**Retention:** metadata retained with the run/catalog for provenance. Raw model output is **permission-restricted** and retained only when the authorization allows third-party processing output storage and for its retention window. Delete raw output at expiry or revocation. Never put raw output, prompts, or model text in `metadata` or `error_summary`.

### 5.9 `extraction_candidates`

**Purpose:** staging record for one extracted item before and after deterministic validation. It keeps evidence, validation state, confidence, and review notes. Only accepted candidates become catalog offers.

| Column | Type | Null | Constraint / note |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `collection_run_id` | `uuid` | no | FK → `catalog_collection_runs.id` ON DELETE RESTRICT. |
| `source_id` | `uuid` | no | FK → `retailer_sources.id` ON DELETE RESTRICT. |
| `location_id` | `uuid` | no | FK → `retailer_locations.id` ON DELETE RESTRICT. One candidate targets one store. A shared flyer produces one candidate per covered store. |
| `artifact_id` | `uuid` | no | FK → `source_artifacts.id` ON DELETE RESTRICT. |
| `page_id` | `uuid` | yes | FK → `source_pages.id` ON DELETE SET NULL. |
| `extraction_attempt_id` | `uuid` | no | FK → `extraction_attempts.id` ON DELETE RESTRICT. |
| `candidate_key` | `text` | no | Deterministic key for retry dedupe; non-blank. Include page/item index and location context. |
| `page_item_index` | `integer` | yes | Position of the item on the page or in the feed; `CHECK >= 0`. |
| `listing_id` | `uuid` | yes | FK → `retailer_listings.id` ON DELETE SET NULL; set when the candidate resolves to a listing. |
| `title` | `text` | no | Extracted product title, non-blank. |
| `brand` | `text` | yes | Extracted brand. |
| `size_quantity` | `numeric(10,3)` | yes | `CHECK > 0` when present. |
| `size_unit` | `text` | yes | Controlled unit vocabulary; no silent conversion. |
| `gtin` | `text` | yes | Digits only when present. |
| `external_id` | `text` | yes | Source item ID/SKU when present. |
| `category_text` | `text` | yes | Source category or section text. |
| `promotion_type` | `text` | yes | Same allowed values as `promotions.promotion_type` when set. |
| `promo_price` | `numeric(12,2)` | yes | `CHECK >= 0` when present. |
| `regular_price` | `numeric(12,2)` | yes | `CHECK >= 0` when present. |
| `currency` | `char(3)` | no | Default `USD`; uppercase format check. |
| `discount_percent` | `numeric(5,2)` | yes | `CHECK > 0 AND <= 100`. |
| `discount_amount` | `numeric(12,2)` | yes | `CHECK >= 0`. |
| `buy_quantity`, `get_quantity`, `min_quantity` | `integer` | yes | `CHECK > 0` when present. |
| `min_subtotal` | `numeric(12,2)` | yes | `CHECK >= 0`. |
| `membership_required` | `boolean` | no | Default `false`. |
| `coupon_code` | `text` | yes | Required code, if any. |
| `conditions_text` | `text` | yes | Verbatim printed condition text. |
| `validity_text` | `text` | yes | Verbatim date wording. |
| `valid_from`, `valid_until` | `timestamptz` | yes | Check `valid_until >= valid_from` when both are present. |
| `evidence` | `jsonb` | no | Default `'{}'`. Bounded quotes and page coordinates for each accepted field. No raw page dump. |
| `confidence` | `numeric(4,3)` | yes | `CHECK >= 0 AND <= 1`. Optional; useful for vision extraction. |
| `validation_status` | `text` | no | `CHECK IN ('pending','accepted','unverified','rejected')`; default `pending`. |
| `validation_errors` | `jsonb` | no | Default `'[]'`. Array of stable error codes/messages. |
| `reviewed_by` | `text` | yes | Operator name, not an app user FK. No admin role exists. |
| `reviewed_at` | `timestamptz` | yes | Review time. |
| `review_notes` | `text` | yes | Short operator note. |
| `created_at`, `updated_at` | `timestamptz` | no | Standard audit columns. |

**PK:** `id uuid`.

**Unique constraints and indexes:**

- `UNIQUE (collection_run_id, location_id, candidate_key)`.
- Index `(collection_run_id, validation_status)`.
- Index `(artifact_id)`, `(page_id)`, `(extraction_attempt_id)`, `(listing_id)`, and `(location_id)`.
- Index `(source_id, created_at)`.

**Checks:** non-blank title/candidate key; GTIN digits; currency format; date order; valid promotion type; `evidence` is a JSON object; `validation_errors` is a JSON array; `validation_status = 'accepted'` requires `listing_id IS NOT NULL`; `reviewed_at IS NULL OR reviewed_by IS NOT NULL`. The resolved listing must have the same `location_id`; enforce with a trigger or shared insertion function.

**State flow:** `pending` → deterministic validation → `accepted`, `unverified`, or `rejected`. Only `accepted` inserts price/promotion rows. `unverified` is withheld. A reviewed item can move to `accepted` or `rejected`; keep the validation and review audit.

**Retention:** staging data. Accepted candidates stay as long as the promotions they produced or the run history requires. Rejected and unverified candidates can be purged sooner (suggested 30 days after the run, or earlier if the authorization requires). **Permission-restricted:** contains extracted retailer text, evidence, and review notes. Do not expose through user APIs.

---

---

## 6. Integrity constraints and database guards

### 6.1 Permission gate

A source is **not eligible** unless all of these are true:

1. `retailer_sources.is_enabled = true` and `status = 'active'`.
2. A `source_authorizations` row exists for that source with `status = 'approved'`, `superseded_at IS NULL`, `effective_at <= now()`, and `expires_at IS NULL OR expires_at > now()`.
3. `review_due_at IS NULL OR review_due_at > now()`.
4. The authorization covers the source type and the requested purpose flags. No AI call without `ai_processing_allowed` and the provider in `allowed_ai_processors`. No raw object without `raw_storage_allowed` and a retention value. No catalog write without `derived_storage_allowed`. No history write without `price_history_allowed`. No snapshot or export without the matching flag.
5. Every location in `catalog_collection_run_locations` appears in `source_authorization_locations` for the same authorization.

**Enforcement layers:**

- **Application gate:** runs before adapter selection and before every optional stage (raw storage, rendering, AI, snapshot, export).
- **Restricted database function:** one `SECURITY DEFINER` function (fixed `search_path`) accepts the run fields plus the complete location ID set, checks items 1–3 and that `authorization_id` matches the source, inserts the run and location rows together, and checks item 5 before commit. Direct inserts into both tables are revoked from the runtime role. A second restricted function handles queued-run location addition under a parent-row lock. Reject the whole transaction when any check fails.
- **Display query:** joins current source/authorization status for current catalog reads. A historical `approved` row is not enough if it is expired, revoked, or superseded.
- **Runtime role:** backend runtime has only required privileges. It cannot bypass the trigger or directly alter authorization evidence. Permission records change through a separate owner-approved migration/operations path.
- **Adapter allowlist:** the selected adapter's `source_type` and endpoint settings must match the source row. The adapter never decides permission.

A blocked attempt does not create a collection run. It is recorded on `deal_generation_request_retailers` with `unavailable_reason = 'permission_required'`, or in operator logs for a manual trigger. This keeps blocked sources out of the production execution history.

### 6.2 Location and provenance consistency

- Listings are unique per `(retailer_id, location_id, source_key)`.
- Observations and promotions use a composite FK to the listing's `(id, retailer_id, location_id)`. They cannot label an offer with the wrong store.
- Run locations must be a subset of the authorization locations. Candidate and listing locations must belong to the run.
- Provenance FKs must refer to rows from the same run/source/artifact. Enforce with shared insertion functions or triggers; do not trust adapter-supplied IDs alone.
- A `regular_price_observation_id` on a promotion must point to an observation for the same listing, run, and location. A cross-location link is invalid.

### 6.3 Pricing, conditions, and dates

- All money is non-negative `numeric`. Null means unknown, never zero.
- A regular-price row requires `regular_price_reliable` to be true to support savings. A promotion can exist without a regular price; then `regular_price_observation_id` is null and no savings amount or percent is calculated.
- `promo_price` and discount fields are optional because BOGO, multi-buy, and coupon offers may not have a simple sale price. At least one price/benefit field or condition should be present; validate in application logic so valid source offers are not rejected by an overly narrow check.
- `valid_until >= valid_from` when both are present; `expires_at > effective_at`; `finished_at >= started_at`; snapshot `valid_until >= valid_from`.
- Placeholder dates such as `9999-12-31` are rejected during validation, not stored as expiry.
- Membership, coupon, quantity, and condition text stay separate. A membership-required or coupon-required price cannot be shown as a universal price.
- Use `numeric(12,2)` for prices and never store formatted strings.

### 6.4 Product identity and conservative matching

- `retailer_listings.match_status` keeps the existing rule: `confirmed` requires `canonical_product_id`; `unmatched` and `candidate` require it to be null.
- Only confirmed matches join comparison queries. `product_match_candidates` can hold uncertain matches without changing the listing.
- AI may create a candidate suggestion, but it cannot set `match_status = 'confirmed'` by itself. Confirm with exact GTIN plus compatible size, or manual/operator review.
- Exact GTIN alone is not enough when package size or variant conflicts. Different flavors, counts, or pack sizes stay separate listings.
- A listing's `source_key` is derived from stable source ID/GTIN where possible, or from location plus normalized identity fields. `source_key_version` records the derivation rule when it changes.

### 6.5 History, snapshots, and ownership

- Keep the existing history guards on `price_observations` and `promotions`. Retries insert the same unique keys and do not overwrite prior rows.
- Add a trigger on `generated_collection_items` that rejects updates to display fields after insert. Allow cascade delete with the owner collection and FK-driven `SET NULL` on traceability IDs.
- Ownership uses verified Better Auth session user IDs. `generated_collections` keeps its composite FK to `(request_id, user_id)`. Reads and writes for saved collections, items, grocery lists, and exports must include the session user ID in the query.
- Snapshot values are copied, not joined. A later expired promotion, deleted listing, changed catalog price, or revoked source reference must not silently rewrite a saved snapshot. Revocation removal follows the explicit redaction/deletion policy, not normal catalog updates.
- Do not add a second auth/user table. `reviewed_by` is operator text because no admin user role exists in V1.

### 6.6 Duplicate and idempotency guarantees (summary)

| Duplicate risk | Database guard |
| --- | --- |
| Two active collection runs for one retailer | Partial unique `(retailer_id) WHERE status IN ('queued','running')`; retailer-scoped lease claim helpers. Multiple sources or locations for one retailer cannot run concurrently. |
| Retried artifact insert | Unique `(collection_run_id, sha256)`. |
| Retried extraction attempt | Unique `(collection_run_id, extraction_key)`. |
| Retried candidate | Unique `(collection_run_id, location_id, candidate_key)`. |
| Duplicate listing | Unique `(retailer_id, location_id, source_key)`; partial unique external ID. |
| Duplicate regular price in one run | Unique `(collection_run_id, listing_id)`. |
| Duplicate promotion in one run | Unique `(collection_run_id, listing_id, fingerprint)`. |
| Duplicate saved collection for one request | Existing unique `generated_collections(request_id)`. |
| Duplicate user generation request from double click | Existing partial unique `(user_id, idempotency_key)`. |
| Duplicate extraction attempt by Inngest retry | Deterministic step plus `extraction_key`; step checks existing row before insert. |

A unique conflict is not an error to hide. The worker reloads the existing row and continues from it.

---

## 7. Representative records and data flows

### 7.1 Current real registry state

No retailer has permission. The design therefore starts with **zero eligible sources**. Example initial rows:

| Retailer | Source row | Authorization | Eligible? |
| --- | --- | --- | --- |
| Mariano's | `official_api` / `marianos-kroger-partner`, `enabled=false`, `status=pending` | Version 1 `pending`; all scope flags false; no evidence reference. | No |
| Garden Fresh | `permitted_pdf` / `garden-fresh-weekly-pdf`, `enabled=false`, `status=pending` | Version 1 `pending`; all scope flags false; request in progress. | No |
| Jewel-Osco | `partner_feed` / `jewel-osco-albertsons`, `enabled=false`, `status=pending` | Version 1 `pending`; all scope flags false. | No |
| Sam's Club | No source row. | None. | No — excluded. |

A user selecting Garden Fresh in this state gets a `deal_generation_request_retailers` row with `status = 'unavailable'` and `unavailable_reason = 'permission_required'`. No run, artifact, candidate, observation, or promotion row is created.

### 7.2 Hypothetical approved flow (illustration only)

**This is not a real permission. It shows how rows would connect if Garden Fresh granted the exact scope below.**

**Rows before collection:**

| Table | Example values |
| --- | --- |
| `retailer_locations` | Buffalo Grove (`is_default=true`) and Mundelein. |
| `retailer_sources` | `garden-fresh-weekly-pdf`, `permitted_pdf`, `enabled=true`, `status=active`. |
| `source_authorizations` | Version 1, `approved`; effective now; on-demand retrieval, temporary storage, rendering, text extraction, derived storage, price history, commercial display, comparison, snapshots, and exports allowed; AI processing false; raw storage false; expires and review date set. |
| `source_authorization_locations` | Both Garden Fresh stores. |

**Flow:**

1. A signed-in user selects Garden Fresh, the Produce category, and the explicitly selected Buffalo Grove store. The API creates a generation request and two request-retailer rows as needed. For Garden Fresh, it checks freshness, finds none, creates a `catalog_collection_runs` row with `source_id`, `authorization_id`, status `queued`, and a run-location row for Buffalo Grove. The restricted permission function succeeds. One Inngest event is emitted.
2. A worker claims the queued run with a lease. The adapter fetches the approved PDF once. The run's artifact row records URL, retrieval time, content type, size, SHA-256, `raw_storage_mode = 'ephemeral'`, four pages, and printed validity dates. Page rows 1–4 are created with `page_kind = 'pdf_page_image'` or `pdf_text`; images are ephemeral.
3. For page 2, the worker creates an `extraction_attempts` row: method `pdf_text_parser`, parser version `gf-pdf-text-v1`, status `succeeded`, schema version `deal-candidate-v1`. No model or provider is set. Latency is recorded. No AI is used.
4. Validation creates one `extraction_candidates` row for Buffalo Grove with a deterministic candidate key. Example accepted candidate: title "Chicken Breast Boneless Skinless", size 1 lb, `promotion_type = 'sale'`, `promo_price = 1.99`, `regular_price = 2.49`, valid 2026-12-30 through 2027-01-05, evidence quote from page 2, `confidence = 0.94`, `validation_status = 'accepted'`, `listing_id` set. If the flyer covers both stores, a second candidate is created for Mundelein unless the item is marked store-only.
5. In one transaction the shared ingestion step upserts the listing for `(Garden Fresh, Buffalo Grove, source_key)`, inserts the price observation (`regular_price = 2.49`, `regular_price_reliable = true`) linked to run/artifact/page/attempt/candidate, inserts the promotion (`promo_price = 1.99`, linked to `regular_price_observation_id`, `regular_price_reliable = true`, candidate link, conditions text as printed), and updates run counts. A retry with the same keys conflicts and reuses rows.
6. The user's generation branch sees the fresh run and reads accepted, non-expired data for Buffalo Grove. It creates a request-retailer row with `source_id`, `authorization_id`, `location_id`, and `data_as_of`. Ranking builds the generated collection. Saving copies the display fields plus provenance, location, attribution, disclaimer, and reliability flags into `generated_collection_items`.
7. A second user requesting Garden Fresh at the same time sees the active run or the fresh completed run. The system does not start a second fetch.

**Example candidate and promotion values:**

| Field | Candidate | Accepted promotion row |
| --- | --- | --- |
| Product | Chicken Breast Boneless Skinless, 1 lb | Same, through listing and snapshot copy. |
| Sale price | 1.99 USD | `promo_price = 1.99`, `promotion_type = 'sale'`. |
| Regular price | 2.49 USD | Linked observation has `regular_price = 2.49`, reliable. |
| Savings | Not stored on candidate. | Derived from linked observation only; not stored as a fabricated field. |
| Conditions | Printed text in `conditions_text` and evidence. | `conditions_text` verbatim; flags only where supported. |
| Validity | Flyer dates 12/30/26–01/05/27. | `valid_from`, `valid_until`, `validity_text`. |
| Provenance | Run, artifact, page 2, attempt, candidate key, evidence. | Run, source, location, artifact, page, attempt, candidate; snapshot copies references and display attribution. |

**Vision example (only if the same authorization allowed AI and a model were approved):** the extraction attempt would set `method = 'vision_model'`, `provider = 'openrouter'`, the exact approved free `model_id`, prompt/schema versions, latency, tokens, reported cost, `cost_verified`, and an `allowed_ai_processors` match. The candidate would carry evidence and confidence. Missing regular price remains null; no savings is shown. No paid fallback route is used.

---

## 8. Required data behaviors

### 8.1 Expired promotions

- Do not delete an expired promotion. Keep it for history and saved snapshots. Mark lifecycle `status = 'expired'` when a maintenance process runs, but **read-time checks are the real guard**.
- Current-deal queries require: current source approval for display, `valid_from IS NULL OR valid_from <= now()`, `valid_until IS NULL OR valid_until > now()`, accepted candidate/promotion records, active listing, and allowed location. The stored `status` must not contradict these checks.
- A flyer end date is a hard stop for every item without its own later date. Unknown end date means the offer is not shown as current after freshness fails; do not invent a date.
- Expired saved snapshots remain readable as historical records with their original dates and a "saved on" label. They must not appear as current deals.
- Run freshness and offer expiry are separate. A successful run does not make an expired offer current.

### 8.2 Shared products and retailer offers

- `canonical_products` is the shared, retailer-independent product identity.
- `retailer_listings` is the retailer- and location-specific product record. It holds that retailer's title, brand, size text, SKU/UPC, and category mapping.
- `price_observations` holds regular prices. `promotions` holds sale terms. Both point to one listing and one run.
- One canonical product can have many listings across retailers and locations. A listing has at most one confirmed canonical product.
- Offers are never joined directly across retailers. Comparison uses only listings whose `match_status = 'confirmed'`. Candidate/unmatched listings are excluded.
- Package size and unit are copied to listings and snapshots. Unit price is computed only when `size_reliable = true` and a valid conversion exists.

### 8.3 Duplicate products and promotions

**Products/listings:**

1. Same retailer + location + `external_id` (source SKU) → same listing.
2. Else same retailer + location + GTIN with compatible size and variant → same listing.
3. Else a versioned deterministic `source_key` from normalized brand, title, size, unit, variant, and location context.
4. Do not collapse two listings just because titles look similar. Different flavor, count, pack size, or "available only at" location stays separate unless a reviewed match confirms equivalence.

**Promotions:**

1. Fingerprint normalized promotion fields: type, promo price, regular-price link/reliability, quantities, membership/coupon flags, conditions text, validity window, and location/listing identity.
2. Unique `(collection_run_id, listing_id, fingerprint)` rejects duplicate rows in one run.
3. Across runs, a matching offer with the same listing and fingerprint updates `last_seen_at` and keeps history. A new price/term creates a new promotion row; the old row may get `superseded_at` when the new offer replaces it.
4. A conflicting value for the same page item is not silently merged. It becomes a separate candidate or `unverified` item for review.
5. Retries must reuse the same `candidate_key`, `extraction_key`, artifact hash, and run ID.

### 8.4 Historical prices and saved snapshots

- Price and promotion rows are append-only. A correction is a new run or a new observation/promotion with audit notes; never update old price terms.
- Existing triggers reject direct updates/deletes on `price_observations` and protect promotion price/terms. Retention cleanup must use the approved administrative path and preserve snapshot independence.
- A saved collection item copies all values needed to render the deal: retailer, location, product, brand, image URL, size, regular and sale prices, promotion type, conditions, validity, observation time, source label, attribution, disclaimer, and provenance references.
- Each snapshot also copies `regular_price_reliable` and uses null for missing prices. The frontend must not compute or show savings from a null or unreliable regular price.
- Traceability FKs use `ON DELETE SET NULL`, so catalog cleanup cannot break saved collections. Display values stay unchanged until the user deletes the collection or a permission-required removal redacts it.
- Saved snapshots do not promise that a price is still current. The UI shows generation/save time and original validity.

---

## 9. Indexing strategy

Each table above lists its indexes. The main query paths are:

| Query path | Supporting index |
| --- | --- |
| Find enabled approved sources for a retailer | `retailer_sources (retailer_id, is_enabled, priority)` plus `source_authorizations (source_id, status, effective_at DESC)` and the partial unique approved index. |
| Permission review and expiry checks | `source_authorizations (review_due_at)`, `(expires_at)`. |
| Find an active run for a source | Partial unique `catalog_collection_runs (source_id) WHERE status IN ('queued','running')`; `(source_id, finished_at DESC)`. |
| Find and reclaim expired leases | `catalog_collection_runs (status, lease_expires_at)`. |
| Latest successful run and freshness for a source/location | `catalog_collection_runs (source_id, status, finished_at DESC)` plus run-location PK and `retailer_locations`. |
| Current deals for a listing/location | `promotions (retailer_id, location_id, status, valid_until)` and `(listing_id, valid_until, status)`. |
| Compare confirmed products | `retailer_listings (canonical_product_id)` and existing `(retailer_id, canonical_product_id)`. |
| Request waiting on a shared run | Existing `deal_generation_request_retailers (catalog_collection_run_id)`. |
| User's saved collections and detail | Existing `generated_collections (user_id, generated_at)` and `generated_collection_items (collection_id)`. |
| Cleanup of raw files/pages/model output | Partial indexes on each `*_retention_expires_at`. |
| Review queue | `extraction_candidates (collection_run_id, validation_status)`; add partial index on `validation_status IN ('pending','unverified')` if volume grows. |

The database is small at launch. Do not add trigram, full-text, or partitioning indexes until data volume and query evidence justify them. The existing category and product indexes remain.

---

## 10. Retention and sensitive data

### 10.1 Retention matrix

| Data | Suggested handling |
| --- | --- |
| Better Auth `user`, `session`, `account`, `verification` | Managed by Better Auth. Session/verification cleanup where supported. Account deletion cascades private app rows. Never expose tokens, password hashes, IP, or user agent. |
| `user_profiles`, preferences, requests, collections, snapshots, lists | User-owned; delete with user/account. Snapshots follow the user's deletion and any permission removal duty. Private. |
| `retailers`, `categories`, `retailer_locations` | Permanent reference data; deactivate rather than delete when referenced. |
| `retailer_sources`, `source_authorizations`, `source_authorization_locations` | Permanent registry and permission history. Keep after expiry/revocation for audit. Restricted internal data. |
| `catalog_collection_runs`, run locations, `extraction_attempts` metadata | Keep with provenance. Suggested minimum 180 days after finish; longer for failed/partial diagnosis. Do not delete runs referenced by catalog rows. |
| `source_artifacts`, `source_pages` metadata | Keep with run/provenance. Raw bytes are ephemeral by default or private object storage only where allowed. `raw_retention_expires_at` is a hard deletion target. |
| `extraction_candidates` | Accepted: keep with resulting offer/provenance. Rejected/unverified: suggested 30 days after run, or earlier under agreement. Do not expose externally. |
| `retailer_listings` | Retain/deactivate; do not hard-delete confirmed or referenced listings. |
| `price_observations`, `promotions` | Append-only where history is authorized. Keep history according to agreement/owner policy. Never enable a source whose permission forbids this storage. |
| `generated_collection_items` | User-owned immutable snapshot. Retain until collection/account deletion or required redaction/removal. |
| Raw model output pointers/objects | Only when `ai_processing_allowed` and storage scope allow it. Delete at `raw_output_retention_expires_at`, revocation, or agreement end. Never store raw output in PostgreSQL JSONB by default. |

### 10.2 Sensitive or permission-restricted tables

| Table / fields | Restriction |
| --- | --- |
| Auth tables (`session`, `account`, `verification`, `user`) | Credentials, tokens, IP/user agent, email. Server/auth only. |
| `user_profiles.contact_email` and all user-owned tables | Private personal data. Access only through the owning session. |
| `source_authorizations` (`evidence_*`, `restrictions_notes`, `removal_instructions`, scope flags) | Legal/contract-sensitive. Operator/backend permission gate only. |
| `retailer_sources` (`config`, `credential_ref`, endpoint details) | Internal operations data. Never expose config or secret references to clients. |
| `source_artifacts`, `source_pages` (URLs, storage keys, hashes, page metadata) | Internal provenance and possible source-sensitive links. No public API exposure of storage keys. |
| `extraction_attempts` (`raw_output_*`, model metadata, errors) | Internal operational data. Raw output pointer only for operators; no raw model text in API. |
| `extraction_candidates` (`evidence`, rejected/unverified text, review notes) | Extracted retailer content. Operator-only; never send rejected/unverified items to the browser. |
| `price_observations`, `promotions`, `retailer_listings` | Shared catalog. Readable by user APIs only when the source's current permission covers display, and only allowed fields/images. |
| `generated_collections`, `generated_collection_items` | User-private snapshots. Ownership checks on every read/export. Revocation removal may redact. |

Use separate runtime database roles for the API, worker, and migrations if operationally feasible. At minimum, keep migration/direct credentials out of runtime code and do not grant `TRUNCATE` or table ownership to the runtime role.

---

## 11. Optional future extensions (not V1)

| Extension | Why deferred |
| --- | --- |
| Scheduled refresh and prewarming | Current requirement is on-demand only. No new schedule tables or trigger values now. |
| Current-only offer storage for sources that forbid history | No such permission exists today. If one appears, design a separate short-retention table or do not enable the source. Do not weaken existing history guards for all sources. |
| Per-user store selection with multiple locations per retailer | V1 already uses one explicitly user-selected location per retailer (DC3.8 D2). Multiple locations per user/retailer are deferred; extend the request key and preferences only if that ships. |
| Review UI, reviewer roles, admin dashboard | Admin UI and roles are deferred. V1 uses `validation_status` and operator fields without adding auth roles. |
| Retailer image cache/proxy metadata | Only add if a permission allows caching/resizing and a media service is approved. |
| Saved collection sharing, email delivery, alerts, recurring generation | Deferred product features. No sharing, subscription, or delivery tables now. |
| Advanced analytics or recommendation models | Deferred. Use normal queries on existing history if needed later. |
| Product matching model tables beyond candidates | Existing candidate table is enough for V1. No embedding/vector tables now. |

---

## 12. Unresolved questions and assumptions

1. **Store selection (resolved in DC3.8 D2):** V1 requires one explicitly user-selected active location per retailer. No default is assigned. A user without a selected location gets `location_required`; no request or run is created. Multiple stores per user per retailer remain a future extension.
2. **Permission scope fit:** if a future agreement forbids price history or saved snapshots, will the source be disabled on this schema, or will a separate retention path be designed? The current schema requires both for normal catalog use.
3. **Raw storage provider:** object storage is not in the approved stack. The schema supports a private storage key, but V1 can use ephemeral-only processing if no provider is approved. Who chooses the provider and retention limits?
4. **AI output and processor permission:** may extracted content be sent to an OpenRouter free route? May raw model output be stored? The schema supports permissions, but no model or processor is approved today.
5. **Evidence document storage:** where are written agreements stored, and who can access them? The database stores only a reference, optional hash, and notes.
6. **Approval workflow:** who changes `source_authorizations` and `retailer_sources`? There is no admin UI. A reviewed migration or controlled operator script is required. Define the approval record process and separation of duties.
7. **Rejected/unverified retention:** 30 days is a proposal. Confirm legal/operational needs and storage cost.
8. **Partial runs:** may an accepted page from a partial run publish while other pages fail, or should the whole run stay unpublished? The schema supports both with run status and counts; product policy must decide.
9. **Snapshot removal on revocation:** revoking a source may require deleting or redacting already-saved snapshots. The immutable-snapshot trigger needs an approved administrative exception path. Confirm the legal requirement and backup handling.
10. **Existing seed scope (resolved in DC3.8 D1):** V1 scope is Mariano's, Garden Fresh Market, and Jewel-Osco. The migration deactivates Walmart and Target and adds Jewel-Osco; Sam's Club stays excluded. No production catalog rows exist yet. Apply the seed cleanup in the migration milestone after owner approval.
11. **Old rows without location:** current tables have no production catalog data. If a shared/dev database has sample catalog rows, the migration plan needs a one-time cleanup or explicit backfill rule. Do not invent a default store for unknown data.
12. **Pricing check timing:** PostgreSQL check constraints must be immutable. Do not use `now()` in a CHECK. Date-window and future-timestamp checks belong in triggers or application validation.
13. **Multiple sources for one retailer (V1 coordination resolved in DC3.8 D5):** the registry may contain multiple approved sources, but V1 runs only one active run per retailer and selects one source per run by approved priority. Sources never run concurrently for one retailer. Exact source precedence for conflicting offers remains an owner/implementation detail; duplicate current offers for the same item must be reviewed, not published side by side.

### Assumptions

- USD and `America/Chicago` defaults are valid for the three Illinois candidates.
- V1 shows one explicitly user-selected location per retailer per generation request.
- V1 stores current and historical catalog data only where the source permission allows it.
- V1 has no admin user role; operators use controlled scripts or reviewed migrations.
- Existing auth tables remain managed by Better Auth and need no schema copies.

---

## 13. Proposed migration plan for a later milestone (not applied)

This is a sequence for review only. No migration files were generated.

1. **Review and approve this model**, especially the permission scope table, explicit selected-location rule (DC3.8 D2), retailer-scoped run lock (DC3.8 D5), and retention choices.
2. **Prepare a schema proposal in Drizzle** for the new tables and changed columns. Generate SQL with Drizzle Kit, then review it. Do not use `drizzle-kit push`.
3. **Apply to a local database or Neon development branch only** after approval. Test with existing test patterns, including PGlite if usable.
4. **Create the new tables first:** locations, sources, authorizations, authorization locations, run locations, artifacts, pages, extraction attempts, extraction candidates, user product interests, user selected locations, and preference state.
5. **Alter existing tables:** add nullable location/source/provenance columns, backfill only if real approved data exists, then set required constraints. Because no production collection exists, the cleanest path is to add required columns before any catalog rows exist.
6. **Add or replace indexes and triggers:** keep retailer-scoped active-run uniqueness `(retailer_id)`, update listing uniqueness to include location, add restricted run-creation/queued-location functions with direct-insert revocation and run-location coverage, add artifact/candidate constraints, and add the snapshot immutability trigger. Add canonical categories and map legacy slugs per DC3.8 D3.
7. **Seed reference rows:** set in-scope retailers active, deactivate out-of-scope retailers, add candidate locations only when known and approved, and register all current sources as disabled/pending with no approved scope flags.
8. **Re-run database tests and review migration diff.** No live database or production change without explicit owner approval.

---

## 14. Files reviewed

- `AGENTS.md`
- `docs/architecture/dc3.1-data-collection-architecture.md`
- `docs/database-architecture-review.md`
- `docs/database-foundation.md`
- `docs/research/dc1-retailer-data-source-readiness.md`
- `docs/research/dc2-free-vision-model-feasibility.md`
- `docs/research/dc2.1-source-audit.md`
- `docs/research/dc2.1-real-flyer-evaluation.md`
- `src/db/schema/auth.js`, `reference.js`, `users.js`, `catalog.js`, `collections.js`, `generation.js`, `lists.js`, `helpers.js`, `index.js`
- `src/db/client.js`, `src/db/seed.js`, `src/db/collection-runs.js`
- `drizzle/0000` through `drizzle/0008`
- `drizzle.config.js`, `package.json`

No schema file, migration, database, seed, application code, dependency, deployment, commit, or push was changed.
