import { CATEGORY_OPTIONS, RETAILER_OPTIONS } from "../preferences/preferencesData.js";
import { getDealPromotionCondition } from "../deals/dealCollection.js";
import { getDealSavings, hasReliableRegularPrice } from "../deals/dealPricing.js";
import { formatDate } from "../deals/dealFormatting.js";

export const MAX_COLLECTION_NAME_LENGTH = 80;

const retailerById = new Map(RETAILER_OPTIONS.map((item) => [item.id, item]));
const categoryById = new Map(CATEGORY_OPTIONS.map((item) => [item.id, item]));

export function normalizeCollectionName(value) {
  if (typeof value !== "string") return "";
  return value.trim().replace(/\s+/g, " ").slice(0, MAX_COLLECTION_NAME_LENGTH);
}

function createSavedCollectionId() {
  if (typeof globalThis.crypto?.randomUUID === "function") {
    return `saved-collection-${globalThis.crypto.randomUUID()}`;
  }
  return `saved-collection-${Date.now()}-${Math.random().toString(36).slice(2, 10)}`;
}

// Identity for duplicate-save protection. The generated collection id is
// stable while the same FE4 result stays in the browser tab.
export function getSourceCollectionKey(collection) {
  if (typeof collection?.id === "string" && collection.id.trim()) {
    return collection.id.trim();
  }

  const generatedAt = collection?.generatedAt ?? "";
  const itemPart = (collection?.items ?? [])
    .map((deal) => `${deal?.id ?? deal?.name ?? "deal"}:${deal?.salePrice ?? ""}`)
    .join(",");
  return `${generatedAt}|${itemPart}`;
}

export function createDefaultCollectionName(collection, existingNames = []) {
  const retailerNames = (collection?.preferences?.selectedRetailers ?? [])
    .map((id) => retailerById.get(id)?.name)
    .filter(Boolean);

  let shopLabel = "Demo deals";
  if (retailerNames.length === 1) shopLabel = retailerNames[0];
  if (retailerNames.length === 2) shopLabel = `${retailerNames[0]} & ${retailerNames[1]}`;
  if (retailerNames.length > 2) {
    shopLabel = `${retailerNames[0]} & ${retailerNames[1]} & more`;
  }

  const dateLabel = formatDate(collection?.generatedAt ?? new Date()) ?? "Recently gathered";
  const base = normalizeCollectionName(`${shopLabel} · ${dateLabel}`) || "Saved demo collection";
  const used = new Set(existingNames.map((name) => normalizeCollectionName(name).toLowerCase()));

  if (!used.has(base.toLowerCase())) return base;

  let counter = 2;
  let candidate = normalizeCollectionName(`${base} (${counter})`);
  while (used.has(candidate.toLowerCase())) {
    counter += 1;
    candidate = normalizeCollectionName(`${base} (${counter})`);
  }
  return candidate;
}

// Copy only the fields the deal card displays. A saved snapshot is plain data
// and never points back at the fixture catalog.
function createSnapshotItem(deal) {
  const retailer = retailerById.get(deal.retailerId);
  const category = categoryById.get(deal.categoryId);
  const reliableRegularPrice = hasReliableRegularPrice(deal);
  const savings = getDealSavings(deal);
  const promotionCondition = getDealPromotionCondition(deal);

  return {
    id: deal.id ?? deal.name,
    name: deal.name,
    brand: deal.brand ?? null,
    size: deal.size ?? null,
    retailerId: deal.retailerId ?? null,
    retailerName: deal.retailerName ?? retailer?.name ?? null,
    retailerTone: deal.retailerTone ?? retailer?.tone ?? "sage",
    categoryId: deal.categoryId ?? null,
    categoryLabel: deal.categoryLabel ?? category?.label ?? null,
    categoryIcon: deal.categoryIcon ?? category?.icon ?? "tag",
    salePrice: deal.salePrice,
    // Keep regular price only when it is a reliable comparison at save time.
    regularPrice: reliableRegularPrice ? deal.regularPrice : null,
    regularPriceReliable: reliableRegularPrice,
    promotion: promotionCondition ? { condition: promotionCondition } : null,
    expiresAt: deal.expiresAt ?? deal.expirationDate ?? null,
    imageUrl: deal.imageUrl ?? deal.image ?? null,
    isDemo: deal.isDemo === true,
    ranking: {
      score: deal.ranking?.score ?? 0,
      relevance: deal.ranking?.relevance ?? 0,
      savings: reliableRegularPrice ? (deal.ranking?.savings ?? 0) : 0,
      price: deal.ranking?.price ?? 0,
      savingsAmount: reliableRegularPrice ? savings.amount : null,
      savingsPercent: reliableRegularPrice ? savings.percent : null,
      matchedInterests: [...(deal.ranking?.matchedInterests ?? [])],
    },
  };
}

function snapshotPreferences(preferences) {
  return {
    selectedRetailers: [...(preferences?.selectedRetailers ?? [])],
    selectedCategories: [...(preferences?.selectedCategories ?? [])],
    productInterests: (preferences?.productInterests ?? []).map((interest) => ({
      label: interest.label,
      categoryId: interest.categoryId,
    })),
  };
}

export function createSavedCollectionSnapshot(collection, options = {}) {
  const savedAt = options.savedAt ?? new Date().toISOString();
  const name = normalizeCollectionName(options.name) || createDefaultCollectionName(collection);

  return {
    id: options.id ?? createSavedCollectionId(),
    sourceCollectionId: typeof collection.id === "string" ? collection.id : null,
    sourceCollectionKey: getSourceCollectionKey(collection),
    name,
    savedAt,
    generatedAt: collection.generatedAt ?? null,
    isDemo: collection.isDemo === true,
    source: collection.source ?? null,
    preferences: snapshotPreferences(collection.preferences),
    items: collection.items.map(createSnapshotItem),
  };
}
