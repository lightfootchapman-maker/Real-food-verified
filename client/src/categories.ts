import type { CategoryId, Place, PlaceCategory } from "./types";

export const CATEGORIES: {
  id: CategoryId;
  label: string;
  short: string;
  color: string;
}[] = [
  { id: "all", label: "All", short: "All", color: "#A0522D" },
  { id: "organic", label: "Organic Restaurants", short: "Organic", color: "#7A8450" },
  { id: "seed_oil_free", label: "Seed Oil Free", short: "Seed Oil Free", color: "#A0522D" },
  { id: "maybe", label: "Maybe Seed Oil Free", short: "Maybe", color: "#C47B2B" },
  { id: "raw_dairy", label: "Raw Dairy", short: "Raw Dairy", color: "#C4A574" },
  { id: "grass_fed_meat", label: "Grass-Fed Meat", short: "Grass-Fed", color: "#8B5E3C" },
  { id: "corn_soy_free", label: "Corn & Soy Free", short: "Corn & Soy Free", color: "#7A8450" },
  { id: "multi_category", label: "Multi-Category Farms", short: "Multi-Farm", color: "#A0522D" },
  { id: "organic_grocery", label: "Organic Grocery Stores", short: "Grocers", color: "#8B5E3C" },
  { id: "farmers_market", label: "Farmers Markets", short: "Markets", color: "#C47B2B" },
  { id: "bakery", label: "Bakeries", short: "Bakeries", color: "#B5653B" },
  { id: "refined_sugar_free", label: "Refined Sugar Free", short: "Sugar Free", color: "#8A6A3B" },
];

export const PLACE_CATEGORIES: {
  id: PlaceCategory;
  label: string;
  short: string;
  color: string;
}[] = [
  { id: "seed_oil_free", label: "Seed Oil Free", short: "Seed Oil Free", color: "#A0522D" },
  { id: "organic", label: "Organic", short: "Organic", color: "#7A8450" },
  { id: "farmers_market", label: "Farmers Market", short: "Market", color: "#C47B2B" },
  { id: "raw_dairy", label: "Raw Dairy", short: "Raw Dairy", color: "#C4A574" },
  { id: "organic_grocery", label: "Organic Grocery", short: "Grocery", color: "#8B5E3C" },
];

export function categoryLabel(id: PlaceCategory) {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

export function categoryColor(id: PlaceCategory) {
  return CATEGORIES.find((c) => c.id === id)?.color ?? "#A0522D";
}

export function placeBadges(place: Pick<Place, "categories" | "seedOilFreeLevel" | "organicStatus" | "venueType" | "refinedSugarFree" | "featured" | "source" | "highlights">) {
  const badges: { key: string; label: string; className: string }[] = [];
  if (place.seedOilFreeLevel === "Certified 100% Seed Oil Free") {
    badges.push({ key: "certified-sof", label: "Certified 100% Seed Oil Free", className: "badge-seed_oil_free" });
  } else if (place.seedOilFreeLevel === "100% Seed Oil Free" || place.categories.includes("seed_oil_free")) {
    badges.push({ key: "sof", label: place.seedOilFreeLevel || "Seed Oil Free", className: "badge-seed_oil_free" });
  }
  if (place.seedOilFreeLevel === "Maybe" || place.categories.includes("maybe")) {
    badges.push({ key: "maybe", label: "Maybe Seed Oil Free", className: "badge-maybe" });
  }
  if (place.organicStatus && place.organicStatus !== "Not Specified") {
    badges.push({ key: "organic-status", label: place.organicStatus, className: "badge-organic" });
  } else if (place.categories.includes("organic")) {
    badges.push({ key: "organic", label: "Organic Restaurants", className: "badge-organic" });
  }
  for (const cat of place.categories) {
    if (cat === "seed_oil_free" || cat === "maybe" || cat === "organic" || cat === "bakery" || cat === "refined_sugar_free") {
      continue;
    }
    badges.push({ key: cat, label: categoryLabel(cat), className: `badge-${cat}` });
  }
  if (place.venueType === "Bakery" || place.categories.includes("bakery")) {
    badges.push({ key: "bakery", label: "Bakery", className: "badge-bakery" });
  }
  if (
    place.refinedSugarFree === "Yes" ||
    place.refinedSugarFree === "Partial / Options" ||
    place.categories.includes("refined_sugar_free")
  ) {
    badges.push({
      key: "sugar",
      label: place.refinedSugarFree === "Partial / Options" ? "Refined sugar free options" : "Refined Sugar Free",
      className: "badge-refined_sugar_free",
    });
  }
  if (place.featured) badges.push({ key: "featured", label: "Featured", className: "badge-featured" });
  if (place.source === "osm") badges.push({ key: "live", label: "Live nearby", className: "badge-live" });
  if (place.source === "community") badges.push({ key: "community", label: "Verified Contributor", className: "badge-community" });
  if (place.source === "us-verified") badges.push({ key: "us", label: "US Verified", className: "badge-community" });
  if (place.source === "us-farm") badges.push({ key: "farm", label: "Verified Farm", className: "badge-community" });
  if (place.categories.includes("raw_dairy") && place.categories.includes("grass_fed_meat") && place.categories.includes("corn_soy_free")) {
    badges.push({ key: "triple", label: "Raw Dairy + Meat + Corn & Soy Free", className: "badge-featured" });
  }
  return badges;
}
