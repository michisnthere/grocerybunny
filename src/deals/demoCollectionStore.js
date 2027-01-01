import { normalizePreferences } from "../preferences/preferencesData.js";

const STORAGE_KEY = "grocery-bunny.latest-demo-collection.v1";

let memoryValue = null;

function readRaw() {
  if (typeof window === "undefined") return memoryValue;

  try {
    return window.sessionStorage.getItem(STORAGE_KEY) ?? memoryValue;
  } catch {
    return memoryValue;
  }
}

function isUsableDeal(item) {
  return (
    item &&
    typeof item === "object" &&
    typeof item.name === "string" &&
    item.name.trim().length > 0 &&
    typeof item.salePrice === "number" &&
    Number.isFinite(item.salePrice)
  );
}

function parseCollection(raw) {
  if (!raw || typeof raw !== "string") return null;

  try {
    const parsed = JSON.parse(raw);
    if (
      parsed &&
      parsed.isDemo === true &&
      Array.isArray(parsed.items) &&
      parsed.items.length > 0 &&
      parsed.items.every(isUsableDeal) &&
      parsed.preferences
    ) {
      return {
        ...parsed,
        preferences: normalizePreferences(parsed.preferences),
      };
    }
  } catch {
    return null;
  }

  return null;
}

export function saveLatestDemoCollection(collection) {
  const raw = JSON.stringify(collection);
  memoryValue = raw;

  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.setItem(STORAGE_KEY, raw);
  } catch {
    // The in-memory copy still supports the current tab.
  }
}

export function loadLatestDemoCollection() {
  return parseCollection(readRaw());
}

export function clearLatestDemoCollection() {
  memoryValue = null;

  if (typeof window === "undefined") return;

  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing else to clear when session storage is unavailable.
  }
}
