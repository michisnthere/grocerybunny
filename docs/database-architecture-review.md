# Grocery Bunny — Initial PostgreSQL Database Architecture Review

> **Superseded product-scope assumptions:** This historical proposal assumes multiple users and public per-user registration. The confirmed V1 product is one private shared household account with one shared login, no public registration, and shared household preferences, locations, collections, and lists. Its older retailer list is also superseded by the approved V1 retailers: Mariano's, Garden Fresh Market, and Jewel-Osco. Keep this document as historical evidence; use `AGENTS.md`, `docs/product-requirements.md`, and `docs/architecture/owner-design-decisions.md` for current product scope.

**Status:** Read-only historical architecture proposal for owner review. No application code, configuration, dependencies, database files, migrations, or live databases were changed.

**Repository snapshot:** `main` at `dc49cfe` (`Create AGENTS.md`), working tree clean at review time.

**Labels used throughout:**

- **Requirement** — stated in `AGENTS.md`.
- **Recommendation** — my proposed design choice.
- **Assumption** — needs owner confirmation; not established by `AGENTS.md`.

---

## 1. Existing project state

### What exists

| Area | Finding |
| --- | --- |
| Root application code | Essentially none. There is no `src/`, `api/`, `server/`, or database directory. |
| `package.json` | Name `grocery-bunny`, ESM, Node `>=22.9.0`, zero dependencies. Scripts reference `scripts/dev-server.js`, but **that file is not present** in the repository. |
| `public/` | A static placeholder page and stylesheet. It links to `/api/health`, `/api/stores`, `/api/deals`, and `/api/deals/compare`, but no server/routes implementing those endpoints are in this repository. |
| `.env.example` | Development server, sample/live deals source, rate limiting, and adapter timeout variables only. No database, auth, Vercel, or Inngest variables. |
| `.gitignore` | Ignores `node_modules/`, `.vercel/`, `.env*` (except `.env.example`), logs, and coverage. |
| Auth / database code | **None.** No Better Auth, Drizzle, Neon, SQL, migrations, or auth handlers exist in the current tree. |
| Background jobs | **None.** No Inngest configuration or handlers exist. |
| Frontend code | **None.** Only the placeholder HTML/CSS. No React/Vite application code yet. |
| Reference material | `extraction/recovered-source/` contains 134 recovered Base44 files, and `source-audit/` contains the prior six-file audit. `AGENTS.md` explicitly says recovered Base44 source is reference only and its architecture/design should not be preserved. |
| Recovered reference data models | Old Base44 entities were `Deal`, `ScrapeRun`, `StoreSource`, and `User`. They are sample/legacy shapes (including storefront data hard-coded separately) and do **not** meet the new requirements. They were reviewed only for lessons, not reused as schema. |

### What affects the proposed database design

1. This is a greenfield schema. There are no existing tables or migrations to preserve compatibility with.
2. The package scripts and placeholder page imply an earlier/expected backend API, but its implementation is absent from `main`. The database should be designed from `AGENTS.md`, not from the placeholder endpoint names.
3. `AGENTS.md` establishes the approved stack: Neon PostgreSQL, Drizzle ORM, Better Auth, React + Vite on Vercel, Node.js ESM Vercel functions, and Inngest. No infrastructure code for these exists yet.
4. The recovered Base44 model treated shared scraped deals and per-user state very differently (single `Deal` table, browser localStorage for lists/settings, unused auth). Those are explicitly not carried forward.
5. There is no lockfile at present; dependency versions must be pinned when implementation begins.

### Important non-database gaps noticed (not addressed here)

- `scripts/dev-server.js` is missing while referenced by `package.json`.
- The placeholder page advertises API endpoints that do not exist in the repository.
- No build/lint/test tooling, database client, auth config, or Inngest endpoint exists yet.

---

## 2. Requirements, recommendations, and assumptions

### Requirements established by `AGENTS.md`

- Username/password registration and login; email is optional.
- Users own grocery lists, preferences, and generated deal collections; users must only access their own private data. Ownership must be enforced at the backend.
- Initial retailers: Mariano's, Garden Fresh, Walmart, Target.
- Users explicitly initiate **Generate My Deals**; no scheduled/automatic scraping in the initial version.
- Reuse sufficiently fresh shared catalog data; initiate on-demand collection only when missing/stale.
- Handle concurrent requests without duplicating retailer collection work.
- One retailer failing must not prevent successful results from other retailers.
- Never fabricate prices, promotions, product details, or availability.
- Weekly deals: browse/search/filter/sort, images, retailer, regular/sale prices, conditions, expiration; add to lists.
- Price comparison: equivalent products, lowest verified price, unit prices only when quantity/unit are sufficiently reliable, preserve promotion conditions, uncertain matches are not confirmed equivalents.
- Lists: add/edit/remove/check items, quantities, categories, estimated prices, persisted to account, data model supports multiple lists.
- Maintain distinctions between canonical products and retailer listings, price observations and promotional deals, shared catalog runs and user generation requests, shared catalog data and user collections.
- Preserve price history rather than overwriting observations.
- Saved generated collections retain a reliable snapshot of displayed prices/promotion details.
- Conservative product matching (brand, name, size, variant, packaging can matter).
- Database must support multiple saved collections and multiple grocery lists per user, with appropriate keys, FKs, unique constraints, indexes, timestamps.
- Never expose secrets; use Neon pooled connection at runtime and direct connection for migrations where appropriate.
- Use Vercel Node.js functions for HTTP endpoints and Inngest for durable jobs, retries, and coordination.
- Deferred: scheduled scraping, recurring generation, weekly deal emails, email verification/newsletter, social login, sharing, native mobile, advanced recommendations, more retailers, admin dashboard/UI. The schema may accommodate future email compatibility but must not build those workflows prematurely.
- Schema proposal and migration plan must be reviewed before implementation; no production migrations without owner approval.

### Key recommendations

- Use a single PostgreSQL database with normalized tables and explicit snapshot tables for user-visible historical records.
- Keep Better Auth's generated core tables and extend them via separate application tables, not by heavily rewriting Better Auth internals.
- Use UUID primary keys throughout (time-ordered UUIDv7 where available, or `gen_random_uuid()` as a simpler baseline), `timestamptz` for instants, `date` only for true calendar-date facts, `numeric` for money/quantities, and `text` + `CHECK` constraints for status-like values.
- Store money as `numeric(12,2)` plus ISO-4217 `char(3)` currency. Launch prices are USD; do not build FX conversion.
- Make `price_observations` and `promotions` append-only observation history. User collections copy the displayed values into snapshot columns.
- Represent uncertain product matches in a separate candidate table; only confirmed matches populate `retailer_listings.canonical_product_id`.
- Deduplicate shared retailer collection work with a partial unique index on active runs plus Inngest idempotency/concurrency controls.
- Enforce ownership in server-side authorization using the verified session user ID; consider PostgreSQL RLS as optional defense-in-depth, not the primary mechanism.
- Use Drizzle Kit migrations (`generate` then reviewed `migrate`); never use `drizzle-kit push` against shared/production databases.

### Assumptions needing confirmation

1. **Retailer-level catalog assumption:** initial catalogs/prices are per retailer, not per physical store location. `AGENTS.md` lists retailers and never requires store-location pricing. If store-level prices are needed, add `retailer_locations` and optional `location_id` FKs before data collection.
2. **USD assumption:** initial retailers are US/Illinois and all observed prices are USD.
3. **Freshness policy:** a retailer catalog is considered fresh for some configurable TTL (for example 24 hours for weekly ads; exact value is a product/business decision). Partial runs may still supply usable data with warnings.
4. **No admin UI initially:** no `role`/admin tables are proposed. Operational collection triggers remain system/user-initiated only.
5. **No direct browser database access:** all queries go through Vercel Node functions; database credentials stay server-side.
6. **No user-uploaded assets initially:** product images are external URLs; no object storage table is proposed.
7. **No raw HTML/payload archive in PostgreSQL initially:** extracted deals and provenance live in catalog tables; if raw source archives are required for debugging, store them in object storage with a reference column rather than bloating the database.

---

## 3. Database conventions

| Concern | Recommendation |
| --- | --- |
| Schema | Use `public` for app tables. Better Auth tables can live in the same schema initially for simplicity (or in a dedicated `auth` schema if desired; that is an operational choice, not a domain requirement). |
| Primary keys | `uuid` with `DEFAULT gen_random_uuid()` for all tables; configure Better Auth UUID ID generation so FKs match. Alternatively use UUIDv7 generated by the app/DB if available. Do not mix `text` user IDs with `uuid` FKs. |
| Naming | Better Auth's generated table/column names follow Better Auth conventions (camelCase quoted columns); all app tables use `snake_case`. Never hand-edit Better Auth's field names without confirming adapter mapping. |
| Timestamps | `timestamptz` everywhere for instants, stored as UTC; default `now()`. Maintain `updated_at` in the repository layer (or a small trigger). Do not use timezone-naive `timestamp`. |
| Calendar dates | Use `date` only when the source supplies an all-day calendar-date fact without time; otherwise convert using the retailer's IANA timezone into `timestamptz`. |
| Money | `numeric(12,2)`; never `float`/`real`. `char(3)` ISO currency, uppercase, default `'USD'`. Prices are non-negative. NULL means unknown, never 0. |
| Quantities | `numeric(10,3)` for package/list quantities; `text` unit with a documented controlled vocabulary (`lb`, `oz`, `fl_oz`, `g`, `kg`, `ml`, `l`, `each`, `count`, `pack`, `dozen`, etc.). No silent unit conversion in the DB. |
| Status fields | Prefer `text NOT NULL` + named `CHECK` constraints over PostgreSQL enums initially. Easier to evolve and still DB-enforced. Use enums only if the set is truly fixed forever. |
| Nullability | Nullable columns represent genuinely unknown/absent data (missing size, missing expiration, missing external ID). Do not encode "unknown" as empty string or zero. |
| Matching keys | Store normalized text (trim, lower-case, collapse whitespace) in dedicated fields; keep display text separate. |
| JSONB | Use sparingly: preference snapshots and immutable API snapshot details where shape evolves. Do not use JSONB as a substitute for relational columns needed in filters/joins/constraints. |
| Deletion | User-owned data cascades on account deletion. Catalog rows are retained/deactivated, not hard-deleted. Price history is retained per retention policy. |
| Extensions | `gen_random_uuid()` is built in on modern PostgreSQL. Optional later: `pg_trgm` for product title search. Avoid `citext` unless verified with Drizzle/Better Auth; normalize to lowercase and use unique indexes instead. |

---

## 4. Recommended tables

Tables are grouped by responsibility. For compactness, "PK" is primary key, "FK" is foreign key, and common audit columns (`created_at timestamptz NOT NULL DEFAULT now()`, `updated_at timestamptz NOT NULL DEFAULT now()`) are noted once unless a table needs different behavior.

### 4.1 Better Auth and identity tables

These four tables should be generated from the installed Better Auth version/config (Drizzle adapter), reviewed as SQL, and then owned as normal migrations. Enable the **username plugin** and configure UUID IDs. Better Auth's default email column stays `NOT NULL UNIQUE`; see section 8 for the optional-email strategy.

#### `user` (Better Auth core + username plugin)

| Column | Type | Null | Key / constraint / notes |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK; configure Better Auth UUID generation. If the installed version cannot emit UUID columns, use `text` consistently for auth and app `user_id` FKs instead of mixing. |
| `name` | `text` | no | Better Auth required display name; can be username/display name at signup. |
| `email` | `text` | no | `UNIQUE NOT NULL`; lowercased by Better Auth. Real email if supplied, otherwise a unique reserved placeholder (see §8). |
| `email_verified` | `boolean` | no | `DEFAULT false`; Better Auth field `emailVerified`. |
| `image` | `text` | yes | Better Auth avatar URL. |
| `username` | `text` | yes (generated schema) | Username plugin field; normalized lowercase; `UNIQUE`. App signup requires it; DB nullability follows Better Auth schema. Add `CHECK (username IS NULL OR username = lower(username))`. |
| `display_username` | `text` | yes | Username plugin display casing/formatting. |
| `created_at` | `timestamptz` | no | `DEFAULT now()`. |
| `updated_at` | `timestamptz` | no | Maintained by Better Auth / repository. |

Constraints/indexes: unique `email`; unique `username` (where not null); `created_at`; no password column here (stored in `account`).

#### `session` (Better Auth)

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | `uuid`/`text` | no | PK matching auth ID type. |
| `user_id` | same as `user.id` | no | FK → `user.id` ON DELETE CASCADE; indexed. |
| `token` | `text` | no | UNIQUE; Better Auth session token/cookie value. Never log. |
| `expires_at` | `timestamptz` | no | Indexed for cleanup/expiry. |
| `ip_address` | `text` | yes | Optional; privacy consideration. |
| `user_agent` | `text` | yes | Optional. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

#### `account` (Better Auth)

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | uuid/text | no | PK. |
| `user_id` | same as `user.id` | no | FK → `user.id` ON DELETE CASCADE; indexed. |
| `provider_id` | `text` | no | `'credential'` for username/password; future providers possible. |
| `account_id` | `text` | no | Stable provider identity; credential accounts use the user's stable ID per Better Auth docs. |
| `password` | `text` | yes | Better Auth-managed hash only; never plaintext. |
| `access_token`, `refresh_token`, `id_token` | `text` | yes | Nullable provider tokens; future social login only. |
| `access_token_expires_at`, `refresh_token_expires_at` | `timestamptz` | yes | Nullable. |
| `scope` | `text` | yes | OAuth scopes. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

Constraint: unique `(provider_id, account_id)` if supported by the installed Better Auth schema; Better Auth identifies provider accounts by this pair. At minimum index `(user_id)`. For this app initially only provider `credential` rows are expected.

#### `verification` (Better Auth)

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | uuid/text | no | PK. |
| `identifier` | `text` | no | Indexed; email/username/reset identifier used by Better Auth. |
| `value` | `text` | no | One-time token/hash; never log. |
| `expires_at` | `timestamptz` | no | Indexed for cleanup. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

#### `user_profiles` (application 1:1 profile/settings)

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `user_id` | same as `user.id` | no | PK; FK → `user.id` ON DELETE CASCADE. |
| `contact_email` | `text` | yes | Optional real email for contact/recovery/weekly-deals milestone. Normalize lowercase; partial unique index on `lower(contact_email)` where not null. Must not be a placeholder. |
| `contact_email_verified_at` | `timestamptz` | yes | Accommodates future email verification without building it now. |
| `timezone` | `text` | no | IANA timezone, default `'America/Chicago'`; app-validated. Used for “today”, expiration display, and date interpretation. |
| `currency` | `char(3)` | no | `DEFAULT 'USD'`; display currency preference. Database stores observed currency; do not invent FX conversions. |
| `unit_pref` | `text` | no | `CHECK (unit_pref IN ('lb','oz','g','kg'))`, default `'lb'`. |
| `theme` | `text` | no | `CHECK (theme IN ('garden','butter','blush'))`, default `'garden'`. |
| `highlight_lowest` | `boolean` | no | `DEFAULT true`. |
| `show_unit_price` | `boolean` | no | `DEFAULT true`. |
| `show_savings` | `boolean` | no | `DEFAULT true`. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

#### `user_selected_retailers`

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `user_id` | user id type | no | FK → `user.id` ON DELETE CASCADE. |
| `retailer_id` | `uuid` | no | FK → `retailers.id` ON DELETE CASCADE. |
| `created_at` | `timestamptz` | no | `DEFAULT now()`. |

PK `(user_id, retailer_id)`. Rows mean “selected”; absence means not selected. Seed defaults for a new profile (e.g., all four or a subset) in app onboarding. Add index `(retailer_id)`.

#### `user_selected_categories`

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `user_id` | user id type | no | FK → `user.id` ON DELETE CASCADE. |
| `category_id` | `uuid` | no | FK → `categories.id` ON DELETE CASCADE. |
| `created_at` | `timestamptz` | no | `DEFAULT now()`. |

PK `(user_id, category_id)`. Absence means no explicit selection; define “all categories” vs “only selected” explicitly in the generation workflow. Add index `(category_id)`.

### 4.2 Retailer and taxonomy tables

#### `retailers`

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `slug` | `text` | no | UNIQUE; stable IDs `marianos`, `garden-fresh`, `walmart`, `target`. |
| `name` | `text` | no | Display name. |
| `timezone` | `text` | no | IANA timezone for interpreting weekly-ad dates, default `'America/Chicago'` for launch retailers. |
| `website_url` | `text` | yes | Public retailer URL. |
| `monogram` | `text` | yes | Optional UI initial. |
| `is_active` | `boolean` | no | `DEFAULT true`. |
| `catalog_fresh_for_minutes` | `integer` | no | `DEFAULT 1440`, `CHECK > 0`; per-retailer freshness TTL so policy is data, not hard-coded. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

Seed the four retailers; no user may create/delete retailers through public endpoints.

#### `categories`

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `slug` | `text` | no | UNIQUE; e.g. `produce`, `dairy`, `meat`, `seafood`, `bakery`, `pantry`, `frozen`, `beverages`, `snacks`, `holiday`. |
| `name` | `text` | no | Display name. |
| `sort_order` | `integer` | no | `DEFAULT 0`. |
| `is_active` | `boolean` | no | `DEFAULT true`. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

Recommendation: categories as a table (not a PG enum) so display/order/active state can change without schema migrations. `holiday` is retained as a category slug for compatibility with existing product UX, while seasonal/holiday flags can also be expressed through tags or promotion metadata later.

### 4.3 Canonical products, retailer listings, and matching

#### `canonical_products`

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `canonical_name` | `text` | no | Normalized/general product name. |
| `brand` | `text` | yes | Normalized brand; nullable when generic/unknown. |
| `variant` | `text` | yes | Flavor/variety/form (e.g., whole milk, unsalted). |
| `category_id` | `uuid` | yes | FK → `categories.id` ON DELETE SET NULL. |
| `size_quantity` | `numeric(10,3)` | yes | Canonical package size when known. |
| `size_unit` | `text` | yes | Controlled unit vocabulary. |
| `description` | `text` | yes | Optional. |
| `image_url` | `text` | yes | Optional canonical image. |
| `search_text` | `text` | yes | Optional normalized lowercase name+brand for search; keep in sync in app or generated column. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

Do not force a unique constraint on brand/name/size: matching is conservative and imperfect; uniqueness would cause incorrect merges. Index `category_id`, and optionally a trigram/GIN index on `search_text` if search scale warrants it.

#### `retailer_listings`

A retailer-specific product/SKU record. Price observations and promotions hang off this table.

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `retailer_id` | `uuid` | no | FK → `retailers.id` ON DELETE RESTRICT. |
| `canonical_product_id` | `uuid` | yes | FK → `canonical_products.id` ON DELETE SET NULL. **Only populated for confirmed matches.** |
| `match_status` | `text` | no | `CHECK (match_status IN ('unmatched','candidate','confirmed'))`, default `'unmatched'`. Constraint: `confirmed` requires non-null `canonical_product_id`; `unmatched`/`candidate` require null. |
| `match_confidence` | `numeric(4,3)` | yes | `CHECK (match_confidence IS NULL OR (match_confidence >= 0 AND match_confidence <= 1))`; only meaningful with confirmed/candidate. |
| `matched_at` | `timestamptz` | yes | When current confirmed match was set. |
| `match_method` | `text` | yes | `exact_gtin`, `manual`, `rule`, `model`, etc. |
| `source_key` | `text` | no | Stable per-retailer identity: source external ID if present, else deterministic normalized composite key. |
| `external_id` | `text` | yes | Retailer SKU/item ID when available. |
| `gtin` | `text` | yes | UPC/EAN/GTIN when extracted; digits-only normalized check optional. |
| `title` | `text` | no | Retailer listing title. |
| `brand` | `text` | yes | Brand as shown by retailer. |
| `description` | `text` | yes | Optional. |
| `category_id` | `uuid` | yes | FK → `categories.id` SET NULL; mapped category. |
| `retailer_category` | `text` | yes | Raw retailer category/department for provenance/mapping. |
| `size_quantity` | `numeric(10,3)` | yes | Package size if known. |
| `size_unit` | `text` | yes | Controlled unit. |
| `size_reliable` | `boolean` | no | `DEFAULT false`; set true only when quantity/unit are trustworthy enough for unit pricing. |
| `image_url` | `text` | yes | Product image URL. |
| `product_url` | `text` | yes | Retailer product/ad URL. |
| `is_active` | `boolean` | no | `DEFAULT true`; false when delisted/retired. |
| `first_seen_at` | `timestamptz` | no | `DEFAULT now()`. |
| `last_seen_at` | `timestamptz` | yes | Last successful catalog sighting; used for freshness/unverified handling. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

Key constraints:

- **UNIQUE `(retailer_id, source_key)`** — the upsert identity for a listing within a retailer. Make `source_key` deterministic even when `external_id` is absent (for example hash of normalized brand + title + size + unit), and keep source-key derivation versioned in app code.
- Partial unique `(retailer_id, external_id) WHERE external_id IS NOT NULL` — optional secondary guard; verify retailers don't reuse IDs for pack variants before enabling.
- Index `(retailer_id, canonical_product_id)` and `(canonical_product_id)` for comparison joins.
- Index `(retailer_id, is_active, category_id)`.
- Optional index on normalized title/brand for search.

#### `product_match_candidates`

Preserves uncertain matches without making them equivalent.

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `listing_id` | `uuid` | no | FK → `retailer_listings.id` ON DELETE CASCADE. |
| `canonical_product_id` | `uuid` | no | FK → `canonical_products.id` ON DELETE CASCADE. |
| `score` | `numeric(4,3)` | no | `CHECK (score >= 0 AND score <= 1)`. |
| `method` | `text` | no | Rule/model/manual explainer. |
| `reasons` | `jsonb` | no | `DEFAULT '{}'`; matched/mismatched attributes (brand, size, variant, GTIN). |
| `status` | `text` | no | `CHECK (status IN ('candidate','confirmed','rejected'))`, default `'candidate'`. |
| `decided_by` | user id type | yes | FK → `user.id` ON DELETE SET NULL; set for manual decisions only. |
| `decided_at` | `timestamptz` | yes | When confirmed/rejected. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

Constraints: `UNIQUE (listing_id, canonical_product_id)`; index `(canonical_product_id)` and `(status)`. Workflow rule: when a candidate becomes `confirmed`, the repository transaction sets `retailer_listings.canonical_product_id`, `match_status='confirmed'`, and marks other candidates for that listing `rejected`. Uncertain candidates never populate the listing's canonical ID and are never used in price comparison.

### 4.4 Shared catalog collection, price history, and promotions

#### `catalog_collection_runs`

One row per retailer collection attempt; shared across all users.

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `retailer_id` | `uuid` | no | FK → `retailers.id` ON DELETE RESTRICT. |
| `trigger` | `text` | no | `CHECK (trigger IN ('on_demand'))` initially. Keep extensible later if scheduled/manual is explicitly approved. |
| `requested_by_user_id` | user id type | yes | FK → `user.id` ON DELETE SET NULL; audit only, does **not** grant ownership of the shared run. |
| `status` | `text` | no | `CHECK (status IN ('queued','running','succeeded','partial','failed','cancelled','timed_out'))`, default `'queued'`. |
| `idempotency_key` | `text` | yes | UNIQUE where not null; e.g. run UUID/event key for Inngest. |
| `queued_at` | `timestamptz` | no | `DEFAULT now()`. |
| `started_at` | `timestamptz` | yes | When worker claimed the run. |
| `finished_at` | `timestamptz` | yes | Terminal timestamp. |
| `heartbeat_at` | `timestamptz` | yes | Updated by worker to detect dead jobs. |
| `lease_expires_at` | `timestamptz` | yes | Reclaim/expire stuck `running` runs after lease. |
| `attempt_count` | `integer` | no | `DEFAULT 1`, `CHECK > 0`. |
| `items_seen` | `integer` | no | `DEFAULT 0`, `CHECK >= 0`. |
| `items_created` | `integer` | no | `DEFAULT 0`, `CHECK >= 0`. |
| `items_updated` | `integer` | no | `DEFAULT 0`, `CHECK >= 0`. |
| `items_rejected` | `integer` | no | `DEFAULT 0`, `CHECK >= 0`. |
| `error_summary` | `text` | yes | Non-sensitive, user-safe summary. |
| `error_details` | `jsonb` | yes | Bounded structured diagnostics; never include secrets/raw credentials. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

Key constraints/indexes:

- **Partial unique index** `UNIQUE (retailer_id) WHERE status IN ('queued','running')` — at most one active shared collection per retailer.
- Index `(retailer_id, finished_at DESC)` for freshness/latest-run lookup.
- Index `(status, lease_expires_at)` for a reaper job that marks expired running jobs `timed_out`.
- Status consistency checks (optional): terminal statuses should require `finished_at`; running should require `started_at`.

#### `price_observations`

Append-only regular-price history per listing. Never overwrite a prior observation.

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | `uuid` (or `bigint GENERATED ALWAYS AS IDENTITY`) | no | PK; `bigint` identity is reasonable for high-volume append-only rows, but UUID is consistent. |
| `listing_id` | `uuid` | no | FK → `retailer_listings.id` ON DELETE CASCADE. |
| `collection_run_id` | `uuid` | no | FK → `catalog_collection_runs.id` ON DELETE RESTRICT (provenance). |
| `observed_at` | `timestamptz` | no | When data was collected; default `now()` but set from run capture time. |
| `regular_price` | `numeric(12,2)` | no | `CHECK (regular_price >= 0)`. Required for a price observation. |
| `currency` | `char(3)` | no | `DEFAULT 'USD'`, `CHECK (currency = upper(currency) AND currency ~ '^[A-Z]{3}$')`. |
| `is_current` | `boolean` | no | Optional denormalized flag; recommend deriving current via query/lateral latest instead to avoid update anomalies. |
| `created_at` | `timestamptz` | no | `DEFAULT now()`. |

Constraints/indexes:

- `UNIQUE (collection_run_id, listing_id)` — one regular-price observation per listing per run; prevents duplicate inserts on retry.
- Index `(listing_id, observed_at DESC)` — latest price history and current price.
- Index `(collection_run_id)`.
- For very high volume later, consider BRIN on `observed_at` or monthly partitioning; not needed initially.

#### `promotions`

Append-only observed promotional offers and their conditions. A new observation with different terms creates a new row; old rows are retained. Status metadata may change, but price/condition fields should not be edited in place.

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `listing_id` | `uuid` | no | FK → `retailer_listings.id` ON DELETE CASCADE. |
| `collection_run_id` | `uuid` | no | FK → `catalog_collection_runs.id` ON DELETE RESTRICT. |
| `promotion_type` | `text` | no | `CHECK (promotion_type IN ('sale','bogo','multi_buy','percent_off','amount_off','member','coupon'))` (matches recovered taxonomy; adjust if source taxonomy requires more). |
| `promo_price` | `numeric(12,2)` | yes | Promotional/effective price when applicable; `CHECK (promo_price IS NULL OR promo_price >= 0)`. |
| `discount_percent` | `numeric(5,2)` | yes | `CHECK (discount_percent IS NULL OR (discount_percent > 0 AND discount_percent <= 100))`. |
| `discount_amount` | `numeric(12,2)` | yes | `CHECK (discount_amount IS NULL OR discount_amount >= 0)`. |
| `buy_quantity` | `integer` | yes | For BOGO/multi-buy; `CHECK (buy_quantity IS NULL OR buy_quantity > 0)`. |
| `get_quantity` | `integer` | yes | For “buy X get Y”; `CHECK (get_quantity IS NULL OR get_quantity > 0)`. |
| `min_quantity` | `integer` | yes | Minimum purchase quantity condition. |
| `min_subtotal` | `numeric(12,2)` | yes | Minimum spend condition. |
| `membership_required` | `boolean` | no | `DEFAULT false`. |
| `coupon_code` | `text` | yes | Required coupon code if any. |
| `conditions_text` | `text` | yes | Original/display wording preserved verbatim so conditions are not lost or misrepresented. |
| `valid_from` | `timestamptz` | yes | Nullable when source has no start. |
| `valid_until` | `timestamptz` | yes | Nullable when source has no expiry. Check `valid_until IS NULL OR valid_from IS NULL OR valid_until >= valid_from`. |
| `validity_text` | `text` | yes | Raw date/validity wording when dates are ambiguous. |
| `status` | `text` | no | `CHECK (status IN ('active','expired','unverified','unavailable'))`, default `'active'`. Used when a source indicates status; dates also determine temporal expiry. |
| `source_promotion_key` | `text` | yes | Stable source/derived key for the offer. |
| `fingerprint` | `text` | no | Hash of normalized offer fields used to avoid duplicate identical rows in the same run. |
| `observed_at` | `timestamptz` | no | Collection time. |
| `last_seen_at` | `timestamptz` | yes | Last successful sighting of the same offer. |
| `superseded_at` | `timestamptz` | yes | Set when a newer offer replaces this one for the same listing/identity. |
| `source_url` | `text` | yes | Provenance URL. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

Constraints/indexes:

- `UNIQUE (collection_run_id, listing_id, fingerprint)` — idempotent retries within a run.
- Index `(listing_id, valid_until, status)` for current deals.
- Index `(valid_until)` / `(status, valid_until)` for expiry jobs/queries.
- Index `(listing_id, observed_at DESC)` for latest promotion selection.
- Consider a check that `promotion_type` in (`bogo`,`multi_buy`) does not require `promo_price`; price-based types should have a price or discount field, but leave nuanced validation to application logic to avoid rejecting legitimate source data.

### 4.5 User deal-generation requests and saved collections

#### `deal_generation_requests`

A user-owned request to generate a deal collection. It is not the same thing as a shared collection run.

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `user_id` | user id type | no | FK → `user.id` ON DELETE CASCADE; indexed. |
| `status` | `text` | no | `CHECK (status IN ('queued','waiting_for_catalog','processing','completed','partial','failed','cancelled'))`, default `'queued'`. |
| `preferences_snapshot` | `jsonb` | no | Snapshot of selected retailers/categories/other generation inputs at request time. Validated/bounded in app. |
| `requested_at` | `timestamptz` | no | `DEFAULT now()`. |
| `started_at` | `timestamptz` | yes | When generation processing began. |
| `completed_at` | `timestamptz` | yes | Terminal timestamp. |
| `error_summary` | `text` | yes | User-safe failure summary; detail belongs in request-retailer rows/job logs, not secrets. |
| `idempotency_key` | `text` | yes | Optional unique key to prevent duplicate generation requests from double-clicks/retries. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

Indexes: `(user_id, requested_at DESC)`, `(status)`. A user may have many requests; do not enforce single active request at the model level unless product policy requires it. Apply per-user rate limiting in app/Inngest.

#### `deal_generation_request_retailers`

Per-retailer outcome/coordination for a generation request. This is where one retailer can fail while others succeed, and where a request links to shared collection runs.

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `request_id` | `uuid` | no | FK → `deal_generation_requests.id` ON DELETE CASCADE. |
| `retailer_id` | `uuid` | no | FK → `retailers.id` ON DELETE RESTRICT. |
| `catalog_collection_run_id` | `uuid` | yes | FK → `catalog_collection_runs.id` ON DELETE SET NULL; shared run used or awaited. |
| `status` | `text` | no | `CHECK (status IN ('pending','using_fresh_catalog','waiting_for_collection','collected','failed','skipped','unavailable'))`, default `'pending'`. |
| `error_summary` | `text` | yes | Per-retailer failure/partial summary. |
| `data_as_of` | `timestamptz` | yes | Timestamp of the catalog data actually used for this retailer so warnings/“stale” labels remain accurate. |
| `completed_at` | `timestamptz` | yes | When this retailer’s contribution finished. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

PK `(request_id, retailer_id)`. Index `(catalog_collection_run_id)` so completion of a shared run can find waiting requests efficiently. This table is the key separation between a shared retailer run and an individual user request.

#### `generated_collections`

A saved, user-owned deal collection. Supports many collections per user.

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `user_id` | user id type | no | FK → `user.id` ON DELETE CASCADE; indexed. |
| `request_id` | `uuid` | no | UNIQUE FK → `deal_generation_requests.id` ON DELETE RESTRICT; one saved collection per request initially, while the model permits a user to have many requests/collections over time. (If retries should create a replacement collection, allow multiple and add a `supersedes_collection_id`; see decisions.) |
| `name` | `text` | no | User-visible title, e.g. “Weekly deals for my kitchen”. |
| `preferences_snapshot` | `jsonb` | no | Copy of generation inputs so the collection is self-describing. |
| `status` | `text` | no | `CHECK (status IN ('ready','partial'))`; partial collections explicitly disclose unavailable retailers. |
| `warnings` | `jsonb` | yes | E.g., `[{retailer: "walmart", reason: "collection_failed"}]`; user-safe, no secrets. |
| `data_as_of` | `timestamptz` | yes | Earliest/representative freshness timestamp for the snapshot. |
| `item_count` | `integer` | no | `DEFAULT 0`, `CHECK (item_count >= 0)` (optional cache; verify consistency or compute in query). |
| `generated_at` | `timestamptz` | no | `DEFAULT now()`. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

Indexes: `(user_id, generated_at DESC)`. Ownership queries must always include `user_id = session user` (or verify the collection belongs to the user before reading items).

#### `generated_collection_items`

Immutable snapshot of each displayed deal in a saved collection. It keeps enough detail that the collection still renders correctly after catalog prices change.

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `collection_id` | `uuid` | no | FK → `generated_collections.id` ON DELETE CASCADE; indexed. |
| `canonical_product_id` | `uuid` | yes | FK → `canonical_products.id` ON DELETE SET NULL; traceability only. |
| `retailer_listing_id` | `uuid` | yes | FK → `retailer_listings.id` ON DELETE SET NULL; traceability. |
| `promotion_id` | `uuid` | yes | FK → `promotions.id` ON DELETE SET NULL; traceability. |
| `retailer_id` | `uuid` | no | FK → `retailers.id` ON DELETE RESTRICT; also snapshot below for display stability. |
| `retailer_name` | `text` | no | Snapshotted display name. |
| `product_name` | `text` | no | Snapshotted displayed product title. |
| `brand` | `text` | yes | Snapshot. |
| `category_id` | `uuid` | yes | FK → `categories.id` ON DELETE SET NULL; optional snapshot category slug/name too. |
| `category_slug` | `text` | yes | Snapshotted display/grouping category. |
| `size_quantity` | `numeric(10,3)` | yes | Snapshot; nullable when unknown. |
| `size_unit` | `text` | yes | Snapshot. |
| `size_reliable` | `boolean` | no | Snapshot of reliability at generation time; preserves the rule that unit price is shown only when reliable. |
| `image_url` | `text` | yes | Snapshot. |
| `product_url` | `text` | yes | Snapshot/source link. |
| `regular_price` | `numeric(12,2)` | yes | Snapshotted regular price; nullable only if the source had no regular price; never fabricated. |
| `promo_price` | `numeric(12,2)` | yes | Snapshotted promotional/effective price; nullable for non-price promotions. |
| `effective_price` | `numeric(12,2)` | yes | Denormalized displayed price used for sorting/export; must be derived from regular/promo rules and stored in snapshot. |
| `currency` | `char(3)` | no | Snapshot currency. |
| `unit_price` | `numeric(12,4)` | yes | Snapshot only when `size_reliable` and unit conversion is valid; else NULL. |
| `unit_price_unit` | `text` | yes | Unit basis for the snapshot unit price. |
| `promotion_type` | `text` | yes | Snapshot. |
| `promotion_conditions_text` | `text` | yes | Snapshot of conditions actually displayed. |
| `promotion_details` | `jsonb` | yes | Full structured snapshot of promotion fields (discount, thresholds, valid dates, status, source wording) as displayed. |
| `valid_from` | `timestamptz` | yes | Snapshot. |
| `valid_until` | `timestamptz` | yes | Snapshot. |
| `observed_at` | `timestamptz` | yes | Catalog observation timestamp used. |
| `data_as_of` | `timestamptz` | yes | Freshness timestamp of the source data used. |
| `created_at` | `timestamptz` | no | `DEFAULT now()`. |

Indexes: `(collection_id)`, `(canonical_product_id)`, `(retailer_listing_id)`, `(promotion_id)`. Optional dedupe constraint: unique `(collection_id, retailer_listing_id, promotion_id)` is awkward because nullable `promotion_id` allows duplicates; enforce dedupe in generation logic. Consider `UNIQUE NULLS NOT DISTINCT (collection_id, retailer_listing_id, promotion_id)` on PostgreSQL 15+ if dedupe is required (verify Neon version).

### 4.6 Grocery lists

#### `grocery_lists`

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `user_id` | user id type | no | FK → `user.id` ON DELETE CASCADE; indexed. |
| `name` | `text` | no | `CHECK (length(trim(name)) > 0)`; default e.g. `'My Grocery List'`. |
| `is_default` | `boolean` | no | `DEFAULT false`; partial unique index `(user_id) WHERE is_default` ensures at most one default list. |
| `archived_at` | `timestamptz` | yes | Optional soft archive; NULL = active. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

Multiple active lists per user are allowed. When creating the first list, set it as default in the same transaction.

#### `grocery_list_items`

| Column | Type | Null | Key / constraint |
| --- | --- | --- | --- |
| `id` | `uuid` | no | PK. |
| `list_id` | `uuid` | no | FK → `grocery_lists.id` ON DELETE CASCADE; indexed. |
| `canonical_product_id` | `uuid` | yes | FK → `canonical_products.id` ON DELETE SET NULL; optional link when item came from a canonical product. |
| `preferred_retailer_id` | `uuid` | yes | FK → `retailers.id` ON DELETE SET NULL; optional store preference for price estimate. |
| `name` | `text` | no | Display/freeform item name; `CHECK (length(trim(name)) > 0)`. |
| `normalized_name` | `text` | yes | Trim/lower/whitespace-collapsed name for matching and duplicate hints. |
| `category_id` | `uuid` | yes | FK → `categories.id` ON DELETE SET NULL. |
| `quantity` | `numeric(10,3)` | no | `DEFAULT 1`, `CHECK (quantity > 0)`. |
| `unit` | `text` | yes | Controlled unit vocabulary; nullable for freeform items. |
| `checked` | `boolean` | no | `DEFAULT false`. |
| `notes` | `text` | yes | Optional. |
| `sort_order` | `integer` | no | `DEFAULT 0`; allows stable custom ordering without fractional floats. |
| `created_at`, `updated_at` | `timestamptz` | no | As above. |

Indexes: `(list_id, checked)`, `(list_id, category_id)`, `(canonical_product_id)`. Do not store a stale estimated price on the item; compute estimates at read time from current catalog, or copy an estimate only into exports/snapshots when explicitly generated. Ownership is enforced by first loading the list with `user_id = session user` and never accepting `list_id`/`item_id` ownership from the client.

---

## 5. Relationships

Core relationship map:

```text
user 1───0..1 user_profiles
user 1───* user_selected_retailers *───1 retailers
user 1───* user_selected_categories *───1 categories
user 1───* session / account / verification (verification is not user-scoped)
user 1───* deal_generation_requests
user 1───* generated_collections
user 1───* grocery_lists
grocery_lists 1───* grocery_list_items

retailers 1───* retailer_listings
canonical_products 1───* retailer_listings (only confirmed matches; nullable)
canonical_products 1───* product_match_candidates
retailer_listings 1───* product_match_candidates
retailer_listings 1───* price_observations
retailer_listings 1───* promotions
catalog_collection_runs 1───* price_observations / promotions

deal_generation_requests 1───* deal_generation_request_retailers
retailers 1───* deal_generation_request_retailers
catalog_collection_runs 1───* deal_generation_request_retailers (many requests can share one run)
deal_generation_requests 1───0..1 generated_collections
generated_collections 1───* generated_collection_items
generated_collection_items *───1 retailers (required)
generated_collection_items *───0..1 canonical_products / retailer_listings / promotions (traceability, SET NULL)
```

Cardinality and ownership notes:

- A canonical product may have many retailer listings; a listing has at most one **confirmed** canonical product. Many listings can be unmatched or candidate-only. Price comparison joins only listings with `match_status = 'confirmed'`.
- A listing can have many price observations and promotions over time. Only the latest current observation/promotion (by observation time and validity) is shown as current; older rows remain as history.
- A shared catalog collection run belongs to one retailer. Many user generation requests can reference the same shared run through `deal_generation_request_retailers.collection_run_id`.
- A generated collection belongs to one user and is tied to one generation request; its items belong to that collection. Items keep nullable catalog FKs for tracing but all display-critical data is copied so catalog updates/deletes do not change historical collections.
- Lists/items are user-private and are not linked to shared catalog rows except through optional catalog product/retailer references.

---

## 6. Recommended indexes and unique constraints (summary)

| Table | Constraint / index | Purpose |
| --- | --- | --- |
| `user` | `UNIQUE (email)`, `UNIQUE (username)`, `CHECK (username IS NULL OR username = lower(username))` | Auth identity integrity; Better Auth lookups. |
| `session` | `UNIQUE (token)`, index `(user_id)`, index `(expires_at)` | Session lookup and housekeeping. |
| `account` | `UNIQUE (provider_id, account_id)` (verify against Better Auth), index `(user_id)` | One provider identity per user provider. |
| `verification` | index `(identifier)`, index `(expires_at)` | OTP/reset lookup and cleanup. |
| `user_profiles` | PK `(user_id)`, partial unique `lower(contact_email)` where not null | One profile; unique optional contact email. |
| `user_selected_retailers` | PK `(user_id, retailer_id)`, index `(retailer_id)` | Preference joins. |
| `user_selected_categories` | PK `(user_id, category_id)`, index `(category_id)` | Preference joins. |
| `retailers` | `UNIQUE (slug)` | Stable retailer identifiers. |
| `categories` | `UNIQUE (slug)` | Stable category identifiers. |
| `canonical_products` | index `(category_id)`, optional trigram index on `search_text` | Lookup/search. |
| `retailer_listings` | `UNIQUE (retailer_id, source_key)`, optional partial unique `(retailer_id, external_id)`, indexes `(retailer_id, canonical_product_id)`, `(canonical_product_id)`, `(retailer_id, is_active, category_id)` | Deterministic listing upserts and comparison joins. |
| `product_match_candidates` | `UNIQUE (listing_id, canonical_product_id)`, indexes `(canonical_product_id)`, `(status)` | Candidate resolution without duplicate pairs. |
| `catalog_collection_runs` | **partial unique `(retailer_id) WHERE status IN ('queued','running')`**, index `(retailer_id, finished_at DESC)`, index `(status, lease_expires_at)`, unique `idempotency_key` where not null | Duplicate-job prevention, freshness, lease recovery. |
| `price_observations` | `UNIQUE (collection_run_id, listing_id)`, index `(listing_id, observed_at DESC)`, index `(collection_run_id)` | Append-only idempotent history and current-price lookup. |
| `promotions` | `UNIQUE (collection_run_id, listing_id, fingerprint)`, indexes `(listing_id, valid_until, status)`, `(listing_id, observed_at DESC)`, `(status, valid_until)` | Idempotent current-deal queries and expiry. |
| `deal_generation_requests` | indexes `(user_id, requested_at DESC)`, `(status)`, partial unique `idempotency_key` where not null | User history and queued-work queries. |
| `deal_generation_request_retailers` | PK `(request_id, retailer_id)`, index `(catalog_collection_run_id)` | Per-retailer status and shared-run fan-in. |
| `generated_collections` | `UNIQUE (request_id)`, index `(user_id, generated_at DESC)` | Saved collection ownership/history. |
| `generated_collection_items` | indexes `(collection_id)`, `(canonical_product_id)`, `(retailer_listing_id)`, `(promotion_id)` | Collection reads and traceability. |
| `grocery_lists` | index `(user_id, archived_at)`, partial unique `(user_id) WHERE is_default` | Multiple lists, one default. |
| `grocery_list_items` | indexes `(list_id, checked)`, `(list_id, category_id)`, `(canonical_product_id)` | List reads and grouping. |

Foreign-key delete rules:

- `ON DELETE CASCADE`: auth `session`/`account` from `user`; app user-owned rows (`user_profiles`, preferences, generation requests, generated collections, grocery lists/items) from `user`; item rows from their parent collection/list. User deletion removes private data.
- `ON DELETE SET NULL`: optional traceability FKs from snapshots/items to catalog rows (`canonical_product_id`, `listing_id`, `promotion_id`, `requested_by_user_id`) so shared catalog cleanup never deletes user history unexpectedly.
- `ON DELETE RESTRICT`: catalog-run FKs from observations/promotions and generation-request-retailer retailer FKs, and generated collection request FK; prevents deleting provenance while dependent rows exist. If retention needs to delete old runs, first archive or delete/rewrite dependent history under a defined policy.

---

## 7. Important workflows supported by this schema

### 7.1 Registration and login (username/password, optional email)

1. User submits username, password, optional email.
2. App validates username/password policy, normalizes username to lowercase, checks uniqueness.
3. If email is omitted, app generates a unique placeholder email under `.invalid` (details in §8) so Better Auth's required `email` field stays valid. If email is supplied, normalize to lowercase and store through Better Auth.
4. Better Auth creates `user` + credential `account` (hashed password) and session; app creates `user_profiles` and optional default preference rows in the same logical onboarding step (application transaction where supported, or idempotent follow-up).
5. Login by username uses Better Auth username plugin; login by email remains possible for users who provided one. Session rows support server-side validation and logout/revocation.

### 7.2 Generate My Deals

1. Server derives `user_id` from verified Better Auth session.
2. Insert `deal_generation_requests` with `status='queued'` and a bounded `preferences_snapshot` of selected retailers/categories/settings. For each selected retailer, insert a `deal_generation_request_retailers` row with `status='pending'`.
3. For each retailer, server checks freshness using latest `catalog_collection_runs` (`succeeded`/`partial`, finished within `retailers.catalog_fresh_for_minutes`):
   - **Fresh:** set request-retailer status `using_fresh_catalog` and `data_as_of` to the fresh catalog timestamp.
   - **Missing/stale:** find an existing active shared run (`status IN ('queued','running')`) for the retailer. If one exists, link `catalog_collection_run_id` and set `waiting_for_collection`. If none, create a new `catalog_collection_runs` row with `status='queued'` and emit an Inngest event using a deterministic event ID derived from the run ID. On unique-index conflict (race), re-select the active run and link it rather than creating another.
4. Inngest workflow orchestrates: claim/execute collection (step-based, retry-safe), update run/listing/price/promotion rows, emit completion signal, then continue waiting generation requests. Generation requests waiting on a run are discovered via `deal_generation_request_retailers.catalog_collection_run_id` or completed via `step.waitForEvent` keyed by run ID; implement whichever is simpler, but both are supported by the schema.
5. After each retailer resolves, update request-retailer status. A retailer failure marks that row `failed`/`unavailable`; other retailers continue.
6. When all retailers resolve, request status becomes `completed` if all requested retailers contributed usable fresh data, `partial` if at least one succeeded and at least one failed/stale, or `failed` if none succeeded (or user cancels).
7. Build `generated_collections` and `generated_collection_items` in one transaction. Items copy displayed price/promotion/conditions/size/freshness fields. Only confirmed matches and usable data are included; warnings record unavailable retailers. Collection status `partial` when applicable.

### 7.3 Shared catalog collection

1. Claim run: update `queued → running` only if `status='queued'` (or reclaim a `running` row only after `lease_expires_at` under an explicit recovery policy), set `started_at`, `heartbeat_at`, `lease_expires_at`.
2. Fetch retailer catalog via approved adapter; each Inngest `step.run` is idempotent.
3. Upsert listings by `(retailer_id, source_key)`; append `price_observations` and new `promotions` rows with `collection_run_id`.
4. Normalize/validate conservatively; rejection never creates fabricated prices. Mark missing listings unverified/stale via `last_seen_at`/status instead of deleting valid prior data.
5. Record counts/status (`succeeded`, `partial`, `failed`), `finished_at`, `error_summary`/bounded `error_details`. Prior catalog data remains intact on failure; freshness checks prevent stale data being presented as current.
6. Release active slot by terminal status, allowing the next on-demand run.
7. A separate lightweight reaper (Inngest cron can be deferred until approved; until then a manual/administrative call or collection-start check) can mark lease-expired `running` runs `timed_out` by checking `(status='running' AND lease_expires_at < now())`. Even without a cron, a new request encountering an expired lease must not deadlock; design the claim/reclaim logic explicitly.

### 7.4 Browse/search/filter/sort weekly deals

Query current deals by joining active listings, latest price observations, and current promotions for fresh retailers:

- A listing is current if `is_active`, has a recent observation, and its retailer’s latest successful/partial run is within freshness TTL.
- A promotion is currently valid if `status='active'`, `(valid_from IS NULL OR valid_from <= now())`, and `(valid_until IS NULL OR valid_until > now())`; expired rows remain historical.
- Filters search `retailer_listings.title/brand`/canonical name; category uses mapped `category_id`; sort uses effective price, discount derivation, expiration; results include full `conditions_text` and dates. Never show missing data as zero or “verified”.

### 7.5 Price comparison

- Compare only listings with `canonical_product_id IS NOT NULL AND match_status='confirmed'`.
- Group by canonical product; candidate/unmatched listings are excluded from confirmed equivalence.
- Unit price computed only when `size_reliable` is true and units convert within the same dimension; multi-buy/BOGO conditions are displayed alongside price and not silently converted into a normal unit price.
- Lowest price is the lowest verified effective price among eligible listings; preserve promotion conditions and freshness timestamps so users understand why a price is shown.

### 7.6 Grocery lists and estimates

- CRUD via server endpoints; list ownership checked from session user; items cascade with list.
- Estimated item price from catalog matches (confirmed canonical product and/or normalized name lookup) at read time; no estimate if data absent/stale/unmatched.
- Multiple lists supported; partial unique index preserves one default list for the single-list initial UI.

### 7.7 Exports and account deletion

- Exports read saved collections/lists on the server (or render dedicated print layouts client-side from fetched private data); no schema-specific export table is needed initially.
- Account deletion: delete `user` row in a transaction; cascades sessions/accounts, profile/preferences, requests (and request-retailer rows), generated collections/items, lists/items. Catalog rows remain; `requested_by_user_id` becomes NULL, matching audit history without retaining private content.

---

## 8. Better Auth compatibility review

### Verified Better Auth behavior (from official docs/source, late 2026)

- **Core `user.email` is required and unique.** Better Auth's documentation states email is required for all users regardless of authentication method. The core user schema declares `email` as a non-null string (lowercased) and the default schema adds a unique constraint.
- **Username plugin is the supported way to add username login.** It adds `username` (normalized lowercase, unique) and optional `displayUsername` to `user`, plus `signIn.username` and related endpoints. However `signUp.email` still requires `email`; the docs explicitly mark email as required in the sign-up body.
- **Testing/observing current releases:** a recent/future option `username({ requireUsername: true })` is being added to make username required for email sign-up; the DB column remains nullable in generated schema because other auth methods can create users without a username. The existing issue requesting optional email (`getTempEmail` opt-in) is open; truly nullable/non-unique email is planned for Better Auth v2, not the current v1 core schema.
- **Drizzle support is first-class**, via the Drizzle adapter and `npx auth@latest generate` (adapter/provider `pg`). Better Auth can generate the schema for `user`, `session`, `account`, `verification` plus plugin fields; it also supports `schemaName` and UUID ID generation via config. The exact generated column types/fields should be pinned to the installed version and reviewed in the migration PR.

### Impact on this design

**Do not assume optional-email registration works out of the box.** Recommended options:

1. **Recommended for current Better Auth v1:** keep Better Auth's `user.email NOT NULL UNIQUE`; when a user omits email, synthesize a unique, non-deliverable placeholder such as `<user-uuid>@users.grocerybunny.invalid` (the `.invalid` TLD is reserved by RFC 2606/6761). Store real optional email in `user_profiles.contact_email` (lowercased, nullable, unique when present). Set `emailVerified=false` for placeholders; block password-reset/email-verification sends to placeholders. This avoids fighting Better Auth's core schema and remains compatible with future upgrades.
2. **Alternative — custom nullable email:** manually relax `user.email` to nullable/non-unique and add custom sign-up logic/plugin. Risk: deviates from Better Auth's generated schema, may break built-in endpoints that assume email strings, and will need rework. Not recommended unless you are prepared to own that customization.
3. **Alternative — require email:** contradicts the stated requirement; not acceptable unless requirement changes.

Consequences to confirm with the owner:

- Placeholder-email accounts cannot use Better Auth's email-based password reset unless an email is later added. Decide whether username/password accounts without email get no self-service reset, an admin-assisted reset, or are prompted to add email for recovery.
- If a user later adds/changes a real email, update Better Auth's auth email and `user_profiles.contact_email` consistently; verification flow is deferred, so only store the optional verified timestamp now.
- Better Auth's `account` table stores credential password hashes in `password`; never expose this table to clients or logs.
- Configure Better Auth cookies with secure production settings on Vercel (HTTPS, `SameSite`, appropriate domain/path) and mount auth under same-origin `/api/auth/*`; do not use wildcard CORS with credentials. Sessions are database-backed in `session`; no extra JWT table is needed for initial username/password auth.
- Email delivery is deferred: the schema only accommodates `contact_email`/`contact_email_verified_at`; do not add newsletter/subscription tables until the optional milestone is approved.

### Drizzle/Neon/Vercel/Inngest compatibility notes

| Choice | Compatibility / risk | Recommendation |
| --- | --- | --- |
| **Drizzle ORM** | Works with Better Auth, Neon, and Inngest. Drizzle Kit migrations support generated SQL. Neon has HTTP and WebSocket drivers; HTTP is convenient for simple queries but **does not support interactive transactions/session state** that some auth/job flows or atomic multi-step operations may need. | Use Drizzle with a server-side pooled connection (WebSocket/Node Postgres via Neon pooler) for runtime; direct connection for migrations. Verify the chosen driver supports transactions before implementing claim/generation transactions. Generate SQL migrations and run `drizzle-kit migrate`; do not `push` shared databases. Pin versions. |
| **Neon PostgreSQL** | Pooled connection required for serverless; serverless functions can exhaust connections if creating clients per request carelessly. Branching is useful for testing migrations. | Runtime uses pooled `DATABASE_URL`; migrations use `DIRECT_URL` (or equivalent direct connection). Set sensible pool limits/caching; no DB credentials in Vite client env. Test migrations on a Neon branch first. |
| **Better Auth** | Database sessions + username plugin are compatible. Optional email is the main customization caveat. Better Auth handlers need Node runtime and cookie support on Vercel. | Mount a Vercel Node function catch-all route for Better Auth; keep adapter/config server-only; generate schema with pinned CLI; add auth rate limiting and CSRF/origin settings. |
| **Vercel** | Node.js functions are short-lived; long scraping cannot run reliably inside one HTTP request. API + Vercel functions + Inngest is compatible. | Use Vercel functions for request/response and auth; hand long work to Inngest. Keep server functions Node runtime (not Edge) if using Node DB drivers/Better Auth crypto. Use pooled Neon connections. |
| **Inngest** | Durable steps/retries suit collection and generation workflows. Event delivery is at-least-once, so functions must be idempotent. Inngest cannot replace database uniqueness/claiming for correctness under concurrency. | Serve `/api/inngest` from a Vercel function with signing verification. Use deterministic event IDs, step-based retries, bounded payloads, and DB unique constraints/lease logic as the source of truth. Store only IDs/status in events, not private data or secrets. Add timeouts/waits for shared collection completion; handle terminal failures so request rows do not remain waiting forever. |
| **React + Vite** | Static SPA on Vercel calling same-origin `/api` Node functions is straightforward. Build-time `VITE_*` values are public. | Never put DATABASE_URL, Better Auth secrets, or Inngest keys in `VITE_*`. Serve API and app on same origin or configure explicit credentialed CORS; SPA cannot enforce database authorization. |

---

## 9. Security, integrity, scalability, and retention concerns

### Security

- **Ownership:** derive user ID from Better Auth session in server functions; never trust `user_id`, `list_id`, `collection_id`, or `request_id` ownership from request bodies. Every user-owned query/mutation must scope by session user (including list items through list ownership, collection items through collection ownership, request-retailer rows through request ownership).
- **RLS:** optional defense-in-depth only. If enabled, runtime must connect as a non-bypass role and set transaction-local user context; Neon pooled connections make this easy to get wrong. Do not rely on RLS while also using an owner/service-role connection that bypasses it. Start with strict server-layer authorization plus tests and least-privilege DB roles.
- **Better Auth secrets/config:** `BETTER_AUTH_SECRET`, DB URLs, Inngest keys, retailer credentials stay server-side. Use Vercel environment variables per environment, never commit `.env`. Restrict DB roles: runtime role DML only, migration role separate, no production migration from app runtime.
- **Input validation:** validate usernames, emails, preference snapshots, quantities, category/retailer IDs, search filters, and feed URLs server-side (zod or equivalent). Use parameterized Drizzle queries; never interpolate SQL. Bound `preferences_snapshot`, `warnings`, and `error_details` JSONB sizes.
- **Session/verification data:** never log Better Auth tokens/cookies, `verification.value`, or `account.password`. Clean up expired sessions and verification rows. Use secure cookies and CSRF/origin checks appropriate to Vercel.
- **Catalog ingestion:** validate/normalize all retailer data; reject suspicious prices; never fabricate missing fields. Collection fetch code must follow SSRF-safe practices (HTTPS, DNS/IP validation, redirect revalidation, timeout, response size limits) even though that is outside the DB schema; failed collection must never overwrite valid catalog history or mark it current.
- **Inngest:** verify request signatures; events may be retried/duplicated; do not include secrets or user PII in event payloads; rate-limit user-initiated generation requests per account.
- **No admin surface initially:** any future admin UI must add explicit roles/authorization; not included now.

### Integrity

- Database constraints enforce non-negative prices, valid statuses, non-null keys, uniqueness (email/username/listing identity/active run/observation per run), and FK ownership links where practical.
- Product matching uncertainty is represented explicitly: candidates cannot become equivalent until confirmed; comparisons require `match_status='confirmed'`. The repository must perform status transitions transactionally.
- Price/promotion history is append-only by convention/repository; consider a DB rule/trigger or restricted permissions if accidental `UPDATE` of price/condition columns is a real risk. Status/last_seen/superseded updates are allowed.
- Saved collections duplicate display fields; this is intentional denormalization to preserve history. Validate snapshot consistency when generating; add tests that mutate catalog and confirm old collection renders unchanged.
- Freshness: stale/failed data remains queryable for provenance but must not be presented as current. Define freshness at read/generation time from latest successful/partial run + `catalog_fresh_for_minutes`; do not add a global mutable `is_fresh` boolean that can go stale.
- Partial runs: decide whether `partial` counts as fresh and for how long; expose warnings and per-retailer `data_as_of`. Missing retailer data must not be fabricated or silently replaced by sample data in production.

### Scalability

- Append-only `price_observations`/`promotions` will grow; indexes above target current-deal and history queries. Revisit BRIN/partitioning or retention archiving when volume justifies it (e.g., millions of observations). Avoid premature partitioning now.
- Use `LIMIT`/pagination for search and history; do not load all deals in one query at scale. Add trigram/full-text index for product search only if needed by measured performance.
- Neon serverless: use pooled runtime connection, keep transactions short (especially in Inngest steps), avoid long-held locks during network fetches. Claim run/lease before external I/O; do not hold a DB transaction open while scraping.
- Inngest concurrency: configure per-retailer concurrency keyed by retailer ID in addition to DB partial unique index; database remains correctness guard. Chunk/batch upserts.
- `generated_collections` can grow with user count; index `(user_id, generated_at DESC)` and permit deletion/archiving. Grocery lists lightweight.

### Retention and privacy

- **Suggested initial policy (requires owner approval):**
  - User deletion cascades all private data as described; shared catalog unowned rows remain; `requested_by_user_id` anonymized via SET NULL.
  - Sessions/verification: purge expired rows periodically (Better Auth may handle sessions; add cleanup if needed).
  - `catalog_collection_runs`: retain 90–180 days for diagnostics; failed/partial runs may need longer audit; deleting runs with observations/promotions requires archiving or changing FKs first.
  - `price_observations`/`promotions`: retain history for at least a defined window (e.g., 12–24 months) to support price history and debugging; old data can be archived/partitioned later. Never delete rows referenced by saved collection snapshots (snapshots already copy values, so retention can be independent).
  - `generated_collections`/grocery lists: retain until user deletes them or account deletion; provide delete endpoints. Consider limits on number/size per user (quota) to prevent abuse.
  - Error details/logs: scrub secrets/PII; bound payload sizes.
- Privacy: `session.ip_address`/`user_agent` are personal data; limit access/retention. `contact_email` optional and private. Exports should be generated on demand and not retained on servers longer than necessary.

---

## 10. Disagreements with current assumptions / alternatives

1. **Better Auth optional email assumption:** `AGENTS.md` asks for optional email, but current Better Auth v1 treats email as required/unique and username signup still expects an email. Recommendation: keep Better Auth unchanged and use reserved `.invalid` placeholders + `user_profiles.contact_email` for real optional email; confirm password-reset behavior for placeholder accounts. If the owner wants truly nullable email now, that is a custom-schema/plugin effort with upgrade risk — needs explicit approval.
2. **Drizzle ORM “proposed standard”:** I agree with Drizzle for this stack, but recommend treating Better Auth-generated schema as reviewed, pinned migrations and using `generate`/`migrate` workflow rather than `push`. Ensure driver/transaction capability is validated before writing claim/generation transactions.
3. **Retailer-level vs store-location data:** `AGENTS.md` mentions retailers, while old Base44 data had `location_id`. Recommendation: start retailer-level; add `retailer_locations` + `location_id` FKs if weekly-ad prices vary by physical store. Deciding late would affect listing identity, observations, and user generation; resolve before implementation.
4. **No scheduled scraping:** schema keeps `catalog_collection_runs.trigger` restricted to `on_demand` initially and includes lease/heartbeat fields because stale running jobs can occur even with on-demand jobs. Do not add cron/scheduled workflow until approved. A lease reaper can be run opportunistically on new requests/admin action; if later scheduled, no schema redesign needed.
5. **JSONB vs fully relational:** I recommend explicit columns for prices/promotion conditions preconditions and JSONB only for bounded snapshots/diagnostics. If reporting on arbitrary conditions becomes important, normalize condition rules later rather than making JSONB the only representation.
6. **Raw data retention:** storing raw retailer payloads in DB is not recommended initially. If debugging requires it, use object storage + ref column, not large JSONB in hot tables.
7. **Admin features:** not included; `User.role`/admin from Base44 is intentionally not ported. Any admin UI requires a separate approved design.
8. **Email delivery schema:** only optional contact email + verification timestamp are included now; no newsletter/subscription tables. Weekly email milestone may need opt-in/preferences tables later, but premature design is out of scope.

---

## 11. Proposed initial migration sequence

Each step is a separate, reviewable Drizzle migration; apply to a Neon branch first, never production without owner approval.

1. **Baseline/conventions:** confirm target PostgreSQL/Neon version and extensions (UUID generation built-in; optional `pg_trgm` later). Optionally add `updated_at` trigger helper. Configure Drizzle Kit (`dialect: postgresql`, schema path, migration output, `direct` connection URL for migrations).
2. **Better Auth schema:** configure Better Auth with username plugin, UUID IDs, Drizzle adapter, email/password enabled; generate/review SQL for `user`, `session`, `account`, `verification` and username/display fields plus constraints/indexes. Verify FK column types (`uuid` vs `text`) against app UUID choice before proceeding.
3. **Reference/identity extension:** create `retailers`, `categories`, seed the four retailers and ten categories; create `user_profiles`, `user_selected_retailers`, `user_selected_categories` with FKs to Better Auth `user`, `retailers`, `categories`.
4. **Catalog identity:** create `canonical_products`, `retailer_listings`, `product_match_candidates` with all unique constraints/checks/indexes (including listing match-status/canonical consistency checks).
5. **Collection runs:** create `catalog_collection_runs`, including the partial unique active-run index `(retailer_id) WHERE status IN ('queued','running')`, lease/heartbeat fields, and indexes for freshness/reaping.
6. **Price and promotion history:** create `price_observations` and `promotions` with FKs, append-only intent, unique run constraints, and current-deal/expiry indexes.
7. **Generation workflow:** create `deal_generation_requests`, `deal_generation_request_retailers`, `generated_collections`, `generated_collection_items` with ownership FKs, snapshot columns, and indexes.
8. **Grocery lists:** create `grocery_lists`, `grocery_list_items` with ownership FKs, partial unique default-list index, item indexes/checks.
9. **Verification/seed tests on Neon branch:** insert seed retailers/categories, create two test users, exercise registration with and without email placeholder, run a simulated collection run, create requests/collections, create two lists, verify ownership queries and cascade deletes. Run migration up/down test on branch; do not connect to production. Later, add application tests for uniqueness/concurrency/ownership; no database tests exist in repo today.

Migration order rationale: auth/reference first because app FKs depend on `user`, `retailers`, `categories`; catalog runs before observations/promotions because provenance FKs reference runs; collection run tables before generation request-link table; collections/items after both requests and catalog tables; lists independent.

---

## 12. Decisions requiring owner approval before implementation

1. **Optional email strategy:** approve `.invalid` placeholder + `contact_email` (recommended) vs custom nullable Better Auth schema. Also choose password-reset behavior for users without real email.
2. **Retailer-level vs location-level catalog:** confirm whether physical-store/location pricing is needed in the initial version; if yes, approve `retailer_locations` and location columns before migration 1.
3. **ID strategy:** UUIDv4 (`gen_random_uuid()`) vs UUIDv7/time-ordered; confirm Better Auth UUID generation compatibility and resulting FK types. Confirm schema placement (`public` vs dedicated `auth` schema) and table/column naming expectations.
4. **Freshness policy:** confirm TTL values per retailer, whether `partial` runs count as fresh, and how stale/unverified data is displayed and excluded from generation/comparison.
5. **Canonical matching policy:** who/what may confirm matches, confidence thresholds, manual override workflow, and whether candidate/rejected history must be retained indefinitely.
6. **Promotion condition taxonomy:** approve `promotion_type` set and structured condition columns; confirm whether extra source-specific data can live in bounded JSONB and whether raw text must always be retained in `conditions_text`.
7. **Price/currency/unit scope:** confirm USD-only launch and controlled unit vocabulary; decide whether unit-price calculation/display is always derived at read time and only when `size_reliable=true`.
8. **Snapshot lifecycle:** confirm that generated collections are immutable snapshots (cannot be regenerated in place), how retries/replacements relate to `request_id UNIQUE`, and whether collections can be renamed/deleted by users.
9. **Retention/deletion:** approve account deletion cascade behavior and retention windows for collection runs, observations/promotions, sessions/verification, and error diagnostics; confirm any legal/privacy requirements.
10. **Authorization architecture:** confirm application-layer ownership checks as primary (with optional RLS later); decide whether RLS is required in the initial milestone and whether a separate least-privilege DB role is available for it.
11. **Job orchestration details:** approve Inngest event/wait design, lease duration/heartbeat interval, concurrency keys per retailer, retry/backoff policy, and the opportunistic lease-reaper behavior (since scheduled jobs are deferred).
12. **Inngest/Vercel/Neon operational choices:** confirm Node runtime, pooled vs direct connection wiring, Drizzle driver choice supporting transactions, and whether Inngest endpoint/routing is set up in the same milestone.
13. **Email-milestone accommodation:** approve including optional `contact_email` + `contact_email_verified_at` now; confirm no newsletter/subscription tables yet.
14. **Admin/operational tooling:** confirm no admin UI/roles in initial schema; if manual collection triggering is needed before UI exists, define an internal server-only mechanism explicitly.
15. **Retailer data sourcing:** outside schema but blocking implementation: confirm approved compliant sources/adapters for the four retailers and whether on-demand collection is realistically feasible without scheduled scraping; the schema assumes on-demand shared runs only.

---

## 13. Suggested immediate next step

Owner review of the above decisions, especially optional-email strategy, location scope, freshness policy, and retention. After approval, implement Drizzle config + migration 1–2 (auth/reference tables) behind review; do not apply to production until the full migration sequence has been tested on a Neon branch and the API/ownership tests are in place.

