import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { eq } from 'drizzle-orm';
import {
  account,
  catalogCollectionRuns,
  dealGenerationRequestRetailers,
  dealGenerationRequests,
  generatedCollectionItems,
  generatedCollections,
  groceryListItems,
  groceryLists,
  retailers,
  session,
  user,
  userProfiles,
  userSelectedCategories,
  userSelectedRetailers,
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

test('deleting a user cascades private data while preserving shared catalog and other users', async () => {
  const userA = await insertTestUser(ctx.db);
  const userB = await insertTestUser(ctx.db);

  await ctx.db
    .update(userProfiles)
    .set({ contactEmail: 'user-a@example.com' })
    .where(eq(userProfiles.userId, userA.id));
  await ctx.db
    .update(userProfiles)
    .set({ contactEmail: 'user-b@example.com' })
    .where(eq(userProfiles.userId, userB.id));
  await ctx.db.insert(userSelectedRetailers).values([
    { userId: userA.id, retailerId: marianos.id },
    { userId: userB.id, retailerId: target.id },
  ]);
  await ctx.db.insert(userSelectedCategories).values([
    { userId: userA.id, categoryId: produce.id },
    { userId: userB.id, categoryId: produce.id },
  ]);

  await expectDbRejects(
    () =>
      ctx.db.insert(userSelectedRetailers).values({
        userId: userA.id,
        retailerId: marianos.id,
      }),
    'user_selected_retailers_user_id_retailer_id_pk',
  );

  await ctx.db.insert(account).values({
    userId: userA.id,
    accountId: userA.id,
    providerId: 'credential',
    password: 'stored-hash-placeholder',
  });
  await ctx.db.insert(session).values({
    userId: userA.id,
    token: 'session-token-a',
    expiresAt: new Date(Date.now() + 60_000),
  });

  // Shared collection run is requested by A, but belongs to the shared
  // catalog and must survive account deletion with requester anonymized.
  const [sharedRun] = await ctx.db
    .insert(catalogCollectionRuns)
    .values({
      retailerId: marianos.id,
      requestedByUserId: userA.id,
      status: 'succeeded',
      startedAt: new Date(),
      finishedAt: new Date(),
    })
    .returning();

  const [requestA] = await ctx.db
    .insert(dealGenerationRequests)
    .values({ userId: userA.id, status: 'completed', completedAt: new Date() })
    .returning();
  const [requestB] = await ctx.db
    .insert(dealGenerationRequests)
    .values({ userId: userB.id, status: 'completed', completedAt: new Date() })
    .returning();
  await ctx.db.insert(dealGenerationRequestRetailers).values([
    {
      requestId: requestA.id,
      retailerId: marianos.id,
      status: 'collected',
      catalogCollectionRunId: sharedRun.id,
    },
    {
      requestId: requestB.id,
      retailerId: target.id,
      status: 'collected',
    },
  ]);

  const [collectionA] = await ctx.db
    .insert(generatedCollections)
    .values({ userId: userA.id, requestId: requestA.id, name: 'A collection' })
    .returning();
  const [collectionB] = await ctx.db
    .insert(generatedCollections)
    .values({ userId: userB.id, requestId: requestB.id, name: 'B collection' })
    .returning();
  await ctx.db.insert(generatedCollectionItems).values([
    {
      collectionId: collectionA.id,
      retailerId: marianos.id,
      retailerName: "Mariano's",
      productName: 'A snapshot item',
      effectivePrice: '1.99',
    },
    {
      collectionId: collectionB.id,
      retailerId: target.id,
      retailerName: 'Target',
      productName: 'B snapshot item',
      effectivePrice: '2.99',
    },
  ]);

  const [listA] = await ctx.db
    .insert(groceryLists)
    .values({ userId: userA.id, name: 'A list', isDefault: true })
    .returning();
  const [listB] = await ctx.db
    .insert(groceryLists)
    .values({ userId: userB.id, name: 'B list', isDefault: true })
    .returning();
  await ctx.db.insert(groceryListItems).values([
    { listId: listA.id, name: 'A milk', quantity: '1.000' },
    { listId: listB.id, name: 'B milk', quantity: '2.000' },
  ]);

  // Deleting the Better Auth user row triggers all configured cascades.
  await ctx.db.delete(user).where(eq(user.id, userA.id));

  assert.equal((await ctx.db.select().from(user)).length, 1);
  assert.equal((await ctx.db.select().from(user)).at(0).id, userB.id);

  assert.equal(
    (await ctx.db.select().from(userProfiles).where(eq(userProfiles.userId, userA.id))).length,
    0,
  );
  assert.equal((await ctx.db.select().from(account).where(eq(account.userId, userA.id))).length, 0);
  assert.equal((await ctx.db.select().from(session).where(eq(session.userId, userA.id))).length, 0);
  assert.equal(
    (await ctx.db.select().from(userSelectedRetailers).where(eq(userSelectedRetailers.userId, userA.id))).length,
    0,
  );
  assert.equal(
    (await ctx.db.select().from(userSelectedCategories).where(eq(userSelectedCategories.userId, userA.id))).length,
    0,
  );
  assert.equal(
    (await ctx.db.select().from(dealGenerationRequests).where(eq(dealGenerationRequests.userId, userA.id))).length,
    0,
  );
  assert.equal(
    (await ctx.db.select().from(dealGenerationRequestRetailers).where(eq(dealGenerationRequestRetailers.requestId, requestA.id))).length,
    0,
  );
  assert.equal(
    (await ctx.db.select().from(generatedCollections).where(eq(generatedCollections.userId, userA.id))).length,
    0,
  );
  assert.equal(
    (await ctx.db.select().from(generatedCollectionItems).where(eq(generatedCollectionItems.collectionId, collectionA.id))).length,
    0,
  );
  assert.equal(
    (await ctx.db.select().from(groceryLists).where(eq(groceryLists.userId, userA.id))).length,
    0,
  );
  assert.equal(
    (await ctx.db.select().from(groceryListItems).where(eq(groceryListItems.listId, listA.id))).length,
    0,
  );

  // Other user's private data is untouched.
  assert.equal(
    (await ctx.db.select().from(userProfiles).where(eq(userProfiles.userId, userB.id))).length,
    1,
  );
  assert.equal(
    (await ctx.db.select().from(userSelectedRetailers).where(eq(userSelectedRetailers.userId, userB.id))).length,
    1,
  );
  assert.equal(
    (await ctx.db.select().from(dealGenerationRequests).where(eq(dealGenerationRequests.userId, userB.id))).length,
    1,
  );
  assert.equal(
    (await ctx.db.select().from(dealGenerationRequestRetailers).where(eq(dealGenerationRequestRetailers.requestId, requestB.id))).length,
    1,
  );
  assert.equal(
    (await ctx.db.select().from(generatedCollections).where(eq(generatedCollections.id, collectionB.id))).length,
    1,
  );
  assert.equal(
    (await ctx.db.select().from(generatedCollectionItems).where(eq(generatedCollectionItems.collectionId, collectionB.id))).length,
    1,
  );
  assert.equal(
    (await ctx.db.select().from(groceryLists).where(eq(groceryLists.id, listB.id))).length,
    1,
  );
  assert.equal(
    (await ctx.db.select().from(groceryListItems).where(eq(groceryListItems.listId, listB.id))).length,
    1,
  );

  // Shared catalog data remains; requester audit link is anonymized.
  assert.equal((await ctx.db.select().from(retailers)).length, 4);
  const [preservedRun] = await ctx.db
    .select()
    .from(catalogCollectionRuns)
    .where(eq(catalogCollectionRuns.id, sharedRun.id));
  assert.equal(preservedRun.status, 'succeeded');
  assert.equal(preservedRun.requestedByUserId, null);

  // B's request-retailer row did not reference the shared run and is intact.
  const [bOutcome] = await ctx.db
    .select()
    .from(dealGenerationRequestRetailers)
    .where(eq(dealGenerationRequestRetailers.requestId, requestB.id));
  assert.equal(bOutcome.catalogCollectionRunId, null);
});

test("generated collections cannot reference another user's generation request", async () => {
  const owner = await insertTestUser(ctx.db);
  const other = await insertTestUser(ctx.db);
  const [ownerRequest] = await ctx.db
    .insert(dealGenerationRequests)
    .values({ userId: owner.id, status: 'queued' })
    .returning();

  await expectDbRejects(
    () =>
      ctx.db.insert(generatedCollections).values({
        userId: other.id,
        requestId: ownerRequest.id,
        name: 'Cross-user collection',
      }),
    'generated_collections_request_owner_fk',
  );

  const [ownedCollection] = await ctx.db
    .insert(generatedCollections)
    .values({
      userId: owner.id,
      requestId: ownerRequest.id,
      name: 'Owned collection',
    })
    .returning();

  await expectDbRejects(
    () =>
      ctx.db
        .update(generatedCollections)
        .set({ userId: other.id })
        .where(eq(generatedCollections.id, ownedCollection.id)),
    'generated_collections_request_owner_fk',
  );
});

test('users can have multiple grocery lists with at most one default and validated items', async () => {
  const owner = await insertTestUser(ctx.db);
  const other = await insertTestUser(ctx.db);

  const [defaultList] = await ctx.db
    .insert(groceryLists)
    .values({ userId: owner.id, name: 'Weekly Groceries', isDefault: true })
    .returning();

  await expectDbRejects(
    () =>
      ctx.db
        .insert(groceryLists)
        .values({ userId: owner.id, name: 'Second Default', isDefault: true }),
    'grocery_lists_one_default_per_user',
  );
  await expectDbRejects(
    () =>
      ctx.db
        .insert(groceryLists)
        .values({ userId: owner.id, name: '   ', isDefault: false }),
    'grocery_lists_name_not_blank',
  );

  const [holidayList] = await ctx.db
    .insert(groceryLists)
    .values({ userId: owner.id, name: 'Holiday Baking', isDefault: false })
    .returning();

  // The same default-list rule applies per user, not globally.
  const [otherDefault] = await ctx.db
    .insert(groceryLists)
    .values({ userId: other.id, name: 'Other Default', isDefault: true })
    .returning();
  assert.equal(otherDefault.isDefault, true);

  const [item] = await ctx.db
    .insert(groceryListItems)
    .values({
      listId: holidayList.id,
      name: '  Brown Sugar  ',
      normalizedName: 'brown sugar',
      categoryId: produce.id,
      quantity: '2.500',
      unit: 'lb',
      sortOrder: 1,
    })
    .returning();
  assert.equal(item.listId, holidayList.id);
  assert.equal(item.quantity, '2.500');
  assert.equal(item.checked, false);

  await expectDbRejects(
    () =>
      ctx.db.insert(groceryListItems).values({
        listId: holidayList.id,
        name: 'Zero quantity',
        quantity: '0',
      }),
    'grocery_list_items_quantity_positive',
  );
  await expectDbRejects(
    () =>
      ctx.db.insert(groceryListItems).values({
        listId: holidayList.id,
        name: '   ',
        quantity: '1',
      }),
    'grocery_list_items_name_not_blank',
  );

  // Deleting a list cascades its items but not sibling lists.
  await ctx.db.delete(groceryLists).where(eq(groceryLists.id, holidayList.id));
  assert.equal(
    (await ctx.db.select().from(groceryListItems).where(eq(groceryListItems.id, item.id))).length,
    0,
  );
  assert.equal(
    (await ctx.db.select().from(groceryLists).where(eq(groceryLists.id, defaultList.id))).length,
    1,
  );
});

test('generated collection deletion cascades only its items, and request delete cascades collection', async () => {
  const owner = await insertTestUser(ctx.db);
  const [request] = await ctx.db
    .insert(dealGenerationRequests)
    .values({ userId: owner.id, status: 'queued' })
    .returning();
  const [collection] = await ctx.db
    .insert(generatedCollections)
    .values({ userId: owner.id, requestId: request.id, name: 'Cascade test' })
    .returning();
  await ctx.db.insert(generatedCollectionItems).values({
    collectionId: collection.id,
    retailerId: marianos.id,
    retailerName: "Mariano's",
    productName: 'Cascade item',
  });

  // Deleting the request cascades the collection and its items rather than
  // being blocked by a RESTRICT foreign key.
  await ctx.db.delete(dealGenerationRequests).where(eq(dealGenerationRequests.id, request.id));
  assert.equal(
    (await ctx.db.select().from(generatedCollections).where(eq(generatedCollections.id, collection.id))).length,
    0,
  );
  assert.equal(
    (await ctx.db.select().from(generatedCollectionItems).where(eq(generatedCollectionItems.collectionId, collection.id))).length,
    0,
  );
});
