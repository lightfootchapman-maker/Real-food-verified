import type { CategoryId, PlaceCategory } from "./types";

export const CATEGORIES: {
  id: CategoryId;
  label: string;
  short: string;
  color: string;
}[] = [
  { id: "all", label: "All", short: "All", color: "#A0522D" },
  { id: "organic", label: "Organic Restaurants", short: "Organic", color: "#7A8450" },
  { id: "seed_oil_free", label: "Seed Oil Free", short: "Seed Oil Free", color: "#A0522D" },
  { id: "raw_dairy", label: "Raw Dairy", short: "Raw Dairy", color: "#C4A574" },
  { id: "organic_grocery", label: "Organic Grocery Stores", short: "Grocers", color: "#8B5E3C" },
  { id: "farmers_market", label: "Farmers Markets", short: "Markets", color: "#C47B2B" },
];

export const PLACE_CATEGORIES = CATEGORIES.filter((c) => c.id !== "all") as {
  id: PlaceCategory;
  label: string;
  short: string;
  color: string;
}[];

export function categoryLabel(id: PlaceCategory) {
  return PLACE_CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

export function categoryColor(id: PlaceCategory) {
  return PLACE_CATEGORIES.find((c) => c.id === id)?.color ?? "#A0522D";
}
