import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { and, eq } from 'drizzle-orm';
import {
  canonicalProducts,
  catalogCollectionRuns,
  categories,
  dealGenerationRequests,
  generatedCollectionItems,
  generatedCollections,
  priceObservations,
  productMatchCandidates,
  promotions,
  retailerListings,
  retailers,
  userProfiles,
} from '../src/db/schema/index.js';
import {
  createTestDb,
  expectDbRejects,
  getCategory,
  getRetailer,
  insertTestUser,
} from '../test-support/test-db.js';

let ctx;
let marianos;
let target;
let walmart;
let produce;

before(async () => {
  ctx = await createTestDb();
  marianos = await getRetailer(ctx.db, 'marianos');
  target = await getRetailer(ctx.db, 'target');
  walmart = await getRetailer(ctx.db, 'walmart');
  produce = await getCategory(ctx.db, 'produce');
});

after(async () => {
  await ctx.close();
});

test('migrations seed four retailers and ten categories with constraints enforced', async () => {
  const seededRetailers = await ctx.db.select().from(retailers);
  const seededCategories = await ctx.db.select().from(categories);
  assert.deepEqual(
    seededRetailers.map((r) => r.slug).sort(),
    ['garden-fresh', 'marianos', 'target', 'walmart'],
  );
  assert.equal(seededCategories.length, 10);

  await expectDbRejects(
    () =>
      ctx.db.insert(retailers).values({
        slug: 'marianos',
        name: 'Duplicate Mariano',
      }),
    'retailers_slug_unique',
  );
  await expectDbRejects(
    () =>
      ctx.db.insert(retailers).values({
        slug: 'bad-ttl',
        name: 'Bad TTL',
        catalogFreshForMinutes: 0,
      }),
    'retailers_freshness_positive',
  );
  await expectDbRejects(
    () =>
      ctx.db.insert(categories).values({
        slug: 'blank-name',
        name: '   ',
      }),
    'categories_name_not_blank',
  );
});

test('user profile contact email is normalized, unique when present, and never a placeholder', async () => {
  const userA = await insertTestUser(ctx.db);
  const userB = await insertTestUser(ctx.db);

  // Profiles are created automatically by the user insert trigger.
  const [profileA] = await ctx.db
    .update(userProfiles)
    .set({ contactEmail: 'shared@example.com' })
    .where(eq(userProfiles.userId, userA.id))
    .returning();
  assert.equal(profileA.contactEmail, 'shared@example.com');

  await expectDbRejects(
    () =>
      ctx.db
        .update(userProfiles)
        .set({ contactEmail: 'shared@example.com' })
        .where(eq(userProfiles.userId, userB.id)),
    'user_profiles_contact_email_unique',
  );
  await expectDbRejects(
    () =>
      ctx.db
        .update(userProfiles)
        .set({
          contactEmail: `user-${userB.id}@users.grocerybunny.invalid`,
        })
        .where(eq(userProfiles.userId, userB.id)),
    'user_profiles_contact_email_normalized',
  );
  await expectDbRejects(
    () =>
      ctx.db
        .update(userProfiles)
        .set({ contactEmail: 'arbitrary.local@users.grocerybunny.invalid' })
        .where(eq(userProfiles.userId, userB.id)),
    'user_profiles_contact_email_normalized',
  );
  await expectDbRejects(
    () =>
      ctx.db
        .update(userProfiles)
        .set({ contactEmail: 'UpperCase@Example.com' })
        .where(eq(userProfiles.userId, userB.id)),
    'user_profiles_contact_email_normalized',
  );
  await expectDbRejects(
    () =>
      ctx.db
        .update(userProfiles)
        .set({ currency: 'usd' })
        .where(eq(userProfiles.userId, userB.id)),
    'user_profiles_currency_valid',
  );
});

test('listing match status is consistent with canonical product and candidate matches remain separate', async () => {
  const [canonical] = await ctx.db
    .insert(canonicalProducts)
    .values({
      canonicalName: 'Organic Roma Tomatoes',
      brand: 'Garden Bunny',
      variant: 'organic',
      categoryId: produce.id,
      sizeQuantity: '1.000',
      sizeUnit: 'lb',
    })
    .returning();

  const [listing] = await ctx.db
    .insert(retailerListings)
    .values({
      retailerId: marianos.id,
      sourceKey: 'marianos:produce:roma-1lb',
      externalId: 'SKU-ROMA-1',
      title: 'Garden Bunny Organic Roma Tomatoes 1 lb',
      categoryId: produce.id,
      sizeQuantity: '1.000',
      sizeUnit: 'lb',
    })
    .returning();
  assert.equal(listing.matchStatus, 'unmatched');
  assert.equal(listing.canonicalProductId, null);

  const [candidate] = await ctx.db
    .insert(productMatchCandidates)
    .values({
      listingId: listing.id,
      canonicalProductId: canonical.id,
      score: '0.800',
      method: 'rule',
      reasons: { matched: ['brand', 'size'], missing: ['gtin'] },
    })
    .returning();
  assert.equal(candidate.status, 'candidate');

  // A candidate alone must not make the listing an equivalent product.
  const [unchanged] = await ctx.db
    .select()
    .from(retailerListings)
    .where(eq(retailerListings.id, listing.id));
  assert.equal(unchanged.canonicalProductId, null);
  assert.equal(unchanged.matchStatus, 'unmatched');

  await expectDbRejects(
    () =>
      ctx.db.insert(productMatchCandidates).values({
        listingId: listing.id,
        canonicalProductId: canonical.id,
        score: '0.700',
        method: 'rule',
      }),
    'product_match_candidates_listing_canonical_unique',
  );

  await expectDbRejects(
    () =>
      ctx.db.insert(retailerListings).values({
        retailerId: marianos.id,
        sourceKey: 'marianos:produce:bad-confirmed',
        title: 'Invalid confirmed match',
        matchStatus: 'confirmed',
      }),
    'retailer_listings_match_status_consistent',
  );
  await expectDbRejects(
    () =>
      ctx.db.insert(retailerListings).values({
        retailerId: marianos.id,
        sourceKey: 'marianos:produce:bad-unmatched',
        title: 'Invalid unmatched listing',
        matchStatus: 'unmatched',
        canonicalProductId: canonical.id,
      }),
    'retailer_listings_match_status_consistent',
  );

  // Confirming requires setting both the status and canonical id together.
  await ctx.db
    .update(retailerListings)
    .set({ matchStatus: 'confirmed', canonicalProductId: canonical.id })
    .where(eq(retailerListings.id, listing.id));
  const [confirmed] = await ctx.db
    .select()
    .from(retailerListings)
    .where(eq(retailerListings.id, listing.id));
  assert.equal(confirmed.matchStatus, 'confirmed');
  assert.equal(confirmed.canonicalProductId, canonical.id);

  await expectDbRejects(
    () =>
      ctx.db.insert(retailerListings).values({
        retailerId: marianos.id,
        sourceKey: 'marianos:produce:roma-1lb',
        title: 'Duplicate source key listing',
      }),
    'retailer_listings_retailer_source_key_unique',
  );
  await expectDbRejects(
    () =>
      ctx.db.insert(retailerListings).values({
        retailerId: marianos.id,
        sourceKey: 'marianos:produce:roma-1lb-second-sku',
        externalId: 'SKU-ROMA-1',
        title: 'Duplicate external id listing',
      }),
    'retailer_listings_retailer_external_id_unique',
  );
});

test('at most one active shared collection run per retailer, with retry/idempotency support', async () => {
  const [queuedRun] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({ retailerId: marianos.id, idempotencyKey: 'run-key-1' })
    .returning();
  assert.equal(queuedRun.status, 'queued');

  await expectDbRejects(
    () =>
      ctx.db
        .insert(catalogCollectionRuns)
        .values({ retailerId: marianos.id }),
    'catalog_collection_runs_one_active_per_retailer',
  );
  const now = new Date();
  await expectDbRejects(
    () =>
      ctx.db.insert(catalogCollectionRuns).values({
        retailerId: marianos.id,
        status: 'running',
        startedAt: now,
        heartbeatAt: now,
        leaseExpiresAt: new Date(now.getTime() + 60_000),
      }),
    'catalog_collection_runs_one_active_per_retailer',
  );
  await expectDbRejects(
    () =>
      ctx.db.insert(catalogCollectionRuns).values({
        retailerId: target.id,
        idempotencyKey: 'run-key-1',
      }),
    'catalog_collection_runs_idempotency_key_unique',
  );
  await expectDbRejects(
    () =>
      ctx.db.insert(catalogCollectionRuns).values({
        retailerId: target.id,
        trigger: 'scheduled',
      }),
    'catalog_collection_runs_trigger_valid',
  );

  // Another retailer can have its own active run concurrently.
  const [targetRun] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({ retailerId: target.id })
    .returning();

  // Terminal status requires finished_at.
  const targetStartedAt = new Date();
  await ctx.db
    .update(catalogCollectionRuns)
    .set({
      status: 'running',
      startedAt: targetStartedAt,
      heartbeatAt: targetStartedAt,
      leaseExpiresAt: new Date(targetStartedAt.getTime() + 60_000),
    })
    .where(eq(catalogCollectionRuns.id, targetRun.id));
  await expectDbRejects(
    () =>
      ctx.db
        .update(catalogCollectionRuns)
        .set({ status: 'succeeded' })
        .where(eq(catalogCollectionRuns.id, targetRun.id)),
    'catalog_collection_runs_status_timestamps',
  );
  await ctx.db
    .update(catalogCollectionRuns)
    .set({ status: 'succeeded', finishedAt: new Date() })
    .where(eq(catalogCollectionRuns.id, targetRun.id));

  // Once the previous run is terminal, a new run for the retailer is allowed.
  const [nextTargetRun] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({ retailerId: target.id })
    .returning();
  assert.equal(nextTargetRun.status, 'queued');

  // A failed terminal run may coexist with an active run for history.
  const [walmartRun] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({ retailerId: walmart.id, status: 'queued' })
    .returning();
  await ctx.db
    .update(catalogCollectionRuns)
    .set({ status: 'failed', finishedAt: new Date() })
    .where(eq(catalogCollectionRuns.id, walmartRun.id));
  const [queuedAfterFailure] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({ retailerId: walmart.id })
    .returning();
  assert.equal(queuedAfterFailure.status, 'queued');

  // queuedRun remains active until finished.
  const [stillQueued] = await ctx.db
    .select()
    .from(catalogCollectionRuns)
    .where(eq(catalogCollectionRuns.id, queuedRun.id));
  assert.equal(stillQueued.status, 'queued');
});

test('price observations and promotions are append-only, retry-idempotent, and validated', async () => {
  const [listing] = await ctx.db
    .insert(retailerListings)
    .values({
      retailerId: target.id,
      sourceKey: 'target:produce:price-history-listing',
      title: 'History Test Apples 3 lb',
      sizeQuantity: '3.000',
      sizeUnit: 'lb',
    })
    .returning();

  const [firstRun] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({
      retailerId: target.id,
      status: 'succeeded',
      startedAt: new Date(),
      finishedAt: new Date(),
    })
    .returning();

  const observedAt = new Date('2026-01-01T12:00:00Z');
  const [firstObservation] = await ctx.db
    .insert(priceObservations)
    .values({
      listingId: listing.id,
      collectionRunId: firstRun.id,
      observedAt,
      regularPrice: '3.99',
    })
    .returning();
  assert.equal(firstObservation.regularPrice, '3.99');

  // Retry of the same run/listing does not create a duplicate observation.
  await expectDbRejects(
    () =>
      ctx.db.insert(priceObservations).values({
        listingId: listing.id,
        collectionRunId: firstRun.id,
        observedAt,
        regularPrice: '3.99',
      }),
    'price_observations_run_listing_unique',
  );
  await expectDbRejects(
    () =>
      ctx.db.insert(priceObservations).values({
        listingId: listing.id,
        collectionRunId: firstRun.id,
        regularPrice: '-1.00',
      }),
    'price_observations_regular_price_nonnegative',
  );

  const [promotion] = await ctx.db
    .insert(promotions)
    .values({
      listingId: listing.id,
      collectionRunId: firstRun.id,
      promotionType: 'sale',
      promoPrice: '2.49',
      conditionsText: 'With store card',
      fingerprint: 'target:apples:fp-1',
      observedAt,
      validUntil: new Date('2026-01-07T23:59:59Z'),
    })
    .returning();
  assert.equal(promotion.promoPrice, '2.49');

  await expectDbRejects(
    () =>
      ctx.db.insert(promotions).values({
        listingId: listing.id,
        collectionRunId: firstRun.id,
        promotionType: 'sale',
        promoPrice: '2.49',
        fingerprint: 'target:apples:fp-1',
      }),
    'promotions_run_listing_fingerprint_unique',
  );
  await expectDbRejects(
    () =>
      ctx.db.insert(promotions).values({
        listingId: listing.id,
        collectionRunId: firstRun.id,
        promotionType: 'free-money',
        fingerprint: 'target:apples:bad-type',
      }),
    'promotions_type_valid',
  );
  await expectDbRejects(
    () =>
      ctx.db.insert(promotions).values({
        listingId: listing.id,
        collectionRunId: firstRun.id,
        promotionType: 'percent_off',
        discountPercent: '0',
        fingerprint: 'target:apples:bad-percent',
      }),
    'promotions_discount_percent_range',
  );
  await expectDbRejects(
    () =>
      ctx.db.insert(promotions).values({
        listingId: listing.id,
        collectionRunId: firstRun.id,
        promotionType: 'sale',
        promoPrice: '2.49',
        fingerprint: 'target:apples:bad-dates',
        validFrom: new Date('2026-02-01T00:00:00Z'),
        validUntil: new Date('2026-01-01T00:00:00Z'),
      }),
    'promotions_validity_order',
  );

  // A later shared run appends new observations and promotions without
  // overwriting or deleting earlier history.
  const [secondRun] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({
      retailerId: target.id,
      status: 'succeeded',
      startedAt: new Date(),
      finishedAt: new Date(),
    })
    .returning();
  await ctx.db.insert(priceObservations).values({
    listingId: listing.id,
    collectionRunId: secondRun.id,
    observedAt: new Date('2026-01-08T12:00:00Z'),
    regularPrice: '4.29',
  });
  await ctx.db.insert(promotions).values({
    listingId: listing.id,
    collectionRunId: secondRun.id,
    promotionType: 'sale',
    promoPrice: '3.29',
    fingerprint: 'target:apples:fp-1',
    observedAt: new Date('2026-01-08T12:00:00Z'),
  });

  const history = await ctx.db
    .select()
    .from(priceObservations)
    .where(eq(priceObservations.listingId, listing.id));
  assert.equal(history.length, 2);
  assert.deepEqual(
    history.map((row) => row.regularPrice).sort(),
    ['3.99', '4.29'],
  );
  const promos = await ctx.db
    .select()
    .from(promotions)
    .where(eq(promotions.listingId, listing.id));
  assert.equal(promos.length, 2);

  // A failed later run preserves all previously valid catalog history.
  const [failedRun] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({
      retailerId: target.id,
      status: 'failed',
      startedAt: new Date(),
      finishedAt: new Date(),
      errorSummary: 'upstream timeout',
    })
    .returning();
  assert.equal(failedRun.status, 'failed');
  const historyAfterFailure = await ctx.db
    .select()
    .from(priceObservations)
    .where(eq(priceObservations.listingId, listing.id));
  assert.equal(historyAfterFailure.length, 2);
});

test('generated collection items preserve snapshot values across later catalog changes', async () => {
  const owner = await insertTestUser(ctx.db);
  const [canonical] = await ctx.db
    .insert(canonicalProducts)
    .values({ canonicalName: 'Snapshot Test Milk', categoryId: produce.id })
    .returning();
  const [listing] = await ctx.db
    .insert(retailerListings)
    .values({
      retailerId: marianos.id,
      sourceKey: 'marianos:snapshot-listing',
      title: 'Original Milk 1 gal',
      brand: 'Dairy Co',
      canonicalProductId: canonical.id,
      matchStatus: 'confirmed',
      categoryId: produce.id,
      sizeQuantity: '1.000',
      sizeUnit: 'gal',
      sizeReliable: true,
    })
    .returning();
  const [run] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({
      retailerId: marianos.id,
      requestedByUserId: owner.id,
      status: 'succeeded',
      startedAt: new Date(),
      finishedAt: new Date(),
    })
    .returning();
  const [promo] = await ctx.db
    .insert(promotions)
    .values({
      listingId: listing.id,
      collectionRunId: run.id,
      promotionType: 'sale',
      promoPrice: '2.49',
      conditionsText: 'Limit 2 per customer',
      fingerprint: 'marianos:snapshot:fp',
      validUntil: new Date('2026-12-31T23:59:59Z'),
    })
    .returning();

  const [request] = await ctx.db
    .insert(dealGenerationRequests)
    .values({ userId: owner.id, status: 'queued' })
    .returning();
  const [collection] = await ctx.db
    .insert(generatedCollections)
    .values({
      userId: owner.id,
      requestId: request.id,
      name: 'Snapshot collection',
      preferencesSnapshot: { retailers: ['marianos'] },
      status: 'ready',
      itemCount: 1,
    })
    .returning();
  const [item] = await ctx.db
    .insert(generatedCollectionItems)
    .values({
      collectionId: collection.id,
      canonicalProductId: canonical.id,
      retailerListingId: listing.id,
      promotionId: promo.id,
      retailerId: marianos.id,
      retailerName: "Mariano's",
      productName: 'Original Milk 1 gal',
      brand: 'Dairy Co',
      categoryId: produce.id,
      categorySlug: 'produce',
      sizeQuantity: '1.000',
      sizeUnit: 'gal',
      sizeReliable: true,
      regularPrice: '3.99',
      promoPrice: '2.49',
      effectivePrice: '2.49',
      unitPrice: '2.4900',
      unitPriceUnit: 'gal',
      promotionType: 'sale',
      promotionConditionsText: 'Limit 2 per customer',
      promotionDetails: { promoPrice: '2.49', conditions: 'Limit 2 per customer' },
      validUntil: new Date('2026-12-31T23:59:59Z'),
      observedAt: new Date('2026-01-01T12:00:00Z'),
    })
    .returning();

  // Later catalog changes must not alter or delete the saved snapshot.
  await ctx.db
    .update(retailerListings)
    .set({ title: 'Renamed Milk 1 gal', sizeUnit: 'liter' })
    .where(eq(retailerListings.id, listing.id));
  // Only promotion lifecycle fields may change; the historical price/terms
  // remain immutable and the saved snapshot keeps its original values.
  await ctx.db
    .update(promotions)
    .set({ status: 'expired', lastSeenAt: new Date() })
    .where(eq(promotions.id, promo.id));
  const [newRun] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({
      retailerId: marianos.id,
      status: 'succeeded',
      startedAt: new Date(),
      finishedAt: new Date(),
    })
    .returning();
  await ctx.db.insert(priceObservations).values({
    listingId: listing.id,
    collectionRunId: newRun.id,
    regularPrice: '9.99',
  });

  const [afterCatalogChange] = await ctx.db
    .select()
    .from(generatedCollectionItems)
    .where(eq(generatedCollectionItems.id, item.id));
  assert.equal(afterCatalogChange.productName, 'Original Milk 1 gal');
  assert.equal(afterCatalogChange.regularPrice, '3.99');
  assert.equal(afterCatalogChange.promoPrice, '2.49');
  assert.equal(afterCatalogChange.effectivePrice, '2.49');
  assert.equal(afterCatalogChange.unitPrice, '2.4900');
  assert.equal(afterCatalogChange.sizeUnit, 'gal');
  assert.equal(afterCatalogChange.promotionConditionsText, 'Limit 2 per customer');
  assert.deepEqual(afterCatalogChange.promotionDetails, {
    promoPrice: '2.49',
    conditions: 'Limit 2 per customer',
  });

  // Even deleting the catalog listing/promotion leaves the snapshot intact;
  // traceability FKs become NULL rather than cascading the user's history.
  await ctx.db.delete(retailerListings).where(eq(retailerListings.id, listing.id));
  const [afterCatalogDelete] = await ctx.db
    .select()
    .from(generatedCollectionItems)
    .where(eq(generatedCollectionItems.id, item.id));
  assert.equal(afterCatalogDelete.productName, 'Original Milk 1 gal');
  assert.equal(afterCatalogDelete.regularPrice, '3.99');
  assert.equal(afterCatalogDelete.promoPrice, '2.49');
  assert.equal(afterCatalogDelete.retailerListingId, null);
  assert.equal(afterCatalogDelete.promotionId, null);
  assert.equal(afterCatalogDelete.canonicalProductId, canonical.id);
});

test('generated collection item constraints reject unreliable unit prices and negative amounts', async () => {
  const owner = await insertTestUser(ctx.db);
  const [request] = await ctx.db
    .insert(dealGenerationRequests)
    .values({ userId: owner.id, status: 'queued' })
    .returning();
  const [collection] = await ctx.db
    .insert(generatedCollections)
    .values({ userId: owner.id, requestId: request.id, name: 'Constraint check' })
    .returning();

  await expectDbRejects(
    () =>
      ctx.db.insert(generatedCollectionItems).values({
        collectionId: collection.id,
        retailerId: target.id,
        retailerName: 'Target',
        productName: 'Unreliable size item',
        sizeReliable: false,
        unitPrice: '1.2345',
      }),
    'generated_collection_items_unit_price_reliable',
  );
  await expectDbRejects(
    () =>
      ctx.db.insert(generatedCollectionItems).values({
        collectionId: collection.id,
        retailerId: target.id,
        retailerName: 'Target',
        productName: 'Negative price item',
        effectivePrice: '-0.01',
      }),
    'generated_collection_items_prices_nonnegative',
  );
  await expectDbRejects(
    () =>
      ctx.db.insert(generatedCollections).values({
        userId: owner.id,
        requestId: request.id,
        name: 'Duplicate collection for request',
      }),
    'generated_collections_request_unique',
  );

  // Sanity check that the owner/schema relationship used above is queryable.
  const [stored] = await ctx.db
    .select()
    .from(generatedCollections)
    .where(
      and(
        eq(generatedCollections.id, collection.id),
        eq(generatedCollections.userId, owner.id),
      ),
    );
  assert.equal(stored.userId, owner.id);
});
