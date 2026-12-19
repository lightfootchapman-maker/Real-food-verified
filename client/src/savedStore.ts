export const DEFAULT_COLLECTIONS = [
  "Restaurants",
  "Products",
  "Farms",
  "Ranches",
  "Raw milk",
  "Grocery stores",
];

const LEGACY_COLLECTION_MAP: Record<string, string> = {
  "Restaurants to try": "Restaurants",
  "Local farms": "Farms",
  "Raw milk locations": "Raw milk",
  "Weekly groceries": "Grocery stores",
};

export type SavedState = {
  ids: string[];
  collections: Record<string, string[]>;
};

const SAVE_KEY = "real-food-verified-saved";
const COLLECTION_KEY = "real-food-verified-collections";

function migrateCollections(collections: Record<string, string[]>) {
  const next: Record<string, string[]> = {};
  for (const [name, ids] of Object.entries(collections || {})) {
    const mapped = LEGACY_COLLECTION_MAP[name] || name;
    next[mapped] = [...new Set([...(next[mapped] || []), ...(Array.isArray(ids) ? ids : [])])];
  }
  for (const name of DEFAULT_COLLECTIONS) {
    if (!next[name]) next[name] = [];
  }
  return next;
}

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
  return { ids, collections: migrateCollections(collections) };
}

export function persistSavedState(state: SavedState) {
  localStorage.setItem(SAVE_KEY, JSON.stringify(state.ids));
  localStorage.setItem(COLLECTION_KEY, JSON.stringify(state.collections));
}

export function suggestedCollection(categories: string[], name = "") {
  if (categories.includes("product")) return "Products";
  if (categories.includes("raw_dairy")) return "Raw milk";
  if (categories.includes("organic_grocery")) return categories.length === 1 && categories[0] === "organic_grocery" ? "Grocery stores" : "Products";
  if (/\branch\b|\bcattle\b/i.test(name)) return "Ranches";
  if (categories.includes("farm") || categories.includes("grass_fed_beef") || categories.includes("grass_fed_meat") || categories.includes("chicken") || categories.includes("pork")) {
    return "Farms";
  }
  return "Restaurants";
}

export function isDefaultCollection(name: string) {
  return DEFAULT_COLLECTIONS.includes(name);
}
