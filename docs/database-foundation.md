# Grocery Bunny — Database Foundation Implementation Notes

> **Product-scope status note:** This document records the earlier implemented database/auth foundation, including a public registration flow and per-user ownership model. Those implementation details remain historical until later approved code and schema work changes them. The confirmed V1 product model is one private shared household account with one shared login, no public registration, and shared household preferences, locations, collections, and lists. See `AGENTS.md`, `docs/product-requirements.md`, and `docs/architecture/owner-design-decisions.md` (OD-16).
>
> **Retention gap note:** Existing `generated_collection_items` snapshot columns store retailer-derived prices and promotion details with no 7-day flyer or 30-day extracted-data cleanup. The current schema therefore does not yet enforce the owner retention schedule in OD-20. A future approved schema/cleanup change must remove or redact retailer-derived snapshot fields after the applicable limit while preserving permitted household state. No implementation change is made by this document edit.

This document records the implemented database/auth foundation and the places where it refines the approved architecture review (`docs/database-architecture-review.md`). No production database, deployment, or live Neon branch was touched.

## Dependencies added

| Package | Version | Purpose |
| --- | --- | --- |
| `better-auth` | `1.7.32` | Authentication (username/password + username plugin). |
| `@better-auth/drizzle-adapter` | `1.7.32` | Better Auth → Drizzle ORM adapter. |
| `drizzle-orm` | `0.45.4` | Schema/query layer. |
| `pg` | `8.23.1` | PostgreSQL driver for Neon pooled/direct connections; supports interactive transactions. |
| `drizzle-kit` (dev) | `0.31.11` | Migration generation/configuration. |
| `@electric-sql/pglite` (dev) | `0.6.4` | In-process PostgreSQL for tests; no live database required. |

## Runtime connection and transactions

- Runtime uses `DATABASE_URL` (Neon **pooled** connection) through `pg.Pool` and `drizzle-orm/node-postgres`.
- Migrations/seeding use `DATABASE_URL_DIRECT` (Neon **direct**, non-pooled connection).
- `pg.Pool` + Drizzle supports interactive transactions (`db.transaction(...)`), which Better Auth and the future collection/generation workflows require. Neon's pooled endpoint is transaction-mode, so avoid session-scoped features that outlive a transaction.
- The pool is lazily created and cached on `globalThis` so warm Vercel invocations reuse connections.
- No database credentials belong in Vite client env (`VITE_*`).

## Schema and migrations

`src/db/schema/` defines 21 tables:

- Auth: `user`, `session`, `account`, `verification`
- Reference/profile/preferences: `retailers`, `categories`, `user_profiles`, `user_selected_retailers`, `user_selected_categories`
- Catalog/matching: `canonical_products`, `retailer_listings`, `product_match_candidates`
- Collection history: `catalog_collection_runs`, `price_observations`, `promotions`
- Generation: `deal_generation_requests`, `deal_generation_request_retailers`, `generated_collections`, `generated_collection_items`
- Lists: `grocery_lists`, `grocery_list_items`

Migration sequence (`drizzle/`):

1. `0000_auth.sql` — Better Auth tables and username-plugin fields.
2. `0001_reference_and_preferences.sql` — retailers, categories, profiles, user preferences, plus initial seed inserts.
3. `0002_catalog.sql` — canonical products, retailer listings, match candidates.
4. `0003_collection_runs.sql` — shared catalog collection runs.
5. `0004_price_and_promotions.sql` — append-only price observations and promotions.
6. `0005_deal_generation.sql` - generation requests, per-retailer outcomes, saved collection snapshot tables (snapshot field immutability is an application convention; see below).
7. `0006_grocery_lists.sql` — grocery lists and items.
8. `0007_hardening.sql` — registration profile trigger, collection-run lease invariant, composite collection/request ownership FK, canonical-product delete restrict, and history-guard triggers for price observations and promotion terms.
9. `0008_placeholder_domain_trailing_dot.sql` — clears any stored contact emails with a trailing-dot form of the reserved placeholder domain, tightens the `user_profiles` check constraint, and updates the user-insert profile trigger to treat trailing-dot reserved-domain emails as placeholders.

### Apply to a local database or a Neon development branch

Create `.env` from `.env.example` and set `DATABASE_URL`, `DATABASE_URL_DIRECT`, `BETTER_AUTH_SECRET`, and `BETTER_AUTH_URL` for the target database/branch.

```bash
npx drizzle-kit generate       # review new diff when schema changes
npm run db:migrate             # applies drizzle/ migrations over DATABASE_URL_DIRECT
npm run db:seed                # idempotently re-seeds retailers/categories
```

For a Neon development branch, point `DATABASE_URL` at the branch's pooled host and `DATABASE_URL_DIRECT` at the branch's direct host. Do not run against production without explicit owner approval.

## Optional-email registration

Better Auth v1 requires a unique, non-null `user.email` even with the username plugin. The implementation keeps that requirement and adds a server-side registration flow:

1. `registerUser(auth, db, input)` generates a user UUID first (`randomUUID()`).
2. If a real email is supplied, it is trimmed/lowercased and validated; it becomes both Better Auth's email and `user_profiles.contact_email`.
3. If no email is supplied, Better Auth's `user.email` is set to the deterministic placeholder `user-{userUUID}@users.grocerybunny.invalid`, while `user_profiles.contact_email` stays `NULL`.
4. An `AsyncLocalStorage` registration context carries the pre-generated UUID and chosen email into Better Auth's `user.create.before` hook. The hook sets the user `id` to that UUID and fails closed if registration bypasses `registerUser()`.
5. The Better Auth Drizzle adapter is configured with `transaction: true`. Better Auth's sign-up flow writes the user, credential account, and session inside one database transaction.
6. An `AFTER INSERT` trigger on `user` creates the matching `user_profiles` row inside that same transaction (deriving `contact_email` from a real email or leaving it `NULL` for placeholder addresses). If user, account, session, or profile creation fails, the whole transaction rolls back with no partial rows and no compensating-delete path.
7. `registerUser` reads the committed profile back after sign-up; a missing profile is an invariant violation rather than a cleanup case.

Helpers in `src/auth/optional-email.js` reserve the entire `users.grocerybunny.invalid` domain (regardless of local part), including trailing-dot variants such as `x@users.grocerybunny.invalid.`. They reject reserved-domain addresses as contact emails (`normalizeContactEmail`), block delivery to them (`assertDeliverableEmail`), and ensure `publicContactEmail` never exposes them. The `user_profiles` check constraint and user-insert profile trigger enforce the same rule at the database layer. Other email addresses keep their existing behavior; normalization does not strip trailing dots from unrelated domains. No verification/delivery/reset workflow is implemented in this milestone; accounts without a real email cannot use email-based password recovery.

## Deviations and corrections from the architecture review

- **Auth timestamps:** Better Auth's default generated Drizzle schema uses timezone-naive `timestamp`; this implementation uses `timestamptz` everywhere for consistency. Better Auth works with it through the Drizzle adapter.
- **Auth account uniqueness:** added `UNIQUE (provider_id, account_id)` on `account`, matching Better Auth's provider-identity pair.
- **Auth email/username normalization:** added lowercase checks on `user.email` and `user.username`, plus profile checks that `contact_email` is lowercase, looks like an email, and never uses `@users.grocerybunny.invalid`.
- **Request idempotency scope:** `deal_generation_requests.idempotency_key` is unique per user `(user_id, idempotency_key) WHERE idempotency_key IS NOT NULL`, rather than globally unique, so different users cannot collide.
- **Collection → request delete rule:** `generated_collections.request_id` uses `ON DELETE CASCADE` (not `RESTRICT`). On account deletion, PostgreSQL cascades both requests and collections from `user`; `RESTRICT` could block that cascade. Deleting a request should remove its collection, as tested.
- **Collection run lifecycle checks:** terminal runs require `finished_at`, active runs must not have it, and `running` runs must have `started_at`, `heartbeat_at`, and `lease_expires_at` with `heartbeat_at >= started_at` and `lease_expires_at > heartbeat_at`. `trigger` is restricted to `on_demand` for now. `src/db/collection-runs.js` provides transactional primitives to claim queued runs, reclaim only expired leases, and renew active leases; active unexpired leases cannot be reclaimed.
- **Promotion/listing checks:** added status/type/date/amount checks, GTIN digits check, non-negative price checks, and a check that snapshot `unit_price` is only present when `size_reliable = true`.
- **Snapshot dedupe:** no unique constraint was placed on generated collection items across nullable catalog FKs; generation code must avoid duplicate items.
- **Snapshot immutability convention:** `generated_collection_items` snapshot fields are immutable by application convention (no database update trigger), because the traceability FKs (`retailer_listing_id`, `promotion_id`, `canonical_product_id`, `category_id`) legitimately become `NULL` via `ON DELETE SET NULL` during catalog cleanup. After insert, the only permitted database lifecycle operations on a snapshot row are cascade deletion with its owning `generated_collections` row (which itself cascades from request or account deletion) and FK-driven `SET NULL` on traceability columns; catalog changes never overwrite snapshot values. Tests verify snapshot values survive catalog edits/deletions under this convention, without claiming the database rejects direct snapshot-field updates.
- **History protection:** database triggers reject direct `UPDATE`/`DELETE` of `price_observations` rows, reject direct `DELETE` of `promotions`, and reject changes to promotion price/terms fields while permitting lifecycle updates (`status`, `last_seen_at`, `superseded_at`, `updated_at`). FK-cascade cleanup (trigger depth > 1), such as deleting a catalog listing during administrative retention cleanup, remains allowed and does not break saved snapshot traceability. Catalog listings and canonical products are normally deactivated (`is_active = false`) or retained rather than hard-deleted; `retailer_listings.canonical_product_id` now uses `ON DELETE RESTRICT` so a confirmed match cannot be silently nulled into a check-constraint violation.
- **Generation ownership integrity:** `generated_collections` now has a composite foreign key `(request_id, user_id) -> deal_generation_requests (id, user_id)` (backed by a unique index), so a collection cannot reference another user's generation request even if only IDs are supplied.
- **Seeds:** initial retailers/categories are seeded both inside migration `0001` and by the idempotent `npm run db:seed` script.
- **`updated_at` maintenance:** application tables use Drizzle defaults/`$onUpdate`; no database trigger was added. Better Auth maintains its own auth timestamps.
- **No email-verification implementation:** `user_profiles.contact_email_verified_at` exists only as a nullable forward-compatible column.
- **Runtime role separation (recommended, not implemented):** migrations/seeding already use `DATABASE_URL_DIRECT`, while runtime uses `DATABASE_URL`. For least privilege, keep a migration/owner role on the direct connection and use a separate restricted runtime role on the pooled connection. That role should not own tables, should have no `TRUNCATE` privilege, and should not have direct `UPDATE`/`DELETE` on `price_observations` or direct `DELETE` on `promotions` (promotion lifecycle updates still need `UPDATE`). No role grants are added by migrations; create roles and grants separately for the target Neon project.
