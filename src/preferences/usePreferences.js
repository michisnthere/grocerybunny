import { useEffect, useState } from "react";
import { createEmptyPreferences } from "./preferencesData.js";
import { loadPreferences, subscribePreferences } from "./preferencesService.js";

export function usePreferences() {
  const [preferences, setPreferences] = useState(createEmptyPreferences);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let active = true;

    loadPreferences().then((loaded) => {
      if (!active) return;
      setPreferences(loaded);
      setIsLoading(false);
    });

    const unsubscribe = subscribePreferences((next) => {
      if (active) setPreferences(next);
    });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  return { preferences, isLoading };
}
