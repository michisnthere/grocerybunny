import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  check,
  foreignKey,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  primaryKey,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth.js';
import { categories, retailers } from './reference.js';
import {
  canonicalProducts,
  retailerListings,
} from './catalog.js';
import { catalogCollectionRuns, promotions } from './collections.js';
import { timestamps, timestampTz } from './helpers.js';

export const dealGenerationRequests = pgTable(
  'deal_generation_requests',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    status: text('status').notNull().default('queued'),
    preferencesSnapshot: jsonb('preferences_snapshot')
      .notNull()
      .default(sql`'{}'::jsonb`),
    requestedAt: timestampTz('requested_at').notNull().defaultNow(),
    startedAt: timestampTz('started_at'),
    completedAt: timestampTz('completed_at'),
    errorSummary: text('error_summary'),
    idempotencyKey: text('idempotency_key'),
    ...timestamps(),
  },
  (t) => [
    index('deal_generation_requests_user_requested_idx').on(
      t.userId,
      t.requestedAt,
    ),
    index('deal_generation_requests_status_idx').on(t.status),
    // Target for the composite ownership FK from generated_collections so a
    // collection cannot reference another user's generation request.
    uniqueIndex('deal_generation_requests_id_user_unique').on(
      t.id,
      t.userId,
    ),
    // Idempotency keys are scoped per user so clients of different users
    // cannot collide with each other.
    uniqueIndex('deal_generation_requests_user_idempotency_unique')
      .on(t.userId, t.idempotencyKey)
      .where(sql`${t.idempotencyKey} IS NOT NULL`),
    check(
      'deal_generation_requests_status_valid',
      sql`${t.status} IN ('queued', 'waiting_for_catalog', 'processing', 'completed', 'partial', 'failed', 'cancelled')`,
    ),
    check(
      'deal_generation_requests_terminal_completed_at',
      sql`(
        (${t.status} IN ('completed', 'partial', 'failed', 'cancelled') AND ${t.completedAt} IS NOT NULL)
        OR (${t.status} IN ('queued', 'waiting_for_catalog', 'processing') AND ${t.completedAt} IS NULL)
      )`,
    ),
  ],
);

export const dealGenerationRequestRetailers = pgTable(
  'deal_generation_request_retailers',
  {
    requestId: uuid('request_id')
      .notNull()
      .references(() => dealGenerationRequests.id, { onDelete: 'cascade' }),
    retailerId: uuid('retailer_id')
      .notNull()
      .references(() => retailers.id, { onDelete: 'restrict' }),
    catalogCollectionRunId: uuid('catalog_collection_run_id').references(
      () => catalogCollectionRuns.id,
      { onDelete: 'set null' },
    ),
    status: text('status').notNull().default('pending'),
    errorSummary: text('error_summary'),
    dataAsOf: timestampTz('data_as_of'),
    completedAt: timestampTz('completed_at'),
    ...timestamps(),
  },
  (t) => [
    primaryKey({ columns: [t.requestId, t.retailerId] }),
    index('deal_generation_request_retailers_run_idx').on(
      t.catalogCollectionRunId,
    ),
    index('deal_generation_request_retailers_retailer_idx').on(t.retailerId),
    check(
      'deal_generation_request_retailers_status_valid',
      sql`${t.status} IN ('pending', 'using_fresh_catalog', 'waiting_for_collection', 'collected', 'failed', 'skipped', 'unavailable')`,
    ),
  ],
);

export const generatedCollections = pgTable(
  'generated_collections',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    userId: uuid('user_id')
      .notNull()
      .references(() => user.id, { onDelete: 'cascade' }),
    // Ownership is enforced by the composite FK below:
    // (request_id, user_id) -> deal_generation_requests (id, user_id).
    requestId: uuid('request_id').notNull(),
    name: text('name').notNull(),
    preferencesSnapshot: jsonb('preferences_snapshot')
      .notNull()
      .default(sql`'{}'::jsonb`),
    status: text('status').notNull().default('ready'),
    warnings: jsonb('warnings'),
    dataAsOf: timestampTz('data_as_of'),
    itemCount: integer('item_count').notNull().default(0),
    generatedAt: timestampTz('generated_at').notNull().defaultNow(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('generated_collections_request_unique').on(t.requestId),
    foreignKey({
      columns: [t.requestId, t.userId],
      foreignColumns: [dealGenerationRequests.id, dealGenerationRequests.userId],
      name: 'generated_collections_request_owner_fk',
    }).onDelete('cascade'),
    index('generated_collections_user_generated_idx').on(
      t.userId,
      t.generatedAt,
    ),
    check(
      'generated_collections_status_valid',
      sql`${t.status} IN ('ready', 'partial')`,
    ),
    check(
      'generated_collections_name_not_blank',
      sql`length(trim(${t.name})) > 0`,
    ),
    check('generated_collections_item_count_nonnegative', sql`${t.itemCount} >= 0`),
  ],
);

export const generatedCollectionItems = pgTable(
  'generated_collection_items',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    collectionId: uuid('collection_id')
      .notNull()
      .references(() => generatedCollections.id, { onDelete: 'cascade' }),
    // Traceability FKs only; display-critical data is snapshotted below.
    canonicalProductId: uuid('canonical_product_id').references(
      () => canonicalProducts.id,
      { onDelete: 'set null' },
    ),
    retailerListingId: uuid('retailer_listing_id').references(
      () => retailerListings.id,
      { onDelete: 'set null' },
    ),
    promotionId: uuid('promotion_id').references(() => promotions.id, {
      onDelete: 'set null',
    }),
    retailerId: uuid('retailer_id')
      .notNull()
      .references(() => retailers.id, { onDelete: 'restrict' }),
    retailerName: text('retailer_name').notNull(),
    productName: text('product_name').notNull(),
    brand: text('brand'),
    categoryId: uuid('category_id').references(() => categories.id, {
      onDelete: 'set null',
    }),
    categorySlug: text('category_slug'),
    sizeQuantity: numeric('size_quantity', { precision: 10, scale: 3 }),
    sizeUnit: text('size_unit'),
    sizeReliable: boolean('size_reliable').notNull().default(false),
    imageUrl: text('image_url'),
    productUrl: text('product_url'),
    regularPrice: numeric('regular_price', { precision: 12, scale: 2 }),
    promoPrice: numeric('promo_price', { precision: 12, scale: 2 }),
    effectivePrice: numeric('effective_price', { precision: 12, scale: 2 }),
    currency: char('currency', { length: 3 }).notNull().default('USD'),
    unitPrice: numeric('unit_price', { precision: 12, scale: 4 }),
    unitPriceUnit: text('unit_price_unit'),
    promotionType: text('promotion_type'),
    promotionConditionsText: text('promotion_conditions_text'),
    promotionDetails: jsonb('promotion_details'),
    validFrom: timestampTz('valid_from'),
    validUntil: timestampTz('valid_until'),
    observedAt: timestampTz('observed_at'),
    dataAsOf: timestampTz('data_as_of'),
    createdAt: timestampTz('created_at').notNull().defaultNow(),
  },
  (t) => [
    index('generated_collection_items_collection_idx').on(t.collectionId),
    index('generated_collection_items_canonical_idx').on(
      t.canonicalProductId,
    ),
    index('generated_collection_items_listing_idx').on(
      t.retailerListingId,
    ),
    index('generated_collection_items_promotion_idx').on(t.promotionId),
    index('generated_collection_items_retailer_idx').on(t.retailerId),
    index('generated_collection_items_category_idx').on(t.categoryId),
    check(
      'generated_collection_items_names_not_blank',
      sql`length(trim(${t.retailerName})) > 0 AND length(trim(${t.productName})) > 0`,
    ),
    check(
      'generated_collection_items_prices_nonnegative',
      sql`(
        (${t.regularPrice} IS NULL OR ${t.regularPrice} >= 0)
        AND (${t.promoPrice} IS NULL OR ${t.promoPrice} >= 0)
        AND (${t.effectivePrice} IS NULL OR ${t.effectivePrice} >= 0)
      )`,
    ),
    check(
      'generated_collection_items_currency_valid',
      sql`${t.currency} ~ '^[A-Z]{3}$'`,
    ),
    check(
      'generated_collection_items_size_positive',
      sql`${t.sizeQuantity} IS NULL OR ${t.sizeQuantity} > 0`,
    ),
    check(
      'generated_collection_items_unit_price_reliable',
      sql`${t.unitPrice} IS NULL OR (${t.sizeReliable} = true AND ${t.unitPrice} > 0)`,
    ),
    check(
      'generated_collection_items_validity_order',
      sql`${t.validFrom} IS NULL OR ${t.validUntil} IS NULL OR ${t.validUntil} >= ${t.validFrom}`,
    ),
  ],
);
