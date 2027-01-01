import test from "node:test";
import assert from "node:assert/strict";
import { DEAL_FIXTURES } from "../src/deals/fixtureDeals.js";
import {
  COLLECTION_FILTER_DEFAULTS,
  filterDealCollection,
  getCollectionSummary,
  getDealPromotionCondition,
  groupDealCollection,
  sortDealCollection,
} from "../src/deals/dealCollection.js";
import { getDealSavings, hasReliableRegularPrice } from "../src/deals/dealPricing.js";
import { formatDate } from "../src/deals/dealFormatting.js";
import { generateDealCollection } from "../src/deals/dealGenerationService.js";

const preferences = {
  selectedRetailers: ["marianos", "walmart"],
  selectedCategories: ["produce", "dairy-eggs", "bakery"],
  productInterests: [
    { label: "Greek yogurt", categoryId: "dairy-eggs" },
    { label: "Berries", categoryId: "produce" },
    { label: "Honeycrisp apples", categoryId: "produce" },
  ],
};

async function getSampleCollection() {
  return generateDealCollection({ preferences, stepDelayMs: 0 });
}

test("fixtures carry demo flags, optional fields, promotion conditions, and expiration dates", () => {
  assert.ok(DEAL_FIXTURES.every((deal) => deal.isDemo === true));
  assert.ok(DEAL_FIXTURES.some((deal) => !deal.brand));
  assert.ok(DEAL_FIXTURES.some((deal) => deal.promotion?.condition));
  assert.ok(DEAL_FIXTURES.some((deal) => deal.expiresAt && formatDate(deal.expiresAt)));
  assert.ok(DEAL_FIXTURES.some((deal) => deal.regularPrice === null));
  assert.ok(DEAL_FIXTURES.some((deal) => deal.regularPriceReliable === false));
  assert.equal(formatDate("2027-01-07"), "Jan 7, 2027");
  assert.equal(formatDate("not-a-date"), null);
});

test("unreliable or missing regular prices never produce savings comparisons", async () => {
  const collection = await getSampleCollection();
  const unreliable = collection.items.filter((deal) => !hasReliableRegularPrice(deal));
  assert.ok(unreliable.length >= 2);

  for (const deal of unreliable) {
    const savings = getDealSavings(deal);
    assert.equal(savings.amount, null);
    assert.equal(savings.percent, null);
    assert.equal(deal.ranking.savingsAmount, null);
    assert.equal(deal.ranking.savingsPercent, null);
  }

  assert.deepEqual(getDealSavings({ salePrice: 4, regularPrice: 4 }), {
    amount: null,
    percent: null,
    rate: null,
  });
  assert.deepEqual(getDealSavings({ salePrice: 4, regularPrice: 6, regularPriceReliable: false }), {
    amount: null,
    percent: null,
    rate: null,
  });
  assert.deepEqual(getDealSavings({ salePrice: 4, regularPrice: 6, regularPriceReliable: true }), {
    amount: 2,
    percent: 33,
    rate: 2 / 6,
  });
});

test("collection filters update deals by retailer, category, price, and valid savings", async () => {
  const { items } = await getSampleCollection();

  const marianos = filterDealCollection(items, {
    ...COLLECTION_FILTER_DEFAULTS,
    retailerId: "marianos",
  });
  assert.ok(marianos.length > 0);
  assert.ok(marianos.every((deal) => deal.retailerId === "marianos"));

  const bakery = filterDealCollection(items, {
    ...COLLECTION_FILTER_DEFAULTS,
    categoryId: "bakery",
  });
  assert.ok(bakery.length > 0);
  assert.ok(bakery.every((deal) => deal.categoryId === "bakery"));

  const cheap = filterDealCollection(items, { ...COLLECTION_FILTER_DEFAULTS, price: "under-2" });
  assert.ok(cheap.length > 0);
  assert.ok(cheap.every((deal) => deal.salePrice < 2));

  const savingsOnly = filterDealCollection(items, {
    ...COLLECTION_FILTER_DEFAULTS,
    savings: "has-savings",
  });
  assert.ok(savingsOnly.length > 0);
  assert.ok(savingsOnly.every((deal) => hasReliableRegularPrice(deal)));
  assert.ok(savingsOnly.length < items.length);

  const saveOne = filterDealCollection(items, {
    ...COLLECTION_FILTER_DEFAULTS,
    savings: "amount-1",
  });
  assert.ok(saveOne.length > 0);
  assert.ok(saveOne.every((deal) => getDealSavings(deal).amount >= 1));

  const empty = filterDealCollection(items, {
    ...COLLECTION_FILTER_DEFAULTS,
    retailerId: "marianos",
    categoryId: "bakery",
  });
  assert.deepEqual(empty, []);
});

test("collection sorting uses relevance, price, and valid savings only", async () => {
  const { items } = await getSampleCollection();

  const byRelevance = sortDealCollection(items, "relevance");
  assert.equal(byRelevance[0].name, items[0].name);
  for (let index = 1; index < byRelevance.length; index += 1) {
    assert.ok(byRelevance[index - 1].ranking.score >= byRelevance[index].ranking.score);
  }

  const ascending = sortDealCollection(items, "price-asc");
  for (let index = 1; index < ascending.length; index += 1) {
    assert.ok(ascending[index - 1].salePrice <= ascending[index].salePrice);
  }

  const descending = sortDealCollection(items, "price-desc");
  for (let index = 1; index < descending.length; index += 1) {
    assert.ok(descending[index - 1].salePrice >= descending[index].salePrice);
  }

  const savings = sortDealCollection(items, "savings-desc");
  const validSavings = savings.filter((deal) => hasReliableRegularPrice(deal));
  const invalidSavings = savings.filter((deal) => !hasReliableRegularPrice(deal));
  for (let index = 1; index < validSavings.length; index += 1) {
    assert.ok(
      getDealSavings(validSavings[index - 1]).amount >= getDealSavings(validSavings[index]).amount,
    );
  }
  // Deals without a reliable regular price go after all valid savings deals.
  const lastValidIndex = savings.findLastIndex((deal) => hasReliableRegularPrice(deal));
  for (const deal of invalidSavings) {
    assert.ok(savings.indexOf(deal) > lastValidIndex);
  }
});

test("collection groups by category or retailer and summarizes counts and incomplete prices", async () => {
  const { items } = await getSampleCollection();

  const byCategory = groupDealCollection(items, "category");
  assert.ok(byCategory.length > 1);
  assert.ok(byCategory.every((group) => group.title && group.deals.length > 0));
  assert.equal(
    byCategory.reduce((total, group) => total + group.deals.length, 0),
    items.length,
  );

  const byRetailer = groupDealCollection(items, "retailer");
  assert.ok(byRetailer.length > 1);
  assert.ok(byRetailer.every((group) => group.title && group.deals.length > 0));

  const ungrouped = groupDealCollection(items, "none");
  assert.equal(ungrouped.length, 1);
  assert.equal(ungrouped[0].deals.length, items.length);

  const summary = getCollectionSummary(items);
  assert.equal(summary.totalCount, items.length);
  assert.equal(summary.unreliableRegularPriceCount, items.filter((deal) => !hasReliableRegularPrice(deal)).length);
  assert.equal(
    summary.retailers.reduce((total, retailer) => total + retailer.count, 0),
    items.length,
  );
  assert.equal(
    summary.categories.reduce((total, category) => total + category.count, 0),
    items.length,
  );
});

test("promotion conditions and expiration dates are preserved on generated deals", async () => {
  const collection = await getSampleCollection();
  const yogurt = collection.items.find((deal) => deal.name === "Greek Yogurt");
  const croissants = collection.items.find((deal) => deal.name === "Butter Croissants");

  assert.equal(getDealPromotionCondition(yogurt), "Digital coupon");
  assert.equal(yogurt.expiresAt, "2027-01-06");
  assert.equal(getDealPromotionCondition(croissants), "While supplies last");
  assert.equal(getDealPromotionCondition({ promotion: null }), null);
});
