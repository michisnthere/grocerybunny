// Pure rules shared by the runner and the tests. No SDK, no network.

export const STALE_RATIO = 0.5;
export const MAX_BULK_UPDATES = 500;

const present = (value) => value !== null && value !== undefined && value !== "";

const PRESERVED_FIELDS = [
  "brand",
  "category",
  "package_quantity",
  "package_unit",
  "unit_price",
  "unit_price_unit",
  "image_url",
  "source_url",
  "external_id",
  "start_date",
  "promotion_description",
  "expiration_date",
  "location_id",
  "notes",
];

// A new record may be thinner than the one already stored: keep the known value
// instead of overwriting good data with a blank. Prices always come from the new run.
export function mergeDeal(existing, incoming) {
  const merged = { ...incoming };
  PRESERVED_FIELDS.forEach((field) => {
    if (!present(merged[field]) && present(existing[field])) merged[field] = existing[field];
  });
  return merged;
}

// Null when nothing can be decided: a missing date is never guessed into "expired".
export function expiryStatus(deal, today) {
  if (!deal.expiration_date) return null;
  return deal.expiration_date < today ? "expired" : null;
}

export function shouldMarkStale({ validCount, existingCount }) {
  if (validCount === 0 || existingCount === 0) return false;
  return validCount >= Math.ceil(existingCount * STALE_RATIO);
}

export function isSharpDrop({ validCount, existingCount }) {
  return existingCount >= 5 && validCount < existingCount * STALE_RATIO;
}

export function runStatus({ retrieved, valid, rejected }) {
  if (retrieved === 0 || valid === 0) return "needs_attention";
  return rejected > valid ? "partial" : "success";
}

export function isStaleRecord(deal, today, maxAgeDays = 7) {
  if (!deal.last_checked) return true;
  const age = (new Date(today).getTime() - new Date(deal.last_checked).getTime()) / 86400000;
  return age > maxAgeDays;
}

const PRIVATE_HOST = [
  /^10\./,
  /^127\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
];

// A configured source is fetched by the server, so it must be a public https host.
export function isPublicFeedUrl(value) {
  if (!value) return false;
  let url;
  try {
    url = new URL(value);
  } catch {
    return false;
  }
  if (url.protocol !== "https:") return false;
  const host = url.hostname.toLowerCase();
  if (!host || host === "localhost" || host.endsWith(".local") || host.endsWith(".internal")) return false;
  if (host.startsWith("[") || host.includes(":")) return false;
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(host)) return false;
  return !PRIVATE_HOST.some((pattern) => pattern.test(host));
}