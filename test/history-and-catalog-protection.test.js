import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';
import {
  canonicalProducts,
  catalogCollectionRuns,
  dealGenerationRequests,
  generatedCollectionItems,
  generatedCollections,
  priceObservations,
  promotions,
  retailerListings,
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
let produce;

before(async () => {
  ctx = await createTestDb();
  marianos = await getRetailer(ctx.db, 'marianos');
  target = await getRetailer(ctx.db, 'target');
  produce = await getCategory(ctx.db, 'produce');
});

after(async () => {
  await ctx.close();
});

test('canonical products: unreferenced rows delete, confirmed-match references restrict', async () => {
  const [unreferenced] = await ctx.db
    .insert(canonicalProducts)
    .values({ canonicalName: 'Unreferenced Oats', categoryId: produce.id })
    .returning();
  await ctx.db
    .delete(canonicalProducts)
    .where(eq(canonicalProducts.id, unreferenced.id));
  assert.equal(
    (
      await ctx.db
        .select()
        .from(canonicalProducts)
        .where(eq(canonicalProducts.id, unreferenced.id))
    ).length,
    0,
  );

  const [referenced] = await ctx.db
    .insert(canonicalProducts)
    .values({ canonicalName: 'Referenced Oats', categoryId: produce.id })
    .returning();
  const [listing] = await ctx.db
    .insert(retailerListings)
    .values({
      retailerId: marianos.id,
      sourceKey: 'marianos:canonical-delete-test',
      title: 'Referenced Oats 2 lb',
      matchStatus: 'confirmed',
      canonicalProductId: referenced.id,
    })
    .returning();

  await expectDbRejects(
    () =>
      ctx.db
        .delete(canonicalProducts)
        .where(eq(canonicalProducts.id, referenced.id)),
    'retailer_listings_canonical_product_id_canonical_products_id_fk',
  );
  assert.equal(
    (
      await ctx.db
        .select()
        .from(canonicalProducts)
        .where(eq(canonicalProducts.id, referenced.id))
    ).length,
    1,
  );

  // Catalog rows are normally deactivated; only after no listing references
  // the canonical product can an administrative deletion succeed.
  await ctx.db
    .update(retailerListings)
    .set({ isActive: false })
    .where(eq(retailerListings.id, listing.id));
  await ctx.db
    .delete(retailerListings)
    .where(eq(retailerListings.id, listing.id));
  await ctx.db
    .delete(canonicalProducts)
    .where(eq(canonicalProducts.id, referenced.id));
  assert.equal(
    (
      await ctx.db
        .select()
        .from(canonicalProducts)
        .where(eq(canonicalProducts.id, referenced.id))
    ).length,
    0,
  );
});

test('historical price observations and promotion terms are protected in the database', async () => {
  const owner = await insertTestUser(ctx.db);
  const [listing] = await ctx.db
    .insert(retailerListings)
    .values({
      retailerId: target.id,
      sourceKey: 'target:history-guard-listing',
      title: 'History Guard Apples 3 lb',
      sizeQuantity: '3.000',
      sizeUnit: 'lb',
    })
    .returning();
  const [run] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({
      retailerId: target.id,
      status: 'succeeded',
      startedAt: new Date('2026-01-01T12:00:00Z'),
      finishedAt: new Date('2026-01-01T12:01:00Z'),
    })
    .returning();

  const [observation] = await ctx.db
    .insert(priceObservations)
    .values({
      listingId: listing.id,
      collectionRunId: run.id,
      observedAt: new Date('2026-01-01T12:00:00Z'),
      regularPrice: '3.99',
    })
    .returning();
  const [promo] = await ctx.db
    .insert(promotions)
    .values({
      listingId: listing.id,
      collectionRunId: run.id,
      promotionType: 'sale',
      promoPrice: '2.49',
      conditionsText: 'With store card',
      fingerprint: 'target:history-guard:fp-1',
      observedAt: new Date('2026-01-01T12:00:00Z'),
      validUntil: new Date('2026-01-07T23:59:59Z'),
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
      name: 'History guard snapshot',
    })
    .returning();
  const [item] = await ctx.db
    .insert(generatedCollectionItems)
    .values({
      collectionId: collection.id,
      retailerListingId: listing.id,
      promotionId: promo.id,
      retailerId: target.id,
      retailerName: 'Target',
      productName: 'History Guard Apples 3 lb',
      regularPrice: '3.99',
      promoPrice: '2.49',
      effectivePrice: '2.49',
      promotionType: 'sale',
      promotionConditionsText: 'With store card',
    })
    .returning();

  await expectDbRejects(
    () =>
      ctx.db
        .update(priceObservations)
        .set({ regularPrice: '4.99' })
        .where(eq(priceObservations.id, observation.id)),
    /immutable/,
  );
  await expectDbRejects(
    () =>
      ctx.db
        .delete(priceObservations)
        .where(eq(priceObservations.id, observation.id)),
    /may not be deleted directly/,
  );

  await expectDbRejects(
    () =>
      ctx.db
        .update(promotions)
        .set({ promoPrice: '3.99' })
        .where(eq(promotions.id, promo.id)),
    /promotion terms are immutable/,
  );
  await expectDbRejects(
    () =>
      ctx.db
        .update(promotions)
        .set({ conditionsText: 'Changed terms' })
        .where(eq(promotions.id, promo.id)),
    /promotion terms are immutable/,
  );
  await expectDbRejects(
    () =>
      ctx.db.delete(promotions).where(eq(promotions.id, promo.id)),
    /may not be deleted directly/,
  );

  // Legitimate promotion lifecycle updates remain allowed.
  const seenAt = new Date('2026-01-02T12:00:00Z');
  const supersededAt = new Date('2026-01-03T12:00:00Z');
  const [lifecycleUpdated] = await ctx.db
    .update(promotions)
    .set({
      status: 'expired',
      lastSeenAt: seenAt,
      supersededAt,
      updatedAt: supersededAt,
    })
    .where(eq(promotions.id, promo.id))
    .returning();
  assert.equal(lifecycleUpdated.status, 'expired');
  assert.equal(lifecycleUpdated.promoPrice, '2.49');
  assert.equal(lifecycleUpdated.conditionsText, 'With store card');
  assert.equal(lifecycleUpdated.lastSeenAt.getTime(), seenAt.getTime());

  // FK cascade cleanup remains possible: deleting the listing removes its
  // observations/promotions without tripping the history guards, while the
  // saved snapshot keeps its values and traceability links become NULL.
  await ctx.db
    .delete(retailerListings)
    .where(eq(retailerListings.id, listing.id));
  assert.equal(
    (
      await ctx.db
        .select()
        .from(priceObservations)
        .where(eq(priceObservations.id, observation.id))
    ).length,
    0,
  );
  assert.equal(
    (await ctx.db.select().from(promotions).where(eq(promotions.id, promo.id)))
      .length,
    0,
  );
  const [snapshotAfter] = await ctx.db
    .select()
    .from(generatedCollectionItems)
    .where(eq(generatedCollectionItems.id, item.id));
  assert.equal(snapshotAfter.retailerListingId, null);
  assert.equal(snapshotAfter.promotionId, null);
  assert.equal(snapshotAfter.productName, 'History Guard Apples 3 lb');
  assert.equal(snapshotAfter.regularPrice, '3.99');
  assert.equal(snapshotAfter.promoPrice, '2.49');
  assert.equal(snapshotAfter.promotionConditionsText, 'With store card');
});
