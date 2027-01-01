// Saved collections persistence boundary for FE6.
//
// Temporary prototype persistence: saved collections are stored with
// localStorage in this browser only. They are not tied to an account, are not
// encrypted, and do not sync across devices or browsers. Replace this module
// with authenticated backend storage later; React components should keep using
// these functions rather than touching browser storage directly.

import { normalizePreferences } from "../preferences/preferencesData.js";
import {
  createDefaultCollectionName,
  createSavedCollectionSnapshot,
  getSourceCollectionKey,
  normalizeCollectionName,
} from "./collectionSnapshot.js";

export const SAVED_COLLECTIONS_STORAGE_KEY = "grocery-bunny.saved-collections.v1";

let memoryRaw = null;
let memoryIsAuthoritative = false;

function getStorage() {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage ?? null;
  } catch {
    return null;
  }
}

function readRaw() {
  const storage = getStorage();
  if (storage && !memoryIsAuthoritative) {
    try {
      const raw = storage.getItem(SAVED_COLLECTIONS_STORAGE_KEY);
      if (raw !== null) return raw;
    } catch {
      // Fall back to the in-memory copy when storage access fails.
    }
  }
  return memoryRaw;
}

function writeRaw(raw) {
  memoryRaw = raw;
  const storage = getStorage();
  if (!storage) return;

  try {
    storage.setItem(SAVED_COLLECTIONS_STORAGE_KEY, raw);
    memoryIsAuthoritative = false;
  } catch {
    // The in-memory copy becomes the source until a write succeeds again.
    memoryIsAuthoritative = true;
  }
}

function isUsableSavedItem(item) {
  return (
    item &&
    typeof item === "object" &&
    typeof item.name === "string" &&
    item.name.trim().length > 0 &&
    typeof item.salePrice === "number" &&
    Number.isFinite(item.salePrice)
  );
}

function normalizeSavedRecord(item) {
  if (!item || typeof item !== "object") return null;
  if (typeof item.id !== "string" || !item.id.trim()) return null;
  if (!Array.isArray(item.items)) return null;

  const items = item.items.filter(isUsableSavedItem).map((deal) => ({
    ...deal,
    id: typeof deal.id === "string" && deal.id.trim() ? deal.id : deal.name.trim(),
  }));

  if (items.length === 0) return null;

  return {
    ...item,
    name: normalizeCollectionName(item.name) || "Saved demo collection",
    savedAt: typeof item.savedAt === "string" ? item.savedAt : null,
    preferences: normalizePreferences(item.preferences),
    items,
  };
}

function parseCollections(raw) {
  if (!raw || typeof raw !== "string") return [];

  try {
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];

    return parsed
      .map(normalizeSavedRecord)
      .filter(Boolean)
      .sort((a, b) => {
        const timeA = Date.parse(a.savedAt ?? "") || 0;
        const timeB = Date.parse(b.savedAt ?? "") || 0;
        return timeB - timeA;
      });
  } catch {
    return [];
  }
}

function persist(collections) {
  writeRaw(JSON.stringify(collections));
  return collections;
}

export function loadSavedCollections() {
  return parseCollections(readRaw());
}

export function getSavedCollection(id) {
  if (typeof id !== "string" || !id) return null;
  return loadSavedCollections().find((collection) => collection.id === id) ?? null;
}

export function findSavedCollectionBySourceId(sourceCollectionId) {
  if (typeof sourceCollectionId !== "string" || !sourceCollectionId) return null;
  return (
    loadSavedCollections().find(
      (collection) =>
        collection.sourceCollectionId === sourceCollectionId ||
        collection.sourceCollectionKey === sourceCollectionId,
    ) ?? null
  );
}

// Saves a snapshot of the generated collection. Saving the same generated
// collection again returns the existing saved record instead of a duplicate.
export function saveGeneratedCollection(collection, options = {}) {
  if (!collection || !Array.isArray(collection.items) || collection.items.length === 0) {
    return {
      ok: false,
      reason: "empty-collection",
      collections: loadSavedCollections(),
    };
  }

  const collections = loadSavedCollections();
  const sourceKey = getSourceCollectionKey(collection);
  const existing = collections.find(
    (saved) =>
      saved.sourceCollectionKey === sourceKey ||
      (collection.id && saved.sourceCollectionId === collection.id),
  );

  if (existing) {
    return {
      ok: true,
      duplicate: true,
      collection: existing,
      collections,
    };
  }

  const requestedName = normalizeCollectionName(options.name);
  const name =
    requestedName ||
    createDefaultCollectionName(
      collection,
      collections.map((saved) => saved.name),
    );
  const snapshot = createSavedCollectionSnapshot(collection, {
    name,
    savedAt: options.savedAt ?? new Date().toISOString(),
  });
  const updated = persist([snapshot, ...collections]);

  return {
    ok: true,
    duplicate: false,
    collection: snapshot,
    collections: updated,
  };
}

export function renameSavedCollection(id, name) {
  const normalizedName = normalizeCollectionName(name);
  const collections = loadSavedCollections();

  if (!normalizedName) {
    return { ok: false, reason: "empty-name", collections };
  }

  const index = collections.findIndex((collection) => collection.id === id);
  if (index === -1) {
    return { ok: false, reason: "not-found", collections };
  }

  const updated = collections.map((collection, currentIndex) =>
    currentIndex === index ? { ...collection, name: normalizedName } : collection,
  );
  persist(updated);

  return {
    ok: true,
    collection: updated[index],
    collections: updated,
  };
}

export function deleteSavedCollection(id) {
  const collections = loadSavedCollections();
  const updated = collections.filter((collection) => collection.id !== id);
  const deleted = updated.length !== collections.length;

  if (deleted) persist(updated);

  return {
    deleted,
    collections: deleted ? updated : collections,
  };
}

// Keeps open views in sync when another browser tab changes saved collections.
export function subscribeSavedCollections(listener) {
  if (typeof window === "undefined" || typeof listener !== "function") return () => {};

  const handleStorage = (event) => {
    if (
      event.key !== SAVED_COLLECTIONS_STORAGE_KEY &&
      event.key !== null
    ) {
      return;
    }
    memoryIsAuthoritative = false;
    listener(loadSavedCollections());
  };

  window.addEventListener("storage", handleStorage);
  return () => window.removeEventListener("storage", handleStorage);
}

// Test helper for clearing prototype browser storage.
export function clearAllSavedCollections() {
  persist([]);
  return [];
}
