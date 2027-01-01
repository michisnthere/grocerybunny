import test from "node:test";
import assert from "node:assert/strict";
import { DEAL_FIXTURES } from "../src/deals/fixtureDeals.js";
import {
  SIMULATED_FAILURE_CODE,
  filterRelevantOnSaleFixtures,
  generateDealCollection,
  getGenerationReadiness,
} from "../src/deals/dealGenerationService.js";
import { DEFAULT_RANKING_WEIGHTS, rankDealCandidates } from "../src/deals/ranking.js";
import { hasReliableRegularPrice } from "../src/deals/dealPricing.js";

const preferences = {
  selectedRetailers: ["marianos", "walmart"],
  selectedCategories: ["produce", "dairy-eggs", "bakery"],
  productInterests: [
    { label: "Greek yogurt", categoryId: "dairy-eggs" },
    { label: "Berries", categoryId: "produce" },
    { label: "Honeycrisp apples", categoryId: "produce" },
  ],
};

test("generation readiness requires at least one retailer and one category", () => {
  assert.equal(
    getGenerationReadiness({
      selectedRetailers: ["marianos"],
      selectedCategories: [],
      productInterests: [],
    }).isReady,
    false,
  );
  assert.equal(
    getGenerationReadiness({
      selectedRetailers: [],
      selectedCategories: ["produce"],
      productInterests: [],
    }).isReady,
    false,
  );
  assert.equal(getGenerationReadiness(preferences).isReady, true);
});

test("fixture selection keeps only on-sale demo deals matching preferences", () => {
  const deals = filterRelevantOnSaleFixtures(preferences);
  const ids = new Set(deals.map((deal) => deal.id));

  assert.ok(deals.length > 0);
  assert.ok(DEAL_FIXTURES.some((deal) => !deal.onSale));
  assert.equal(ids.has("demo-grapes-regular"), false);
  assert.equal(ids.has("demo-muffins-regular"), false);
  assert.equal(ids.has("demo-body-wash-regular"), false);

  for (const deal of deals) {
    assert.equal(deal.isDemo, true);
    assert.equal(deal.onSale, true);
    if (hasReliableRegularPrice(deal)) {
      assert.ok(deal.salePrice < deal.regularPrice);
    }
    assert.ok(preferences.selectedRetailers.includes(deal.retailerId));
    assert.ok(preferences.selectedCategories.includes(deal.categoryId));
  }

  // On-sale fixtures without a reliable regular price still qualify as deals.
  assert.ok(deals.some((deal) => !hasReliableRegularPrice(deal)));
});

test("ranking weights relevance most heavily and boosts matching product interests", () => {
  const ranked = rankDealCandidates(filterRelevantOnSaleFixtures(preferences), preferences);
  const strawberries = ranked.find((deal) => deal.name === "Organic Strawberries");
  const yogurt = ranked.find((deal) => deal.name === "Greek Yogurt");
  const avocados = ranked.find((deal) => deal.name === "Hass Avocados");

  assert.ok(DEFAULT_RANKING_WEIGHTS.relevance > DEFAULT_RANKING_WEIGHTS.savings);
  assert.ok(DEFAULT_RANKING_WEIGHTS.relevance > DEFAULT_RANKING_WEIGHTS.price);
  assert.ok(DEFAULT_RANKING_WEIGHTS.relevance + DEFAULT_RANKING_WEIGHTS.savings + DEFAULT_RANKING_WEIGHTS.price <= 1);

  assert.equal(ranked[0].name, "Organic Strawberries");
  assert.ok(strawberries.ranking.matchedInterests.includes("Berries"));
  assert.ok(yogurt.ranking.matchedInterests.includes("Greek yogurt"));
  assert.ok(avocados.ranking.matchedInterests.length === 0);
  assert.ok(yogurt.ranking.relevance > avocados.ranking.relevance);
  assert.ok(yogurt.ranking.score > avocados.ranking.score);
});

test("generation service returns a demo collection with progress steps and on-sale items", async () => {
  const progress = [];
  const collection = await generateDealCollection({
    preferences,
    scenario: "normal",
    stepDelayMs: 0,
    onProgress: (update) => progress.push(update),
  });

  assert.equal(collection.isDemo, true);
  assert.equal(collection.source, "local-fixtures");
  assert.equal(progress.length, 4);
  assert.equal(progress.at(-1).progress, 100);
  assert.ok(collection.items.length > 0);
  assert.ok(
    collection.items.every(
      (deal) => deal.isDemo && deal.onSale && typeof deal.ranking.score === "number",
    ),
  );
  assert.ok(
    collection.items
      .filter((deal) => !hasReliableRegularPrice(deal))
      .every(
        (deal) => deal.ranking.savingsAmount === null && deal.ranking.savingsPercent === null,
      ),
  );
  assert.ok(
    collection.items.every(
      (deal) => deal.promotion === null || typeof deal.promotion.condition === "string",
    ),
  );
});

test("generation service handles empty results and simulated failures", async () => {
  const emptyScenario = await generateDealCollection({
    preferences,
    scenario: "empty",
    stepDelayMs: 0,
  });
  assert.deepEqual(emptyScenario.items, []);

  const naturalEmpty = await generateDealCollection({
    preferences: {
      selectedRetailers: ["garden-fresh"],
      selectedCategories: ["personal-care"],
      productInterests: [],
    },
    scenario: "normal",
    stepDelayMs: 0,
  });
  assert.deepEqual(naturalEmpty.items, []);

  await assert.rejects(
    () =>
      generateDealCollection({
        preferences,
        scenario: "failure",
        stepDelayMs: 0,
      }),
    (error) => error.code === SIMULATED_FAILURE_CODE,
  );
});
