import { useEffect } from "react";
import { useStored } from "@/lib/useStored";

export const DEFAULT_SETTINGS = {
  theme: "garden",
  currency: "USD",
  unit: "lb",
  highlightLowest: true,
  showUnit: true,
  showSavings: true,
};

export function useSettings() {
  const [settings, setSettings, loaded] = useStored("gb.settings.v1", DEFAULT_SETTINGS);

  useEffect(() => {
    if (!loaded) return;
    document.documentElement.dataset.theme = settings.theme === "garden" ? "" : settings.theme;
  }, [settings.theme, loaded]);

  const update = (patch) => setSettings((prev) => ({ ...prev, ...patch }));

  return { settings, update, loaded };
}