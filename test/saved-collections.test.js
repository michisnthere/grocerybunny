import test from "node:test";
import assert from "node:assert/strict";
import { generateDealCollection } from "../src/deals/dealGenerationService.js";
import {
  createDefaultCollectionName,
  createSavedCollectionSnapshot,
  getSourceCollectionKey,
  normalizeCollectionName,
} from "../src/collections/collectionSnapshot.js";
import {
  SAVED_COLLECTIONS_STORAGE_KEY,
  clearAllSavedCollections,
  deleteSavedCollection,
  findSavedCollectionBySourceId,
  getSavedCollection,
  loadSavedCollections,
  renameSavedCollection,
  saveGeneratedCollection,
} from "../src/collections/savedCollectionsService.js";
import { getDealSavings, hasReliableRegularPrice } from "../src/deals/dealPricing.js";

const preferences = {
  selectedRetailers: ["marianos", "walmart"],
  selectedCategories: ["produce", "dairy-eggs", "bakery"],
  productInterests: [
    { label: "Greek yogurt", categoryId: "dairy-eggs" },
    { label: "Berries", categoryId: "produce" },
    { label: "Honeycrisp apples", categoryId: "produce" },
  ],
};

async function createSampleCollection() {
  return generateDealCollection({ preferences, stepDelayMs: 0 });
}

test("saving creates a snapshot with a useful default name and prevents duplicates", async () => {
  clearAllSavedCollections();
  const collection = {
    ...(await createSampleCollection()),
    generatedAt: "2026-12-31T12:00:00.000Z",
  };
  const first = saveGeneratedCollection(collection, {
    savedAt: "2026-12-31T12:00:00.000Z",
  });

  assert.equal(first.ok, true);
  assert.equal(first.duplicate, false);
  assert.equal(first.collections.length, 1);
  assert.equal(first.collection.name, "Mariano's & Walmart · Dec 31, 2026");
  assert.equal(first.collection.sourceCollectionId, collection.id);
  assert.equal(first.collection.savedAt, "2026-12-31T12:00:00.000Z");
  assert.equal(first.collection.items.length, collection.items.length);
  assert.equal(findSavedCollectionBySourceId(collection.id)?.id, first.collection.id);

  const second = saveGeneratedCollection(collection, {
    savedAt: "2027-01-01T12:00:00.000Z",
  });
  assert.equal(second.ok, true);
  assert.equal(second.duplicate, true);
  assert.equal(second.collection.id, first.collection.id);
  assert.equal(second.collection.savedAt, first.collection.savedAt);
  assert.equal(second.collections.length, 1);
  assert.equal(loadSavedCollections().length, 1);
});

test("different generated collections can be saved and get unique default names", async () => {
  clearAllSavedCollections();
  const firstCollection = await createSampleCollection();
  const secondCollection = {
    ...firstCollection,
    id: "demo-collection-second",
    items: firstCollection.items.map((deal, index) => ({ ...deal, id: `${deal.id}-${index}` })),
  };

  const first = saveGeneratedCollection(firstCollection, {
    savedAt: "2026-12-31T12:00:00.000Z",
  });
  const second = saveGeneratedCollection(secondCollection, {
    savedAt: "2026-12-31T13:00:00.000Z",
  });

  assert.equal(second.ok, true);
  assert.equal(second.duplicate, false);
  assert.notEqual(second.collection.id, first.collection.id);
  assert.equal(second.collection.name, `${first.collection.name} (2)`);
  assert.equal(loadSavedCollections().length, 2);
  // Newest saved collection comes first.
  assert.equal(loadSavedCollections()[0].id, second.collection.id);

  assert.equal(normalizeCollectionName("  My   weekend  list  "), "My weekend list");
  assert.equal(normalizeCollectionName("   "), "");
  assert.equal(normalizeCollectionName("x".repeat(120)).length, 80);
  assert.equal(
    createDefaultCollectionName({
      preferences: { selectedRetailers: [] },
      generatedAt: "2026-12-31T12:00:00.000Z",
    }),
    "Demo deals · Dec 31, 2026",
  );
});

test("snapshots preserve deal fields and never keep unreliable savings", async () => {
  clearAllSavedCollections();
  const collection = await createSampleCollection();
  const result = saveGeneratedCollection(collection, {
    name: "  Weekend   basket  ",
    savedAt: "2026-12-31T12:00:00.000Z",
  });

  assert.equal(result.collection.name, "Weekend basket");
  const saved = result.collection;

  assert.equal(saved.isDemo, true);
  assert.deepEqual(saved.preferences, collection.preferences);

  const strawberries = saved.items.find((deal) => deal.name === "Organic Strawberries");
  assert.equal(strawberries.brand, "Demo Garden");
  assert.equal(strawberries.retailerName, "Mariano's");
  assert.equal(strawberries.categoryLabel, "Produce");
  assert.equal(strawberries.salePrice, 2.99);
  assert.equal(strawberries.regularPrice, 4.49);
  assert.equal(strawberries.regularPriceReliable, true);
  assert.deepEqual(strawberries.promotion, { condition: "Buy 2 or more" });
  assert.equal(strawberries.expiresAt, "2027-01-07");
  assert.equal(strawberries.imageUrl, null);
  assert.equal(strawberries.ranking.savingsAmount, 1.5);
  assert.ok(strawberries.ranking.matchedInterests.includes("Berries"));

  const mozzarella = saved.items.find((deal) => deal.name === "Fresh Mozzarella");
  assert.equal(mozzarella.brand, null);
  assert.equal(mozzarella.regularPrice, null);
  assert.equal(mozzarella.regularPriceReliable, false);
  assert.equal(mozzarella.ranking.savingsAmount, null);
  assert.equal(mozzarella.ranking.savingsPercent, null);
  assert.equal(hasReliableRegularPrice(mozzarella), false);
  assert.equal(getDealSavings(mozzarella).amount, null);

  const croissants = saved.items.find((deal) => deal.name === "Butter Croissants");
  assert.equal(croissants.regularPrice, null);
  assert.equal(croissants.regularPriceReliable, false);
  assert.deepEqual(croissants.promotion, { condition: "While supplies last" });
});

test("saved snapshots do not change when the source collection or fixture values change", async () => {
  clearAllSavedCollections();
  const collection = await createSampleCollection();
  const result = saveGeneratedCollection(collection, {
    savedAt: "2026-12-31T12:00:00.000Z",
  });
  const savedId = result.collection.id;

  // Mutate the original generated collection after saving.
  const originalStrawberries = collection.items.find((deal) => deal.name === "Organic Strawberries");
  originalStrawberries.name = "Changed Later Product";
  originalStrawberries.salePrice = 99.99;
  originalStrawberries.regularPrice = 199.99;
  originalStrawberries.promotion.condition = "Changed condition";
  originalStrawberries.expiresAt = "2030-01-01";
  collection.items.push({ ...originalStrawberries, id: "extra-after-save" });

  const saved = getSavedCollection(savedId);
  assert.equal(saved.items.length, result.collection.items.length);
  const savedStrawberries = saved.items.find((deal) => deal.id === "demo-strawberries");
  assert.equal(savedStrawberries.name, "Organic Strawberries");
  assert.equal(savedStrawberries.salePrice, 2.99);
  assert.equal(savedStrawberries.regularPrice, 4.49);
  assert.deepEqual(savedStrawberries.promotion, { condition: "Buy 2 or more" });
  assert.equal(savedStrawberries.expiresAt, "2027-01-07");
  assert.equal(saved.items.some((deal) => deal.id === "extra-after-save"), false);

  // Creating a new snapshot from a changed source is independent too.
  const changedSnapshot = createSavedCollectionSnapshot(collection, {
    id: "other-snapshot",
    savedAt: "2026-12-31T13:00:00.000Z",
  });
  assert.equal(changedSnapshot.items[0].salePrice, 99.99);
  assert.equal(saved.items[0].salePrice, 2.99);
});

test("renaming, deleting, and reload-style reads work through the service", async () => {
  clearAllSavedCollections();
  const collection = await createSampleCollection();
  const saved = saveGeneratedCollection(collection, {
    savedAt: "2026-12-31T12:00:00.000Z",
  }).collection;

  assert.deepEqual(renameSavedCollection(saved.id, "   "), {
    ok: false,
    reason: "empty-name",
    collections: loadSavedCollections(),
  });
  assert.equal(renameSavedCollection("missing-id", "New name").reason, "not-found");

  const renamed = renameSavedCollection(saved.id, "  Saturday   shop  ");
  assert.equal(renamed.ok, true);
  assert.equal(renamed.collection.name, "Saturday shop");
  assert.equal(getSavedCollection(saved.id).name, "Saturday shop");
  assert.equal(loadSavedCollections()[0].name, "Saturday shop");
  // Snapshot items are unchanged by a rename.
  assert.deepEqual(getSavedCollection(saved.id).items, saved.items);

  const missingDelete = deleteSavedCollection("missing-id");
  assert.equal(missingDelete.deleted, false);

  const deleted = deleteSavedCollection(saved.id);
  assert.equal(deleted.deleted, true);
  assert.equal(loadSavedCollections().length, 0);
  assert.equal(getSavedCollection(saved.id), null);
});

test("browser persistence stores snapshots in localStorage and reloads them", async () => {
  clearAllSavedCollections();
  const storage = new Map();
  const fakeLocalStorage = {
    getItem(key) {
      return storage.has(key) ? storage.get(key) : null;
    },
    setItem(key, value) {
      storage.set(key, String(value));
    },
    removeItem(key) {
      storage.delete(key);
    },
  };
  const previousWindow = globalThis.window;
  globalThis.window = { localStorage: fakeLocalStorage };

  try {
    const collection = await createSampleCollection();
    const saved = saveGeneratedCollection(collection, {
      name: "Notebook page",
      savedAt: "2026-12-31T12:00:00.000Z",
    });

    assert.equal(saved.ok, true);
    const raw = storage.get(SAVED_COLLECTIONS_STORAGE_KEY);
    assert.ok(raw);
    const stored = JSON.parse(raw);
    assert.equal(stored.length, 1);
    assert.equal(stored[0].name, "Notebook page");

    // A fresh module instance acts like a page reload and reads localStorage.
    const reloadedModule = await import(
      `../src/collections/savedCollectionsService.js?reload=${Date.now()}`
    );
    const reloaded = reloadedModule.loadSavedCollections();
    assert.equal(reloaded.length, 1);
    assert.equal(reloaded[0].id, saved.collection.id);
    assert.equal(reloaded[0].items.length, collection.items.length);
    assert.equal(reloadedModule.findSavedCollectionBySourceId(collection.id)?.id, saved.collection.id);

    reloadedModule.deleteSavedCollection(saved.collection.id);
    assert.equal(JSON.parse(storage.get(SAVED_COLLECTIONS_STORAGE_KEY)).length, 0);
  } finally {
    if (previousWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previousWindow;
    }
    clearAllSavedCollections();
  }
});

test("saving rejects an empty or invalid collection and source keys stay stable", async () => {
  clearAllSavedCollections();
  const empty = saveGeneratedCollection({ id: "empty", items: [] });
  assert.equal(empty.ok, false);
  assert.equal(empty.reason, "empty-collection");
  assert.equal(saveGeneratedCollection(null).ok, false);
  assert.equal(loadSavedCollections().length, 0);

  const collection = await createSampleCollection();
  assert.equal(getSourceCollectionKey(collection), collection.id);
  const fallbackKey = getSourceCollectionKey({
    generatedAt: "2026-12-31T12:00:00.000Z",
    items: [{ id: "a", salePrice: 1.5 }],
  });
  assert.ok(fallbackKey.includes("2026-12-31"));
  assert.ok(fallbackKey.includes("a:1.5"));
});
