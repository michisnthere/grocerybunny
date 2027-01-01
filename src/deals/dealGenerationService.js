import { normalizePreferences } from "../preferences/preferencesData.js";
import { DEAL_FIXTURES } from "./fixtureDeals.js";
import { rankDealCandidates } from "./ranking.js";

export const SIMULATED_FAILURE_CODE = "SIMULATED_FAILURE";

export const GENERATION_STEPS = [
  {
    id: "preferences",
    label: "Reading your saved preferences",
    detail: "Matching your retailers, categories, and product interests to the local demo table.",
    progress: 20,
  },
  {
    id: "offers",
    label: "Gathering on-sale demo offers",
    detail: "Keeping only sample products marked on sale. Regular-priced samples stay out.",
    progress: 48,
  },
  {
    id: "ranking",
    label: "Ranking your demo matches",
    detail: "Preference relevance leads, followed by sample savings and price.",
    progress: 76,
  },
  {
    id: "finishing",
    label: "Closing the demo basket",
    detail: "Preparing your sample collection for review.",
    progress: 100,
  },
];

export function getGenerationReadiness(preferences) {
  const normalized = normalizePreferences(preferences);
  const hasRetailers = normalized.selectedRetailers.length > 0;
  const hasCategories = normalized.selectedCategories.length > 0;

  return {
    preferences: normalized,
    hasRetailers,
    hasCategories,
    isReady: hasRetailers && hasCategories,
  };
}

export function filterRelevantOnSaleFixtures(preferences) {
  const normalized = normalizePreferences(preferences);

  return DEAL_FIXTURES.filter((deal) => {
    const hasSalePrice = typeof deal.salePrice === "number" && Number.isFinite(deal.salePrice);
    const isOnSale = deal.onSale === true && hasSalePrice;
    const matchesRetailer = normalized.selectedRetailers.includes(deal.retailerId);
    const matchesCategory = normalized.selectedCategories.includes(deal.categoryId);
    return isOnSale && matchesRetailer && matchesCategory;
  });
}

function createAbortError() {
  const error = new Error("Deal generation was cancelled.");
  error.name = "AbortError";
  return error;
}

function wait(ms, signal) {
  if (signal?.aborted) return Promise.reject(createAbortError());
  if (ms <= 0) return Promise.resolve();

  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal?.removeEventListener("abort", handleAbort);
      resolve();
    }, ms);

    function handleAbort() {
      clearTimeout(timer);
      reject(createAbortError());
    }

    signal?.addEventListener("abort", handleAbort, { once: true });
  });
}

// Frontend generation boundary. A real backend request can replace this
// implementation later while the UI keeps the same request shape and
// collection result shape. This prototype never calls a retailer or network.
export async function generateDealCollection({
  preferences,
  scenario = "normal",
  onProgress,
  signal,
  stepDelayMs = 360,
} = {}) {
  const readiness = getGenerationReadiness(preferences);

  if (!readiness.isReady) {
    throw new Error("Choose at least one retailer and one grocery category first.");
  }

  for (let index = 0; index < GENERATION_STEPS.length; index += 1) {
    if (signal?.aborted) throw createAbortError();

    const step = GENERATION_STEPS[index];
    onProgress?.({
      ...step,
      index,
      totalSteps: GENERATION_STEPS.length,
    });
    await wait(stepDelayMs, signal);
  }

  if (scenario === "failure") {
    const error = new Error("Simulated demo generation failure.");
    error.code = SIMULATED_FAILURE_CODE;
    throw error;
  }

  const candidates =
    scenario === "empty" ? [] : filterRelevantOnSaleFixtures(readiness.preferences);
  const items = scenario === "empty" ? [] : rankDealCandidates(candidates, readiness.preferences);

  return {
    id: `demo-collection-${Date.now()}`,
    isDemo: true,
    source: "local-fixtures",
    generatedAt: new Date().toISOString(),
    preferences: readiness.preferences,
    items,
  };
}
