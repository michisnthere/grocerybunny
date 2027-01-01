// Pure collection browsing logic for FE5. These helpers work on any deal array
// with the shared shape, so backend-provided deals can replace fixtures later.

import { CATEGORY_OPTIONS, RETAILER_OPTIONS } from "../preferences/preferencesData.js";
import { getDealSavings, hasReliableRegularPrice } from "./dealPricing.js";

export const COLLECTION_FILTER_DEFAULTS = Object.freeze({
  retailerId: "all",
  categoryId: "all",
  price: "all",
  savings: "all",
  sort: "relevance",
  group: "none",
});

export const PRICE_FILTER_OPTIONS = [
  { id: "all", label: "Any price" },
  { id: "under-2", label: "Under $2", min: 0, max: 2 },
  { id: "2-5", label: "$2 to under $5", min: 2, max: 5 },
  { id: "5-10", label: "$5 to under $10", min: 5, max: 10 },
  { id: "10-plus", label: "$10 and up", min: 10, max: Infinity },
];

export const SAVINGS_FILTER_OPTIONS = [
  { id: "all", label: "Any savings" },
  { id: "has-savings", label: "Has a reliable regular price" },
  { id: "amount-1", label: "Save $1 or more" },
  { id: "percent-20", label: "20% or more off" },
];

export const SORT_OPTIONS = [
  { id: "relevance", label: "Relevance" },
  { id: "price-asc", label: "Price: low to high" },
  { id: "price-desc", label: "Price: high to low" },
  { id: "savings-desc", label: "Sample savings: high to low" },
];

export const GROUP_OPTIONS = [
  { id: "none", label: "No grouping" },
  { id: "category", label: "Group by category" },
  { id: "retailer", label: "Group by retailer" },
];

const categoryById = new Map(CATEGORY_OPTIONS.map((item) => [item.id, item]));
const retailerById = new Map(RETAILER_OPTIONS.map((item) => [item.id, item]));

function matchesPrice(deal, priceId) {
  const option = PRICE_FILTER_OPTIONS.find((item) => item.id === priceId);
  if (!option || option.id === "all") return true;
  const price = deal.salePrice;
  return price >= option.min && price < option.max;
}

function matchesSavings(deal, savingsId) {
  if (!savingsId || savingsId === "all") return true;

  if (!hasReliableRegularPrice(deal)) return false;
  const savings = getDealSavings(deal);

  if (savingsId === "has-savings") return savings.amount > 0;
  if (savingsId === "amount-1") return savings.amount >= 1;
  if (savingsId === "percent-20") return savings.percent >= 20;
  return true;
}

export function filterDealCollection(deals, filters = {}) {
  const active = { ...COLLECTION_FILTER_DEFAULTS, ...filters };

  return (Array.isArray(deals) ? deals : []).filter((deal) => {
    const matchesRetailer =
      active.retailerId === "all" || deal.retailerId === active.retailerId;
    const matchesCategory =
      active.categoryId === "all" || deal.categoryId === active.categoryId;
    return (
      matchesRetailer &&
      matchesCategory &&
      matchesPrice(deal, active.price) &&
      matchesSavings(deal, active.savings)
    );
  });
}

function compareRelevance(a, b) {
  const scoreA = a.ranking?.score ?? 0;
  const scoreB = b.ranking?.score ?? 0;
  if (scoreB !== scoreA) return scoreB - scoreA;
  if (a.salePrice !== b.salePrice) return a.salePrice - b.salePrice;
  return String(a.name ?? "").localeCompare(String(b.name ?? ""));
}

export function sortDealCollection(deals, sortId = "relevance") {
  const list = [...(Array.isArray(deals) ? deals : [])];

  if (sortId === "price-asc") {
    list.sort(
      (a, b) => a.salePrice - b.salePrice || String(a.name ?? "").localeCompare(String(b.name ?? "")),
    );
    return list;
  }

  if (sortId === "price-desc") {
    list.sort(
      (a, b) => b.salePrice - a.salePrice || String(a.name ?? "").localeCompare(String(b.name ?? "")),
    );
    return list;
  }

  if (sortId === "savings-desc") {
    // Deals without a reliable regular price have no savings and go last.
    const amountFor = (deal) => getDealSavings(deal).amount ?? -1;
    list.sort((a, b) => {
      const difference = amountFor(b) - amountFor(a);
      if (difference !== 0) return difference;
      return compareRelevance(a, b);
    });
    return list;
  }

  list.sort(compareRelevance);
  return list;
}

function resolveCategory(deals, categoryId) {
  const known = categoryById.get(categoryId);
  if (known) return { key: categoryId, title: known.label, icon: known.icon };
  const sample = deals.find((deal) => deal.categoryId === categoryId);
  return {
    key: categoryId || "unknown-category",
    title: sample?.categoryLabel ?? "Other category",
    icon: "tag",
  };
}

function resolveRetailer(deals, retailerId) {
  const known = retailerById.get(retailerId);
  if (known) return { key: retailerId, title: known.name, tone: known.tone, icon: known.icon };
  const sample = deals.find((deal) => deal.retailerId === retailerId);
  return {
    key: retailerId || "unknown-retailer",
    title: sample?.retailerName ?? "Other retailer",
    tone: "sage",
    icon: "tag",
  };
}

export function groupDealCollection(deals, groupId = "none") {
  const list = Array.isArray(deals) ? deals : [];
  if (groupId !== "category" && groupId !== "retailer") {
    return [{ key: "all", title: null, deals: list }];
  }

  if (groupId === "category") {
    const byCategory = new Map();
    for (const deal of list) {
      const id = deal.categoryId ?? "unknown-category";
      if (!byCategory.has(id)) byCategory.set(id, []);
      byCategory.get(id).push(deal);
    }
    return CATEGORY_OPTIONS.filter((option) => byCategory.has(option.id))
      .map((option) => ({
        ...resolveCategory(list, option.id),
        deals: byCategory.get(option.id),
      }))
      .concat(
        [...byCategory.keys()]
          .filter((id) => !categoryById.has(id))
          .map((id) => ({ ...resolveCategory(list, id), deals: byCategory.get(id) })),
      );
  }

  const byRetailer = new Map();
  for (const deal of list) {
    const id = deal.retailerId ?? "unknown-retailer";
    if (!byRetailer.has(id)) byRetailer.set(id, []);
    byRetailer.get(id).push(deal);
  }
  return RETAILER_OPTIONS.filter((option) => byRetailer.has(option.id))
    .map((option) => ({
      ...resolveRetailer(list, option.id),
      deals: byRetailer.get(option.id),
    }))
    .concat(
      [...byRetailer.keys()]
        .filter((id) => !retailerById.has(id))
        .map((id) => ({ ...resolveRetailer(list, id), deals: byRetailer.get(id) })),
    );
}

export function getCollectionSummary(deals) {
  const list = Array.isArray(deals) ? deals : [];
  const retailerCounts = new Map();
  const categoryCounts = new Map();
  let unreliableRegularPriceCount = 0;

  for (const deal of list) {
    if (deal.retailerId) {
      retailerCounts.set(deal.retailerId, (retailerCounts.get(deal.retailerId) ?? 0) + 1);
    }
    if (deal.categoryId) {
      categoryCounts.set(deal.categoryId, (categoryCounts.get(deal.categoryId) ?? 0) + 1);
    }
    if (!hasReliableRegularPrice(deal)) unreliableRegularPriceCount += 1;
  }

  const retailers = [...retailerCounts.keys()]
    .map((id) => resolveRetailer(list, id))
    .filter(Boolean)
    .map((item) => ({ ...item, count: retailerCounts.get(item.key) }));

  const categories = [...categoryCounts.keys()]
    .map((id) => resolveCategory(list, id))
    .filter(Boolean)
    .map((item) => ({ ...item, count: categoryCounts.get(item.key) }));

  return {
    totalCount: list.length,
    retailerCount: retailers.length,
    categoryCount: categories.length,
    retailers,
    categories,
    unreliableRegularPriceCount,
  };
}

export function getDealPromotionCondition(deal) {
  const promotion = deal?.promotion;
  if (!promotion) return null;
  if (typeof promotion === "string") return promotion.trim() || null;
  const condition = promotion.condition ?? promotion.terms ?? promotion.label;
  return typeof condition === "string" && condition.trim() ? condition.trim() : null;
}
