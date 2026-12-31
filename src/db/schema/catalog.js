import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  index,
  jsonb,
  numeric,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth.js';
import { categories, retailers } from './reference.js';
import { timestamps, timestampTz } from './helpers.js';

export const canonicalProducts = pgTable(
  'canonical_products',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    canonicalName: text('canonical_name').notNull(),
    brand: text('brand'),
    variant: text('variant'),
    categoryId: uuid('category_id').references(() => categories.id, {
      onDelete: 'set null',
    }),
    sizeQuantity: numeric('size_quantity', { precision: 10, scale: 3 }),
    sizeUnit: text('size_unit'),
    description: text('description'),
    imageUrl: text('image_url'),
    searchText: text('search_text'),
    ...timestamps(),
  },
  (t) => [
    index('canonical_products_category_id_idx').on(t.categoryId),
    check(
      'canonical_products_name_not_blank',
      sql`length(trim(${t.canonicalName})) > 0`,
    ),
    check(
      'canonical_products_size_positive',
      sql`${t.sizeQuantity} IS NULL OR ${t.sizeQuantity} > 0`,
    ),
  ],
);

export const retailerListings = pgTable(
  'retailer_listings',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    retailerId: uuid('retailer_id')
      .notNull()
      .references(() => retailers.id, { onDelete: 'restrict' }),
    // Populated only when match_status = 'confirmed'. Catalog canonical
    // products are retained/deactivated, so deletion is restricted rather
    // than clearing this reference (which would violate the check below).
    canonicalProductId: uuid('canonical_product_id').references(
      () => canonicalProducts.id,
      { onDelete: 'restrict' },
    ),
    matchStatus: text('match_status').notNull().default('unmatched'),
    matchConfidence: numeric('match_confidence', { precision: 4, scale: 3 }),
    matchedAt: timestampTz('matched_at'),
    matchMethod: text('match_method'),
    sourceKey: text('source_key').notNull(),
    externalId: text('external_id'),
    gtin: text('gtin'),
    title: text('title').notNull(),
    brand: text('brand'),
    description: text('description'),
    categoryId: uuid('category_id').references(() => categories.id, {
      onDelete: 'set null',
    }),
    retailerCategory: text('retailer_category'),
    sizeQuantity: numeric('size_quantity', { precision: 10, scale: 3 }),
    sizeUnit: text('size_unit'),
    sizeReliable: boolean('size_reliable').notNull().default(false),
    imageUrl: text('image_url'),
    productUrl: text('product_url'),
    isActive: boolean('is_active').notNull().default(true),
    firstSeenAt: timestampTz('first_seen_at').notNull().defaultNow(),
    lastSeenAt: timestampTz('last_seen_at'),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('retailer_listings_retailer_source_key_unique').on(
      t.retailerId,
      t.sourceKey,
    ),
    uniqueIndex('retailer_listings_retailer_external_id_unique')
      .on(t.retailerId, t.externalId)
      .where(sql`${t.externalId} IS NOT NULL`),
    index('retailer_listings_retailer_canonical_idx').on(
      t.retailerId,
      t.canonicalProductId,
    ),
    index('retailer_listings_canonical_idx').on(t.canonicalProductId),
    index('retailer_listings_retailer_active_category_idx').on(
      t.retailerId,
      t.isActive,
      t.categoryId,
    ),
    index('retailer_listings_category_idx').on(t.categoryId),
    check(
      'retailer_listings_match_status_valid',
      sql`${t.matchStatus} IN ('unmatched', 'candidate', 'confirmed')`,
    ),
    check(
      'retailer_listings_match_status_consistent',
      sql`(
        (${t.matchStatus} = 'confirmed' AND ${t.canonicalProductId} IS NOT NULL)
        OR (${t.matchStatus} IN ('unmatched', 'candidate') AND ${t.canonicalProductId} IS NULL)
      )`,
    ),
    check(
      'retailer_listings_match_confidence_range',
      sql`${t.matchConfidence} IS NULL OR (${t.matchConfidence} >= 0 AND ${t.matchConfidence} <= 1)`,
    ),
    check(
      'retailer_listings_source_key_not_blank',
      sql`length(trim(${t.sourceKey})) > 0`,
    ),
    check(
      'retailer_listings_title_not_blank',
      sql`length(trim(${t.title})) > 0`,
    ),
    check(
      'retailer_listings_size_positive',
      sql`${t.sizeQuantity} IS NULL OR ${t.sizeQuantity} > 0`,
    ),
    check(
      'retailer_listings_gtin_digits',
      sql`${t.gtin} IS NULL OR ${t.gtin} ~ '^[0-9]+$'`,
    ),
  ],
);

export const productMatchCandidates = pgTable(
  'product_match_candidates',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => retailerListings.id, { onDelete: 'cascade' }),
    canonicalProductId: uuid('canonical_product_id')
      .notNull()
      .references(() => canonicalProducts.id, { onDelete: 'cascade' }),
    score: numeric('score', { precision: 4, scale: 3 }).notNull(),
    method: text('method').notNull(),
    reasons: jsonb('reasons').notNull().default(sql`'{}'::jsonb`),
    status: text('status').notNull().default('candidate'),
    decidedByUserId: uuid('decided_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    decidedAt: timestampTz('decided_at'),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('product_match_candidates_listing_canonical_unique').on(
      t.listingId,
      t.canonicalProductId,
    ),
    index('product_match_candidates_canonical_idx').on(t.canonicalProductId),
    index('product_match_candidates_status_idx').on(t.status),
    index('product_match_candidates_decided_by_idx').on(t.decidedByUserId),
    check(
      'product_match_candidates_score_range',
      sql`${t.score} >= 0 AND ${t.score} <= 1`,
    ),
    check(
      'product_match_candidates_status_valid',
      sql`${t.status} IN ('candidate', 'confirmed', 'rejected')`,
    ),
  ],
);
