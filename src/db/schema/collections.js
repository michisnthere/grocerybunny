import { sql } from 'drizzle-orm';
import {
  boolean,
  char,
  check,
  index,
  integer,
  jsonb,
  numeric,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { user } from './auth.js';
import { retailers } from './reference.js';
import { retailerListings } from './catalog.js';
import { timestamps, timestampTz } from './helpers.js';

export const catalogCollectionRuns = pgTable(
  'catalog_collection_runs',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    retailerId: uuid('retailer_id')
      .notNull()
      .references(() => retailers.id, { onDelete: 'restrict' }),
    trigger: text('trigger').notNull().default('on_demand'),
    requestedByUserId: uuid('requested_by_user_id').references(() => user.id, {
      onDelete: 'set null',
    }),
    status: text('status').notNull().default('queued'),
    idempotencyKey: text('idempotency_key'),
    queuedAt: timestampTz('queued_at').notNull().defaultNow(),
    startedAt: timestampTz('started_at'),
    finishedAt: timestampTz('finished_at'),
    heartbeatAt: timestampTz('heartbeat_at'),
    leaseExpiresAt: timestampTz('lease_expires_at'),
    attemptCount: integer('attempt_count').notNull().default(1),
    itemsSeen: integer('items_seen').notNull().default(0),
    itemsCreated: integer('items_created').notNull().default(0),
    itemsUpdated: integer('items_updated').notNull().default(0),
    itemsRejected: integer('items_rejected').notNull().default(0),
    errorSummary: text('error_summary'),
    errorDetails: jsonb('error_details'),
    ...timestamps(),
  },
  (t) => [
    // Correctness guard for duplicate shared collection work: at most one
    // queued/running run per retailer. Inngest concurrency is supplementary.
    uniqueIndex('catalog_collection_runs_one_active_per_retailer')
      .on(t.retailerId)
      .where(sql`${t.status} IN ('queued', 'running')`),
    uniqueIndex('catalog_collection_runs_idempotency_key_unique')
      .on(t.idempotencyKey)
      .where(sql`${t.idempotencyKey} IS NOT NULL`),
    index('catalog_collection_runs_retailer_finished_idx').on(
      t.retailerId,
      t.finishedAt,
    ),
    index('catalog_collection_runs_status_lease_idx').on(
      t.status,
      t.leaseExpiresAt,
    ),
    index('catalog_collection_runs_requested_by_idx').on(
      t.requestedByUserId,
    ),
    check(
      'catalog_collection_runs_trigger_valid',
      sql`${t.trigger} IN ('on_demand')`,
    ),
    check(
      'catalog_collection_runs_status_valid',
      sql`${t.status} IN ('queued', 'running', 'succeeded', 'partial', 'failed', 'cancelled', 'timed_out')`,
    ),
    check(
      'catalog_collection_runs_status_timestamps',
      sql`(
        (${t.status} IN ('succeeded', 'partial', 'failed', 'cancelled', 'timed_out') AND ${t.finishedAt} IS NOT NULL)
        OR (${t.status} IN ('queued', 'running') AND ${t.finishedAt} IS NULL)
      )`,
    ),
    check(
      'catalog_collection_runs_running_started',
      sql`${t.status} <> 'running' OR ${t.startedAt} IS NOT NULL`,
    ),
    // A running collection must always carry a usable lease. Requiring the
    // heartbeat to be at/after start and the lease to expire after the latest
    // heartbeat prevents active rows that no reaper/reclaim can identify.
    check(
      'catalog_collection_runs_running_lease',
      sql`${t.status} <> 'running' OR (
        ${t.startedAt} IS NOT NULL
        AND ${t.heartbeatAt} IS NOT NULL
        AND ${t.leaseExpiresAt} IS NOT NULL
        AND ${t.heartbeatAt} >= ${t.startedAt}
        AND ${t.leaseExpiresAt} > ${t.heartbeatAt}
      )`,
    ),
    check('catalog_collection_runs_attempt_positive', sql`${t.attemptCount} > 0`),
    check(
      'catalog_collection_runs_counts_nonnegative',
      sql`${t.itemsSeen} >= 0 AND ${t.itemsCreated} >= 0 AND ${t.itemsUpdated} >= 0 AND ${t.itemsRejected} >= 0`,
    ),
  ],
);

export const priceObservations = pgTable(
  'price_observations',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => retailerListings.id, { onDelete: 'cascade' }),
    collectionRunId: uuid('collection_run_id')
      .notNull()
      .references(() => catalogCollectionRuns.id, { onDelete: 'restrict' }),
    observedAt: timestampTz('observed_at').notNull().defaultNow(),
    regularPrice: numeric('regular_price', { precision: 12, scale: 2 }).notNull(),
    currency: char('currency', { length: 3 }).notNull().default('USD'),
    createdAt: timestampTz('created_at').notNull().defaultNow(),
  },
  (t) => [
    // One regular-price observation per listing per run makes retries
    // idempotent without overwriting historical observations.
    uniqueIndex('price_observations_run_listing_unique').on(
      t.collectionRunId,
      t.listingId,
    ),
    index('price_observations_listing_observed_idx').on(
      t.listingId,
      t.observedAt,
    ),
    index('price_observations_run_idx').on(t.collectionRunId),
    check(
      'price_observations_regular_price_nonnegative',
      sql`${t.regularPrice} >= 0`,
    ),
    check(
      'price_observations_currency_valid',
      sql`${t.currency} ~ '^[A-Z]{3}$'`,
    ),
  ],
);

export const promotions = pgTable(
  'promotions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    listingId: uuid('listing_id')
      .notNull()
      .references(() => retailerListings.id, { onDelete: 'cascade' }),
    collectionRunId: uuid('collection_run_id')
      .notNull()
      .references(() => catalogCollectionRuns.id, { onDelete: 'restrict' }),
    promotionType: text('promotion_type').notNull(),
    promoPrice: numeric('promo_price', { precision: 12, scale: 2 }),
    discountPercent: numeric('discount_percent', { precision: 5, scale: 2 }),
    discountAmount: numeric('discount_amount', { precision: 12, scale: 2 }),
    buyQuantity: integer('buy_quantity'),
    getQuantity: integer('get_quantity'),
    minQuantity: integer('min_quantity'),
    minSubtotal: numeric('min_subtotal', { precision: 12, scale: 2 }),
    membershipRequired: boolean('membership_required').notNull().default(false),
    couponCode: text('coupon_code'),
    conditionsText: text('conditions_text'),
    validFrom: timestampTz('valid_from'),
    validUntil: timestampTz('valid_until'),
    validityText: text('validity_text'),
    status: text('status').notNull().default('active'),
    sourcePromotionKey: text('source_promotion_key'),
    fingerprint: text('fingerprint').notNull(),
    observedAt: timestampTz('observed_at').notNull().defaultNow(),
    lastSeenAt: timestampTz('last_seen_at'),
    supersededAt: timestampTz('superseded_at'),
    sourceUrl: text('source_url'),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex('promotions_run_listing_fingerprint_unique').on(
      t.collectionRunId,
      t.listingId,
      t.fingerprint,
    ),
    index('promotions_listing_validity_idx').on(
      t.listingId,
      t.validUntil,
      t.status,
    ),
    index('promotions_listing_observed_idx').on(
      t.listingId,
      t.observedAt,
    ),
    index('promotions_status_validity_idx').on(t.status, t.validUntil),
    index('promotions_run_idx').on(t.collectionRunId),
    check(
      'promotions_type_valid',
      sql`${t.promotionType} IN ('sale', 'bogo', 'multi_buy', 'percent_off', 'amount_off', 'member', 'coupon')`,
    ),
    check(
      'promotions_status_valid',
      sql`${t.status} IN ('active', 'expired', 'unverified', 'unavailable')`,
    ),
    check(
      'promotions_promo_price_nonnegative',
      sql`${t.promoPrice} IS NULL OR ${t.promoPrice} >= 0`,
    ),
    check(
      'promotions_discount_percent_range',
      sql`${t.discountPercent} IS NULL OR (${t.discountPercent} > 0 AND ${t.discountPercent} <= 100)`,
    ),
    check(
      'promotions_discount_amount_nonnegative',
      sql`${t.discountAmount} IS NULL OR ${t.discountAmount} >= 0`,
    ),
    check(
      'promotions_quantities_positive',
      sql`(
        (${t.buyQuantity} IS NULL OR ${t.buyQuantity} > 0)
        AND (${t.getQuantity} IS NULL OR ${t.getQuantity} > 0)
        AND (${t.minQuantity} IS NULL OR ${t.minQuantity} > 0)
      )`,
    ),
    check(
      'promotions_min_subtotal_nonnegative',
      sql`${t.minSubtotal} IS NULL OR ${t.minSubtotal} >= 0`,
    ),
    check(
      'promotions_validity_order',
      sql`${t.validFrom} IS NULL OR ${t.validUntil} IS NULL OR ${t.validUntil} >= ${t.validFrom}`,
    ),
    check(
      'promotions_fingerprint_not_blank',
      sql`length(trim(${t.fingerprint})) > 0`,
    ),
  ],
);
