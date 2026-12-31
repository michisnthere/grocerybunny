import { STORES } from "@/data/grocery";
import { collect } from "./adapters.server";
import { STORE_IDS, normalizeDeal, softKey, validateDeal } from "./normalize";
import {
  MAX_BULK_UPDATES,
  expiryStatus,
  isSharpDrop,
  mergeDeal,
  runStatus,
  shouldMarkStale,
} from "./rules";

const MAX_DEALS_PER_RUN = 500;
const MAX_RUNS_SHOWN = 30;
const LOCK_MS = 3 * 60 * 1000;
const STALE_AFTER_DAYS = 7;

const rows = (result) => (Array.isArray(result) ? result : (result?.items ?? []));
const today = () => new Date().toISOString().slice(0, 10);
const iso = (date = new Date()) => date.toISOString();

export async function getSource(db, storeId) {
  const [source] = rows(await db.entities.StoreSource.filter({ store_id: storeId }, { limit: 1 }));
  return source ?? null;
}

export async function saveSource(db, { storeId, kind, feedUrl }) {
  const existing = await getSource(db, storeId);
  const payload = {
    store_id: storeId,
    kind,
    feed_url: kind === "url" ? (feedUrl ?? "").trim() : "",
    enabled: kind !== "none",
  };
  if (existing) return db.entities.StoreSource.update(existing.id, payload);
  return db.entities.StoreSource.create(payload);
}

// A conditional update is the claim: of two callers at the same moment only one
// sees updated === 1, and the lock expires on its own if a run dies.
async function claimLock(db, sourceId) {
  const result = await db.entities.StoreSource.updateMany(
    {
      id: sourceId,
      $or: [
        { locked_until: { $exists: false } },
        { locked_until: null },
        { locked_until: { $lt: iso() } },
      ],
    },
    { $set: { locked_until: iso(new Date(Date.now() + LOCK_MS)) } },
  );
  return Number(result?.updated ?? 0) === 1;
}

const releaseLock = (db, sourceId) =>
  db.entities.StoreSource.updateMany({ id: sourceId }, { $unset: { locked_until: "" } });

const recordRun = (db, data) => db.entities.ScrapeRun.create({ finished_at: iso(), ...data });

const skippedRun = (storeId, startedAt, started) => ({
  store_id: storeId,
  status: "skipped",
  started_at: startedAt,
  finished_at: iso(),
  duration_ms: Date.now() - started,
  retrieved: 0,
  valid: 0,
  rejected: 0,
  created: 0,
  updated: 0,
  expired: 0,
  message: "A run for this store is already in progress, so this request was skipped.",
});

export async function runStoreScrape(db, storeId) {
  const startedAt = iso();
  const started = Date.now();
  const source = await getSource(db, storeId);
  const base = {
    store_id: storeId,
    started_at: startedAt,
    source_kind: source?.kind ?? "none",
    sample: source?.kind === "sample",
  };
  const empty = { retrieved: 0, valid: 0, rejected: 0, created: 0, updated: 0, expired: 0 };

  if (!source || source.kind === "none" || (source.kind === "url" && !source.feed_url)) {
    return recordRun(db, {
      ...base,
      ...empty,
      status: "not_configured",
      duration_ms: Date.now() - started,
      message: "No permitted source configured. Nothing was collected and existing records were kept.",
    });
  }

  if (!(await claimLock(db, source.id))) return skippedRun(storeId, startedAt, started);

  try {
    return await executeRun(db, { storeId, source, base, started });
  } finally {
    await releaseLock(db, source.id);
  }
}

async function executeRun(db, { storeId, source, base, started }) {
  const empty = { retrieved: 0, valid: 0, rejected: 0, created: 0, updated: 0, expired: 0 };

  let raw;
  try {
    raw = await collect(storeId, source);
  } catch (error) {
    return recordRun(db, {
      ...base,
      ...empty,
      status: "failed",
      duration_ms: Date.now() - started,
      message: `Source request failed (${error.message}). Existing records were kept and nothing was marked expired.`,
    });
  }

  if (!raw.length) {
    return recordRun(db, {
      ...base,
      ...empty,
      status: "needs_attention",
      duration_ms: Date.now() - started,
      message: "The source responded but returned no products. Nothing was changed.",
    });
  }

  const valid = [];
  const rejected = [];
  raw.slice(0, MAX_DEALS_PER_RUN).forEach((item) => {
    const deal = normalizeDeal(item, storeId, source.kind);
    const check = validateDeal(deal);
    if (check.ok) valid.push(deal);
    else rejected.push(`${deal.product_name || "unnamed record"} (${check.errors.join(", ")})`);
  });

  const unique = new Map();
  valid.forEach((deal) => {
    if (!unique.has(deal.match_key)) unique.set(deal.match_key, deal);
  });

  const existing = rows(await db.entities.Deal.filter({ store_id: storeId }, { limit: MAX_DEALS_PER_RUN }));
  const byKey = new Map(existing.map((deal) => [deal.match_key, deal]));
  const bySoft = new Map(existing.map((deal) => [softKey(deal), deal]));
  const matched = new Set();
  const day = today();

  const toCreate = [];
  const toUpdate = [];
  unique.forEach((deal, key) => {
    const current = byKey.get(key) ?? bySoft.get(softKey(deal));
    if (current) {
      matched.add(current.id);
      const merged = mergeDeal(current, deal);
      toUpdate.push({ id: current.id, ...merged, status: expiryStatus(merged, day) ?? "active" });
    } else {
      toCreate.push({ ...deal, status: expiryStatus(deal, day) ?? "active" });
    }
  });

  if (toCreate.length) await db.entities.Deal.bulkCreate(toCreate.slice(0, MAX_DEALS_PER_RUN));
  if (toUpdate.length) await db.entities.Deal.bulkUpdate(toUpdate.slice(0, MAX_DEALS_PER_RUN));

  const sharpDrop = isSharpDrop({ validCount: unique.size, existingCount: existing.length });

  const stale = shouldMarkStale({ validCount: unique.size, existingCount: existing.length })
    ? existing
        .filter((deal) => !matched.has(deal.id) && deal.source_kind === source.kind && deal.status === "active")
        .slice(0, MAX_BULK_UPDATES)
    : [];
  if (stale.length) {
    await db.entities.Deal.bulkUpdate(stale.map((deal) => ({ id: deal.id, status: "unverified" })));
  }

  const expired = existing
    .filter(
      (deal) =>
        !matched.has(deal.id) &&
        deal.expiration_date &&
        deal.expiration_date < day &&
        deal.status !== "expired",
    )
    .slice(0, MAX_BULK_UPDATES);
  if (expired.length) {
    await db.entities.Deal.bulkUpdate(expired.map((deal) => ({ id: deal.id, status: "expired" })));
  }

  const status = sharpDrop
    ? "needs_attention"
    : runStatus({ retrieved: raw.length, valid: unique.size, rejected: rejected.length });

  const message = unique.size === 0
    ? "Every retrieved record failed validation, so nothing was saved."
    : sharpDrop
      ? `Only ${unique.size} deals came back against ${existing.length} already stored. Records were kept as they were and nothing was marked stale.`
      : rejected.length
        ? `${rejected.length} record(s) rejected: ${rejected.slice(0, 3).join("; ")}`
        : `${unique.size} deal(s) verified against the source.`;

  return recordRun(db, {
    ...base,
    status,
    message,
    retrieved: raw.length,
    valid: unique.size,
    rejected: rejected.length,
    created: toCreate.length,
    updated: toUpdate.length,
    expired: expired.length,
    duration_ms: Date.now() - started,
  });
}

export async function runAllScrapes(db) {
  const runs = [];
  for (const storeId of STORE_IDS) {
    runs.push(await runStoreScrape(db, storeId));
  }
  return runs;
}

export async function pipelineSnapshot(db) {
  const sources = rows(await db.entities.StoreSource.list({ limit: 50 }));
  const runs = rows(await db.entities.ScrapeRun.list({ sort: "-created_date", limit: MAX_RUNS_SHOWN }));
  const staleCutoff = iso(new Date(Date.now() - STALE_AFTER_DAYS * 86400000));

  const stores = [];
  for (const store of STORES) {
    const active = await db.entities.Deal.count({ store_id: store.id, status: "active" });
    const total = await db.entities.Deal.count({ store_id: store.id });
    stores.push({
      id: store.id,
      name: store.name,
      active,
      total,
      source: sources.find((item) => item.store_id === store.id) ?? null,
      lastRun: runs.find((run) => run.store_id === store.id) ?? null,
    });
  }

  const staleActive = await db.entities.Deal.count({
    status: "active",
    last_checked: { $lt: staleCutoff },
  });

  return {
    stores,
    runs,
    totals: {
      active: stores.reduce((sum, store) => sum + store.active, 0),
      records: stores.reduce((sum, store) => sum + store.total, 0),
      configured: stores.filter((store) => store.source && store.source.kind !== "none").length,
      staleActive,
      staleAfterDays: STALE_AFTER_DAYS,
    },
  };
}