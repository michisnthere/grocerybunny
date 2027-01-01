import { useEffect, useState } from "react";
import {
  loadSavedCollections,
  subscribeSavedCollections,
} from "./savedCollectionsService.js";

export function useSavedCollections() {
  const [collections, setCollections] = useState(() => loadSavedCollections());

  useEffect(() => subscribeSavedCollections(setCollections), []);

  return [collections, setCollections];
}
