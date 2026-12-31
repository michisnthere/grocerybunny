import test from "node:test";
import assert from "node:assert/strict";
import {
  buildMatchKey,
  normalizeDeal,
  parsePackage,
  softKey,
  unitPrice,
  validateDeal,
} from "../src/lib/scraping/normalize.js";
import {
  expiryStatus,
  isPublicFeedUrl,
  isSharpDrop,
  isStaleRecord,
  mergeDeal,
  runStatus,
  shouldMarkStale,
} from "../src/lib/scraping/rules.js";

const marianosRecord = {
  product_name: "Organic Strawberries, 1 lb",
  brand: "Driscoll's",
  category: "Fruits & Vegetables",
  regular_price: "4.99",
  sale_price: "2.49",
  size: "1 lb",
  promotion_description: "Weekly special",
  expiration_date: "2027-01-05",
  external_id: "mar-88121",
};

test("normalises a store-shaped record into the standard deal model", () => {
  const deal = normalizeDeal(marianosRecord, "marianos", "sample");
  assert.equal(deal.category, "produce");
  assert.equal(deal.package_quantity, 1);
  assert.equal(deal.package_unit, "lb");
  assert.equal(deal.unit_price, 0.1556);
  assert.equal(deal.unit_price_unit, "oz");
  assert.equal(deal.promotion_type, "sale");
  assert.equal(deal.status, "active");
  assert.match(deal.match_key, /^marianos\|all\|id:mar-88121$/);
  assert.equal(validateDeal(deal).ok, true);
});

test("rejects records that would corrupt the catalog", () => {
  const noPrice = normalizeDeal({ ...marianosRecord, sale_price: null }, "marianos", "sample");
  assert.equal(validateDeal(noPrice).ok, false);
  assert.match(validateDeal(noPrice).errors.join(" "), /sale price/);

  const noName = normalizeDeal({ ...marianosRecord, product_name: "  " }, "marianos", "sample");
  assert.match(validateDeal(noName).errors.join(" "), /product name/);

  const aboveRegular = normalizeDeal({ ...marianosRecord, sale_price: "6.99" }, "marianos", "sample");
  assert.match(validateDeal(aboveRegular).errors.join(" "), /higher than the regular price/);

  const unknownCategory = normalizeDeal({ ...marianosRecord, category: "unknown aisle" }, "marianos", "sample");
  assert.match(validateDeal(unknownCategory).errors.join(" "), /category/);

  const backwards = normalizeDeal(
    { ...marianosRecord, start_date: "2027-02-01", expiration_date: "2027-01-01" },
    "marianos",
    "sample",
  );
  assert.match(validateDeal(backwards).errors.join(" "), /start date/);

  const unknownStore = normalizeDeal(marianosRecord, "aldi", "sample");
  assert.match(validateDeal(unknownStore).errors.join(" "), /store/);
});

test("a multi-buy price never becomes a per-item unit price", () => {
  const deal = normalizeDeal(
    { ...marianosRecord, promotion_description: "2 for $5", sale_price: "5.00", size: "1 lb" },
    "marianos",
    "sample",
  );
  assert.equal(deal.promotion_type, "multi_buy");
  assert.equal(deal.unit_price, null);
  assert.equal(deal.sale_price, 5);

  const bogo = normalizeDeal(
    { ...marianosRecord, promotion_description: "Buy one get one free" },
    "marianos",
    "sample",
  );
  assert.equal(bogo.promotion_type, "bogo");
  assert.equal(bogo.unit_price, null);
});

test("match keys separate distinct products and stay stable across runs", () => {
  const base = normalizeDeal(marianosRecord, "marianos", "sample");
  const repeat = normalizeDeal(marianosRecord, "marianos", "sample");
  assert.equal(base.match_key, repeat.match_key);

  const otherSize = normalizeDeal(
    { ...marianosRecord, size: "2 lb", external_id: "mar-77000" },
    "marianos",
    "sample",
  );
  assert.notEqual(base.match_key, otherSize.match_key);

  // A product identifier outranks a changed size label: same id, same record.
  const relabelled = normalizeDeal({ ...marianosRecord, size: "2 lb" }, "marianos", "sample");
  assert.equal(base.match_key, relabelled.match_key);

  const noIdentifier = normalizeDeal({ ...marianosRecord, external_id: null }, "marianos", "sample");
  const sameProduct = normalizeDeal({ ...marianosRecord, external_id: null }, "marianos", "sample");
  assert.equal(noIdentifier.match_key, sameProduct.match_key);
  assert.match(noIdentifier.match_key, /organic-strawberries-1-lb/);

  const otherStore = normalizeDeal(marianosRecord, "target", "sample");
  assert.notEqual(base.match_key, otherStore.match_key);
});

test("soft key catches an identifier change so a repeat run updates instead of duplicating", () => {
  const before = normalizeDeal(marianosRecord, "marianos", "sample");
  const after = normalizeDeal({ ...marianosRecord, external_id: "mar-99999" }, "marianos", "sample");
  assert.notEqual(before.match_key, after.match_key);
  assert.equal(softKey(before), softKey(after));
});

test("repeat runs keep known values and take the new prices", () => {
  const stored = normalizeDeal(marianosRecord, "marianos", "sample");
  stored.image_url = "https://cdn.example/strawberries.jpg";
  stored.promotion_description = "Weekly special";
  stored.start_date = "2026-12-28";

  const incoming = normalizeDeal(
    { ...marianosRecord, sale_price: "1.99", image_url: null, promotion_description: null, start_date: null },
    "marianos",
    "sample",
  );

  const merged = mergeDeal(stored, incoming);
  assert.equal(merged.sale_price, 1.99);
  assert.equal(merged.image_url, "https://cdn.example/strawberries.jpg");
  assert.equal(merged.promotion_description, "Weekly special");
  assert.equal(merged.start_date, "2026-12-28");
  assert.equal(merged.unit_price, 0.1244);
});

test("expiry is only decided from a real date", () => {
  assert.equal(expiryStatus({ expiration_date: "2026-12-01" }, "2026-12-31"), "expired");
  assert.equal(expiryStatus({ expiration_date: "2027-01-05" }, "2026-12-31"), null);
  assert.equal(expiryStatus({ expiration_date: null }, "2026-12-31"), null);
});

test("a sharp drop in results does not mark stored deals stale", () => {
  assert.equal(shouldMarkStale({ validCount: 2, existingCount: 40 }), false);
  assert.equal(shouldMarkStale({ validCount: 0, existingCount: 40 }), false);
  assert.equal(shouldMarkStale({ validCount: 38, existingCount: 40 }), true);
  assert.equal(shouldMarkStale({ validCount: 5, existingCount: 0 }), false);
  assert.equal(isSharpDrop({ validCount: 2, existingCount: 40 }), true);
  assert.equal(isSharpDrop({ validCount: 38, existingCount: 40 }), false);
});

test("run status reflects what actually came back", () => {
  assert.equal(runStatus({ retrieved: 0, valid: 0, rejected: 0 }), "needs_attention");
  assert.equal(runStatus({ retrieved: 5, valid: 0, rejected: 5 }), "needs_attention");
  assert.equal(runStatus({ retrieved: 5, valid: 4, rejected: 1 }), "success");
  assert.equal(runStatus({ retrieved: 5, valid: 2, rejected: 3 }), "partial");
});

test("configured feeds must be public https addresses", () => {
  assert.equal(isPublicFeedUrl("https://store.example/weekly.json"), true);
  assert.equal(isPublicFeedUrl("http://store.example/weekly.json"), false);
  assert.equal(isPublicFeedUrl("https://localhost/weekly.json"), false);
  assert.equal(isPublicFeedUrl("https://127.0.0.1/weekly.json"), false);
  assert.equal(isPublicFeedUrl("https://192.168.1.10/weekly.json"), false);
  assert.equal(isPublicFeedUrl("https://10.0.0.5/weekly.json"), false);
  assert.equal(isPublicFeedUrl("https://169.254.169.254/latest/meta-data"), false);
  assert.equal(isPublicFeedUrl("https://printer.local/weekly.json"), false);
  assert.equal(isPublicFeedUrl("not a url"), false);
  assert.equal(isPublicFeedUrl(""), false);
});

test("unit prices convert weight, volume and counts correctly", () => {
  assert.equal(unitPrice(4, 16, "oz").value, 0.25);
  assert.equal(unitPrice(4, 1, "lb").value, 0.25);
  assert.equal(unitPrice(5.4, 24, "oz").value, 0.225);
  assert.deepEqual(unitPrice(4.29, 64, "fl oz"), { value: 0.067, unit: "fl oz" });
  assert.deepEqual(unitPrice(3.48, 12, "ct"), { value: 0.29, unit: "ct" });
  assert.equal(unitPrice(4, 0, "oz"), null);
});

test("package sizes parse from the text stores publish", () => {
  assert.deepEqual(parsePackage("8.5 oz"), { quantity: 8.5, unit: "oz" });
  assert.deepEqual(parsePackage("12 ct"), { quantity: 12, unit: "ct" });
  assert.deepEqual(parsePackage("64 fl oz"), { quantity: 64, unit: "fl oz" });
  assert.deepEqual(parsePackage("3 lb bag"), { quantity: 3, unit: "lb" });
  assert.equal(parsePackage("family size"), null);
});

test("records untouched for longer than the freshness window are recognisable", () => {
  assert.equal(isStaleRecord({ last_checked: "2026-12-30T00:00:00.000Z" }, "2026-12-31"), false);
  assert.equal(isStaleRecord({ last_checked: "2026-12-01T00:00:00.000Z" }, "2026-12-31"), true);
  assert.equal(isStaleRecord({}, "2026-12-31"), true);
});

test("buildMatchKey does not merge different brands or packages", () => {
  const a = { store_id: "target", brand: "Store brand", product_name: "Whole Milk", package_quantity: 64, package_unit: "fl oz" };
  const b = { ...a, brand: "Organic Valley" };
  const c = { ...a, package_quantity: 32 };
  assert.notEqual(buildMatchKey(a), buildMatchKey(b));
  assert.notEqual(buildMatchKey(a), buildMatchKey(c));
});