import test from "node:test";
import assert from "node:assert/strict";
import { getCurrentNavigationItem } from "../src/navigation.js";
import {
  clearLatestDemoCollection,
  loadLatestDemoCollection,
  saveLatestDemoCollection,
} from "../src/deals/demoCollectionStore.js";
import {
  PREFERENCES_STORAGE_KEY,
  loadPreferences,
} from "../src/preferences/preferencesService.js";
import {
  SAVED_COLLECTIONS_STORAGE_KEY,
  clearAllSavedCollections,
  loadSavedCollections,
  saveGeneratedCollection,
} from "../src/collections/savedCollectionsService.js";
import { generateDealCollection } from "../src/deals/dealGenerationService.js";

function createFakeStorage() {
  const values = new Map();
  return {
    getItem(key) {
      return values.has(key) ? values.get(key) : null;
    },
    setItem(key, value) {
      values.set(key, String(value));
    },
    removeItem(key) {
      values.delete(key);
    },
    values,
  };
}

async function withFakeWindow(run) {
  const previousWindow = globalThis.window;
  const localStorage = createFakeStorage();
  const sessionStorage = createFakeStorage();
  globalThis.window = { localStorage, sessionStorage };

  try {
    await run({ localStorage, sessionStorage });
  } finally {
    if (previousWindow === undefined) {
      delete globalThis.window;
    } else {
      globalThis.window = previousWindow;
    }
  }
}

test("navigation recognizes nested deal and saved collection routes", () => {
  assert.equal(getCurrentNavigationItem("/")?.to, "/");
  assert.equal(getCurrentNavigationItem("/preferences")?.to, "/preferences");
  assert.equal(getCurrentNavigationItem("/deals")?.to, "/deals");
  assert.equal(getCurrentNavigationItem("/deals/collection")?.to, "/deals");
  assert.equal(getCurrentNavigationItem("/collections")?.to, "/collections");
  assert.equal(getCurrentNavigationItem("/collections/saved-123")?.to, "/collections");
  assert.equal(getCurrentNavigationItem("/not-a-page"), null);
});

test("malformed saved collection storage is ignored without crashing", async () => {
  clearAllSavedCollections();

  await withFakeWindow(async ({ localStorage }) => {
    for (const raw of [
      "not json",
      "{}",
      "null",
      '["wrong"]',
      JSON.stringify([{ id: "bad", name: "Bad", items: "not-an-array" }]),
      JSON.stringify([
        {
          id: "no-valid-items",
          name: "Broken",
          savedAt: "2027-01-01T00:00:00.000Z",
          items: [null, { name: "", salePrice: 2 }],
        },
      ]),
    ]) {
      localStorage.setItem(SAVED_COLLECTIONS_STORAGE_KEY, raw);
      assert.deepEqual(loadSavedCollections(), []);
    }

    // A partially malformed record keeps valid items and normalizes preferences.
    localStorage.setItem(
      SAVED_COLLECTIONS_STORAGE_KEY,
      JSON.stringify([
        {
          id: "partly-valid",
          name: "  Notebook   page  ",
          savedAt: "2027-01-01T00:00:00.000Z",
          preferences: { selectedRetailers: "marianos", selectedCategories: null },
          items: [
            null,
            { name: "No price" },
            { id: "good", name: "Organic Strawberries", salePrice: 2.99, isDemo: true },
          ],
        },
      ]),
    );

    const loaded = loadSavedCollections();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].name, "Notebook page");
    assert.deepEqual(loaded[0].items.map((item) => item.id), ["good"]);
    assert.deepEqual(loaded[0].preferences, {
      selectedRetailers: [],
      selectedCategories: [],
      productInterests: [],
    });
  });

  await withFakeWindow(async ({ localStorage }) => {
    // Saving still works when localStorage writes fail, using memory fallback.
    localStorage.setItem(SAVED_COLLECTIONS_STORAGE_KEY, "not json");
    localStorage.setItem = () => {
      throw new Error("storage blocked");
    };
    const collection = await generateDealCollection({
      preferences: {
        selectedRetailers: ["marianos"],
        selectedCategories: ["produce"],
        productInterests: [],
      },
      stepDelayMs: 0,
    });
    const result = saveGeneratedCollection(collection);
    assert.equal(result.ok, true);
    const loaded = loadSavedCollections();
    assert.equal(loaded.length, 1);
    assert.equal(loaded[0].items.length, collection.items.length);
  });

  clearAllSavedCollections();
});

test("malformed latest demo collection and preference storage fall back safely", async () => {
  clearAllSavedCollections();
  clearLatestDemoCollection();

  await withFakeWindow(async ({ localStorage, sessionStorage }) => {
    for (const raw of [
      "not json",
      "{}",
      "null",
      JSON.stringify({ isDemo: true, items: [null], preferences: {} }),
      JSON.stringify({
        isDemo: true,
        items: [{ name: "Bad price", salePrice: "two" }],
        preferences: {},
      }),
    ]) {
      sessionStorage.setItem("grocery-bunny.latest-demo-collection.v1", raw);
      assert.equal(loadLatestDemoCollection(), null);
    }

    const validCollection = {
      id: "demo-valid",
      isDemo: true,
      items: [{ id: "deal-1", name: "Organic Strawberries", salePrice: 2.99 }],
      preferences: {
        selectedRetailers: ["marianos", "unknown-store"],
        selectedCategories: "not-an-array",
        productInterests: null,
      },
    };
    saveLatestDemoCollection(validCollection);
    const loaded = loadLatestDemoCollection();
    assert.equal(loaded.id, "demo-valid");
    assert.deepEqual(loaded.preferences, {
      selectedRetailers: ["marianos"],
      selectedCategories: [],
      productInterests: [],
    });

    for (const raw of ["not json", "null", "[]", '"text"']) {
      localStorage.setItem(PREFERENCES_STORAGE_KEY, raw);
      assert.deepEqual(await loadPreferences(), {
        selectedRetailers: [],
        selectedCategories: [],
        productInterests: [],
      });
    }

    localStorage.setItem(
      PREFERENCES_STORAGE_KEY,
      JSON.stringify({
        selectedRetailers: ["marianos", "invalid"],
        selectedCategories: ["produce", "produce"],
        productInterests: [{ label: "  Berries  ", categoryId: "produce" }, { label: "" }],
      }),
    );
    assert.deepEqual(await loadPreferences(), {
      selectedRetailers: ["marianos"],
      selectedCategories: ["produce"],
      productInterests: [{ label: "Berries", categoryId: "produce" }],
    });
  });

  clearLatestDemoCollection();
  clearAllSavedCollections();
});
