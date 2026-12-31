import { format, parseISO } from "date-fns";

export const CURRENCIES = {
  USD: { symbol: "$", rate: 1, label: "US dollar" },
  EUR: { symbol: "€", rate: 0.92, label: "Euro" },
  GBP: { symbol: "£", rate: 0.79, label: "British pound" },
  CAD: { symbol: "CA$", rate: 1.36, label: "Canadian dollar" },
};

export const UNIT_OPTIONS = [
  { id: "lb", label: "Pounds (lb)" },
  { id: "oz", label: "Ounces (oz)" },
  { id: "g", label: "Grams (g)" },
  { id: "kg", label: "Kilograms (kg)" },
];

export function money(amount, currency = "USD", decimals = 2) {
  const c = CURRENCIES[currency] ?? CURRENCIES.USD;
  const value = amount * c.rate;
  const digits = value < 0.1 ? 3 : decimals;
  return `${c.symbol}${value.toFixed(digits)}`;
}

export function savings(deal) {
  return Math.max(0, deal.original - deal.sale);
}

export function discountPercent(deal) {
  if (!deal.original) return 0;
  return Math.round((1 - deal.sale / deal.original) * 100);
}

export function unitPriceLabel(deal, unitPref = "lb", currency = "USD") {
  const perSize = deal.sale / deal.sizeQty;
  if (deal.sizeUnit === "ct") return `${money(perSize, currency)} / ct`;
  if (deal.sizeUnit === "fl oz") return `${money(perSize, currency)} / fl oz`;
  const perOz = deal.sizeUnit === "lb" ? perSize / 16 : perSize;
  if (unitPref === "oz") return `${money(perOz, currency)} / oz`;
  if (unitPref === "g") return `${money(perOz / 28.3495, currency)} / g`;
  if (unitPref === "kg") return `${money(perOz * 35.274, currency)} / kg`;
  return `${money(perOz * 16, currency)} / lb`;
}

export function sizeLabel(deal) {
  if (deal.sizeUnit === "ct") return `${deal.sizeQty} ct`;
  return `${deal.sizeQty} ${deal.sizeUnit}`;
}

export function shortDate(iso) {
  if (!iso) return "";
  return format(parseISO(iso), "MMM d");
}

export function longDate(iso) {
  if (!iso) return "";
  return format(parseISO(iso), "EEEE, MMM d");
}

export function isExpired(deal, today) {
  return Boolean(deal.expiresOn) && deal.expiresOn < today;
}

export function daysLeft(deal, today) {
  const a = parseISO(deal.expiresOn);
  const b = parseISO(today);
  return Math.round((a - b) / 86400000);
}