// Ranking is pure and independent from React. Replace or tune these weights
// when real retailer data is available.

import { getDealSavings } from "./dealPricing.js";

export const DEFAULT_RANKING_WEIGHTS = Object.freeze({
  relevance: 0.6,
  savings: 0.25,
  price: 0.15,
});

function roundScore(value) {
  return Math.round(value * 10000) / 10000;
}

function getMatchedInterests(deal, preferences) {
  const categoryInterests = (preferences.productInterests ?? []).filter(
    (interest) => interest.categoryId === deal.categoryId,
  );

  if (categoryInterests.length === 0) return [];

  const searchText = [deal.name, deal.brand, ...(deal.keywords ?? [])]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();

  return categoryInterests
    .filter((interest) => searchText.includes(interest.label.toLowerCase()))
    .map((interest) => interest.label);
}

export function scoreDealRelevance(deal, preferences) {
  const selectedRetailers = preferences.selectedRetailers ?? [];
  const selectedCategories = preferences.selectedCategories ?? [];
  const retailerMatch = selectedRetailers.includes(deal.retailerId) ? 1 : 0;
  const categoryMatch = selectedCategories.includes(deal.categoryId) ? 1 : 0;
  const matchedInterests = getMatchedInterests(deal, preferences);
  const interestMatch = matchedInterests.length > 0 ? 1 : 0;

  // Store and category matches establish baseline relevance. A matching product
  // interest adds the remaining relevance and helps lift that deal in the list.
  const relevance = 0.35 * retailerMatch + 0.35 * categoryMatch + 0.3 * interestMatch;

  return {
    relevance,
    matchedInterests,
  };
}

export function scoreDealSavings(deal) {
  const savings = getDealSavings(deal);

  if (savings.amount === null) {
    return {
      savingsAmount: null,
      savingsRate: null,
      savingsPercent: null,
      savingsScore: 0,
    };
  }

  // A 50% or larger sample discount receives the full savings score.
  return {
    savingsAmount: savings.amount,
    savingsRate: savings.rate,
    savingsPercent: savings.percent,
    savingsScore: Math.min(1, savings.rate / 0.5),
  };
}

export function rankDealCandidates(candidates, preferences, options = {}) {
  if (!Array.isArray(candidates) || candidates.length === 0) return [];

  const weights = {
    ...DEFAULT_RANKING_WEIGHTS,
    ...(options.weights ?? {}),
  };
  const prices = candidates.map((deal) => deal.salePrice);
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const priceRange = maxPrice - minPrice;

  const ranked = candidates.map((deal) => {
    const relevanceResult = scoreDealRelevance(deal, preferences);
    const savingsResult = scoreDealSavings(deal);
    const priceScore = priceRange > 0 ? (maxPrice - deal.salePrice) / priceRange : 1;
    const totalScore =
      weights.relevance * relevanceResult.relevance +
      weights.savings * savingsResult.savingsScore +
      weights.price * priceScore;

    return {
      ...deal,
      ranking: {
        score: roundScore(totalScore),
        relevance: roundScore(relevanceResult.relevance),
        savings: roundScore(savingsResult.savingsScore),
        price: roundScore(priceScore),
        savingsAmount: savingsResult.savingsAmount,
        savingsPercent: savingsResult.savingsPercent,
        matchedInterests: relevanceResult.matchedInterests,
      },
    };
  });

  ranked.sort((a, b) => {
    if (b.ranking.score !== a.ranking.score) return b.ranking.score - a.ranking.score;
    const savingsDifference =
      (b.ranking.savingsAmount ?? 0) - (a.ranking.savingsAmount ?? 0);
    if (savingsDifference !== 0) return savingsDifference;
    if (a.salePrice !== b.salePrice) return a.salePrice - b.salePrice;
    return a.name.localeCompare(b.name);
  });

  return ranked;
}
