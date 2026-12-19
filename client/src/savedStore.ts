export const DEFAULT_COLLECTIONS = [
  "Restaurants to try",
  "Local farms",
  "Raw milk locations",
  "Weekly groceries",
];

export type SavedState = {
  ids: string[];
  collections: Record<string, string[]>;
};

const SAVE_KEY = "real-food-verified-saved";
const COLLECTION_KEY = "real-food-verified-collections";

export function loadSavedState(): SavedState {
  let ids: string[] = [];
  try {
    const raw = JSON.parse(localStorage.getItem(SAVE_KEY) || "[]");
    ids = Array.isArray(raw) ? raw : [];
  } catch {
    ids = [];
  }
  let collections: Record<string, string[]> = {};
  try {
    collections = JSON.parse(localStorage.getItem(COLLECTION_KEY) || "{}");
  } catch {
    collections = {};
  }
  for (const name of DEFAULT_COLLECTIONS) {
    if (!collections[name]) collections[name] = [];
  }
  return { ids, collections };
}

export function persistSavedState(state: SavedState) {
  localStorage.setItem(SAVE_KEY, JSON.stringify(state.ids));
  localStorage.setItem(COLLECTION_KEY, JSON.stringify(state.collections));
}

export function suggestedCollection(categories: string[]) {
  if (categories.includes("raw_dairy")) return "Raw milk locations";
  if (categories.includes("organic_grocery")) return "Weekly groceries";
  if (categories.includes("farm") || categories.includes("grass_fed_beef") || categories.includes("chicken") || categories.includes("pork")) {
    return "Local farms";
  }
  return "Restaurants to try";
}
