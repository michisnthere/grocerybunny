import { clonePreferences, createEmptyPreferences, normalizePreferences } from "./preferencesData.js";

export const PREFERENCES_STORAGE_KEY = "grocery-bunny.preferences.v1";

let memoryValue = null;
const listeners = new Set();

const storageAdapter = {
  read() {
    if (typeof window === "undefined") return memoryValue;

    try {
      return window.localStorage.getItem(PREFERENCES_STORAGE_KEY) ?? memoryValue;
    } catch {
      return memoryValue;
    }
  },
  write(serialized) {
    memoryValue = serialized;

    if (typeof window === "undefined") return;

    try {
      window.localStorage.setItem(PREFERENCES_STORAGE_KEY, serialized);
    } catch {
      // The in-memory copy still works for this page session.
    }
  },
  clear() {
    memoryValue = null;

    if (typeof window === "undefined") return;

    try {
      window.localStorage.removeItem(PREFERENCES_STORAGE_KEY);
    } catch {
      // Nothing else to clear when browser storage is unavailable.
    }
  },
};

function parseStoredPreferences(raw) {
  if (!raw) return createEmptyPreferences();

  try {
    return normalizePreferences(JSON.parse(raw));
  } catch {
    return createEmptyPreferences();
  }
}

function notifyListeners(preferences) {
  for (const listener of listeners) {
    listener(clonePreferences(preferences));
  }
}

export async function loadPreferences() {
  return parseStoredPreferences(storageAdapter.read());
}

export async function savePreferences(preferences) {
  const normalized = normalizePreferences(preferences);
  storageAdapter.write(JSON.stringify(normalized));
  notifyListeners(normalized);
  return clonePreferences(normalized);
}

export async function resetPreferences() {
  storageAdapter.clear();
  const empty = createEmptyPreferences();
  notifyListeners(empty);
  return clonePreferences(empty);
}

export function subscribePreferences(listener) {
  listeners.add(listener);

  const handleStorage = (event) => {
    if (event.key !== PREFERENCES_STORAGE_KEY) return;
    loadPreferences().then((next) => listener(clonePreferences(next)));
  };

  if (typeof window !== "undefined") {
    window.addEventListener("storage", handleStorage);
  }

  return () => {
    listeners.delete(listener);

    if (typeof window !== "undefined") {
      window.removeEventListener("storage", handleStorage);
    }
  };
}
