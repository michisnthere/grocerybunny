function roundMoney(value) {
  return Math.round((value + Number.EPSILON) * 100) / 100;
}

function isFinitePrice(value) {
  return typeof value === "number" && Number.isFinite(value) && value > 0;
}

// A regular price is only a usable comparison when the deal marks it reliable
// and it is a real number above the sale price. Missing or unreliable regular
// prices must never produce a savings amount or percentage.
export function hasReliableRegularPrice(deal) {
  if (!deal || deal.regularPriceReliable === false) return false;
  return (
    isFinitePrice(deal.regularPrice) &&
    isFinitePrice(deal.salePrice) &&
    deal.regularPrice > deal.salePrice
  );
}

export function getDealSavings(deal) {
  if (!hasReliableRegularPrice(deal)) {
    return { amount: null, percent: null, rate: null };
  }

  const amount = roundMoney(deal.regularPrice - deal.salePrice);
  const rate = amount / deal.regularPrice;
  return {
    amount,
    percent: Math.round(rate * 100),
    rate,
  };
}
