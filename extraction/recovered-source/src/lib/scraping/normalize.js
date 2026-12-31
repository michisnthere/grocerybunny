export const STORE_IDS = ["marianos", "garden-fresh", "walmart", "target"];

export const DEAL_CATEGORIES = [
  "produce",
  "dairy",
  "meat",
  "seafood",
  "bakery",
  "pantry",
  "frozen",
  "beverages",
  "snacks",
  "holiday",
];

const CATEGORY_ALIASES = {
  produce: ["produce", "fruit", "vegetable", "fresh", "greens", "garden"],
  dairy: ["dairy", "milk", "cheese", "yogurt", "egg"],
  meat: ["meat", "beef", "poultry", "pork", "chicken", "butcher"],
  seafood: ["seafood", "fish", "shellfish", "shrimp"],
  bakery: ["bakery", "bread", "baked", "pastry", "pastries"],
  pantry: ["pantry", "canned", "pasta", "rice", "spice", "grocery", "oil"],
  frozen: ["frozen", "freezer", "ice cream"],
  beverages: ["beverage", "drink", "juice", "soda", "coffee", "water", "cider"],
  snacks: ["snack", "chip", "cracker", "candy", "cookie"],
  holiday: ["holiday", "seasonal", "christmas", "thanksgiving", "new year"],
};

const UNIT_ALIASES = {
  oz: "oz",
  ounce: "oz",
  ounces: "oz",
  lb: "lb",
  lbs: "lb",
  pound: "lb",
  pounds: "lb",
  g: "g",
  gram: "g",
  grams: "g",
  kg: "kg",
  kilogram: "kg",
  kilograms: "kg",
  "fl oz": "fl oz",
  "fluid ounce": "fl oz",
  "fluid ounces": "fl oz",
  gal: "gal",
  gallon: "gal",
  gallons: "gal",
  qt: "qt",
  quart: "qt",
  quarts: "qt",
  pt: "pt",
  pint: "pt",
  pints: "pt",
  ml: "ml",
  milliliter: "ml",
  milliliters: "ml",
  l: "l",
  liter: "l",
  liters: "l",
  litre: "l",
  litres: "l",
  ct: "ct",
  count: "ct",
  each: "ct",
  ea: "ct",
};

const SIZE_PATTERN =
  /(\d+(?:\.\d+)?)\s*(fl\.?\s*oz|fluid ounces?|oz|ounces?|lbs?|pounds?|kg|kilograms?|g|grams?|gal|gallons?|qt|quarts?|pt|pints?|ml|milliliters?|l|liters?|litres?|ct|count|each|ea)\b/i;

const WEIGHT_IN_OUNCES = { oz: 1, lb: 16, g: 1 / 28.3495, kg: 35.274 };
const VOLUME_IN_FLUID_OUNCES = { "fl oz": 1, gal: 128, qt: 32, pt: 16, l: 33.814, ml: 1 / 29.5735 };

export function normalizeUnit(raw) {
  const key = String(raw ?? "")
    .toLowerCase()
    .replace(/\./g, "")
    .replace(/\s+/g, " ")
    .trim();
  return UNIT_ALIASES[key] ?? null;
}

export function normalizeCategory(raw) {
  const key = String(raw ?? "").trim().toLowerCase();
  if (!key) return null;
  if (DEAL_CATEGORIES.includes(key)) return key;
  for (const [id, aliases] of Object.entries(CATEGORY_ALIASES)) {
    if (aliases.some((alias) => key.includes(alias))) return id;
  }
  return null;
}

export function parsePackage(text) {
  if (!text) return null;
  const match = String(text).match(SIZE_PATTERN);
  if (!match) return null;
  const quantity = Number(match[1]);
  const unit = normalizeUnit(match[2]);
  if (!Number.isFinite(quantity) || quantity <= 0 || !unit) return null;
  return { quantity, unit };
}

const round = (value) => Math.round(value * 10000) / 10000;

export function unitPrice(price, quantity, unit) {
  if (!Number.isFinite(price) || !Number.isFinite(quantity) || quantity <= 0 || !unit) return null;
  if (WEIGHT_IN_OUNCES[unit]) {
    return { value: round(price / (quantity * WEIGHT_IN_OUNCES[unit])), unit: "oz" };
  }
  if (VOLUME_IN_FLUID_OUNCES[unit]) {
    return { value: round(price / (quantity * VOLUME_IN_FLUID_OUNCES[unit])), unit: "fl oz" };
  }
  if (unit === "ct") return { value: round(price / quantity), unit: "ct" };
  return null;
}

export function promotionType(description) {
  const text = String(description ?? "").toLowerCase();
  if (/bogo|buy one get one|buy 1 get 1/.test(text)) return "bogo";
  if (/\b\d+\s*for\s*\$/.test(text)) return "multi_buy";
  if (/digital coupon/.test(text)) return "coupon";
  if (/member|club price|circle offer|loyalty/.test(text)) return "member";
  if (/%\s*off|percent off/.test(text)) return "percent_off";
  if (/\$\s*\d+(\.\d+)?\s*off/.test(text)) return "amount_off";
  return "sale";
}

function toNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const parsed = Number(String(value).replace(/[^0-9.-]/g, ""));
  return Number.isFinite(parsed) ? parsed : null;
}

function clean(value) {
  const text = String(value ?? "").replace(/\s+/g, " ").trim();
  return text || null;
}

function dateOnly(value) {
  if (!value) return null;
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return null;
  return parsed.toISOString().slice(0, 10);
}

const slug = (value) =>
  String(value ?? "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

// Loose identity: same store, name and package. Used only to catch a record
// whose identifier changed between runs, so it is updated instead of duplicated.
export function softKey(deal) {
  return [deal.store_id, slug(deal.product_name), deal.package_quantity ?? "", slug(deal.package_unit)].join("|");
}

export function buildMatchKey(deal) {
  if (deal.external_id) {
    return `${deal.store_id}|${deal.location_id ?? "all"}|id:${slug(deal.external_id)}`;
  }
  return [
    deal.store_id,
    deal.location_id ?? "all",
    slug(deal.brand) || "unbranded",
    slug(deal.product_name),
    deal.package_quantity ?? "",
    slug(deal.package_unit),
  ]
    .filter((part) => part !== "")
    .join("|");
}

export function normalizeDeal(raw, storeId, sourceKind = "sample") {
  const packaged =
    raw.package_quantity && raw.package_unit
      ? { quantity: Number(raw.package_quantity), unit: normalizeUnit(raw.package_unit) }
      : parsePackage(raw.size ?? raw.package_size ?? raw.net_content);

  const salePrice = toNumber(raw.sale_price);
  const regularPrice = toNumber(raw.regular_price);
  const category = normalizeCategory(raw.category);
  const promotion = clean(raw.promotion_description);
  const promoType = promotionType(promotion);
  // A 2-for-$5 or buy-one-get-one price is not a single-item price, so no unit
  // price is calculated from it.
  const comparable = promoType !== "multi_buy" && promoType !== "bogo";
  const perUnit = packaged && comparable ? unitPrice(salePrice, packaged.quantity, packaged.unit) : null;

  const deal = {
    store_id: storeId,
    product_name: clean(raw.product_name),
    brand: clean(raw.brand),
    category,
    regular_price: regularPrice,
    sale_price: salePrice,
    currency: String(raw.currency ?? "USD").toUpperCase(),
    package_quantity: packaged?.quantity ?? null,
    package_unit: packaged?.unit ?? null,
    unit_price: perUnit?.value ?? null,
    unit_price_unit: perUnit?.unit ?? null,
    promotion_type: promoType,
    promotion_description: promotion,
    start_date: dateOnly(raw.start_date),
    expiration_date: dateOnly(raw.expiration_date),
    image_url: clean(raw.image_url),
    source_url: clean(raw.source_url),
    external_id: clean(raw.external_id),
    location_id: clean(raw.location_id),
    source_kind: sourceKind,
    sample: sourceKind === "sample",
    status: "active",
    last_checked: new Date().toISOString(),
  };

  deal.match_key = buildMatchKey(deal);
  return deal;
}

export function validateDeal(deal) {
  const errors = [];
  if (!deal.product_name) errors.push("missing product name");
  if (!STORE_IDS.includes(deal.store_id)) errors.push("unrecognised store");
  if (!DEAL_CATEGORIES.includes(deal.category)) errors.push("unrecognised category");
  if (!(deal.sale_price > 0)) errors.push("sale price is not a positive number");
  if (deal.regular_price !== null && deal.regular_price < deal.sale_price) {
    errors.push("sale price is higher than the regular price");
  }
  if (deal.sale_price > 500) errors.push("sale price is implausible");
  if (deal.currency !== "USD") errors.push("unknown currency");
  if (deal.expiration_date && Number.isNaN(new Date(deal.expiration_date).getTime())) {
    errors.push("invalid expiration date");
  }
  if (deal.image_url && !/^https?:\/\//.test(deal.image_url)) errors.push("unusable image url");
  if (deal.source_kind === "url" && !deal.source_url) errors.push("missing source url");
  if (deal.start_date && deal.expiration_date && deal.start_date > deal.expiration_date) {
    errors.push("start date is after the expiration date");
  }
  return { ok: errors.length === 0, errors };
}