import { DEALS } from "@/data/grocery";

export function matchDeal(name) {
  const needle = name.toLowerCase().trim();
  if (!needle) return null;
  return (
    DEALS.find((deal) => deal.name.toLowerCase() === needle) ??
    DEALS.find((deal) => deal.name.toLowerCase().includes(needle)) ??
    DEALS.find((deal) => needle.includes(deal.name.toLowerCase())) ??
    null
  );
}

export function estimateBasket(items) {
  return items.reduce((total, item) => {
    const deal = matchDeal(item.name);
    return total + (deal ? deal.sale * item.qty : 0);
  }, 0);
}