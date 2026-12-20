import { evidenceLevel } from "./evidence";
import type { CategoryId, Place, PlaceCategory } from "./types";

export const CATEGORIES: {
  id: CategoryId;
  label: string;
  short: string;
  color: string;
}[] = [
  { id: "all", label: "All", short: "All", color: "#A45D3F" },
  { id: "organic", label: "Organic Restaurants", short: "Organic", color: "#2F6F45" },
  { id: "seed_oil_free", label: "Seed Oil Free", short: "Seed Oil Free", color: "#B4532A" },
  { id: "maybe", label: "Unconfirmed Seed Oil Status", short: "Unconfirmed", color: "#8A4C30" },
  { id: "raw_dairy", label: "Raw Milk", short: "Raw Milk", color: "#1D4B73" },
  { id: "farm", label: "Local Farms", short: "Farms", color: "#265337" },
  { id: "grass_fed_beef", label: "Grass-fed and grass-finished", short: "Grass-fed", color: "#2B1D16" },
  { id: "pork", label: "Pork", short: "Pork", color: "#2B1D16" },
  { id: "chicken", label: "Chicken & Eggs", short: "Eggs", color: "#38241A" },
  { id: "grass_fed_meat", label: "Grass-fed and grass-finished", short: "Grass-fed", color: "#2B1D16" },
  { id: "corn_soy_free", label: "Corn & Soy Free", short: "Corn & Soy Free", color: "#6E2F4A" },
  { id: "game_meat", label: "Wild/Pasture Game Meat", short: "Game Meat", color: "#2B1D16" },
  { id: "multi_category", label: "Multi-Category Farms", short: "Multi-Farm", color: "#265337" },
  { id: "organic_grocery", label: "Organic Grocery Stores", short: "Grocers", color: "#B07A28" },
  { id: "farmers_market", label: "Farmers Markets", short: "Markets", color: "#5E6A3C" },
  { id: "bakery", label: "Bakeries", short: "Bakeries", color: "#8A4C30" },
  { id: "refined_sugar_free", label: "Refined Sugar Free", short: "Sugar Free", color: "#8A4C30" },
  { id: "rfv_verified", label: "RFV Verified", short: "Verified", color: "#5C6B76" },
];

export const PLACE_CATEGORIES: {
  id: PlaceCategory;
  label: string;
  short: string;
  color: string;
}[] = [
  { id: "seed_oil_free", label: "Seed Oil Free", short: "Seed Oil Free", color: "#B4532A" },
  { id: "organic", label: "Organic", short: "Organic", color: "#2F6F45" },
  { id: "farmers_market", label: "Farmers Market", short: "Market", color: "#5E6A3C" },
  { id: "raw_dairy", label: "Raw Dairy", short: "Raw Dairy", color: "#1D4B73" },
  { id: "organic_grocery", label: "Organic Grocery", short: "Grocery", color: "#B07A28" },
];

export function categoryLabel(id: PlaceCategory) {
  return CATEGORIES.find((c) => c.id === id)?.label ?? id;
}

export function categoryColor(id: PlaceCategory) {
  return CATEGORIES.find((c) => c.id === id)?.color ?? "#A65D3B";
}

const ORGANIC_STATUSES = new Set(["Certified Organic", "Organic Ingredients", "Partially Organic"]);

export function isOrganicPlace(place: Pick<Place, "categories" | "organicStatus">) {
  return (
    place.categories.includes("organic") ||
    place.categories.includes("organic_grocery") ||
    ORGANIC_STATUSES.has(place.organicStatus || "")
  );
}

export function isSeedOilFreeOnly(place: Pick<Place, "categories" | "organicStatus" | "seedOilFreeLevel">) {
  if (isOrganicPlace(place)) return false;
  return (
    place.categories.includes("seed_oil_free") ||
    place.seedOilFreeLevel === "Certified 100% Seed Oil Free" ||
    place.seedOilFreeLevel === "100% Seed Oil Free"
  );
}

export type IconKind =
  | "raw-milk"
  | "beef"
  | "pork"
  | "chicken"
  | "plate-organic"
  | "plate-seed-oil"
  | "plate-other"
  | "grocery"
  | "market"
  | "farm"
  | "corn-soy"
  | "plate-verified";

export type PinTone = "organic" | "seed-oil" | "default";

type IconPlace = Pick<Place, "categories" | "organicStatus" | "seedOilFreeLevel" | "venueType" | "source" | "rfvVerified">;

export function farmProductIcons(place: Pick<Place, "categories" | "cornSoyFreeEggs">): IconKind[] {
  const icons: IconKind[] = [];
  if (place.categories.includes("raw_dairy")) icons.push("raw-milk");
  if (place.categories.includes("grass_fed_beef") || place.categories.includes("grass_fed_meat")) icons.push("beef");
  if (place.categories.includes("pork")) icons.push("pork");
  if (place.categories.includes("chicken") || place.cornSoyFreeEggs) icons.push("chicken");
  return icons;
}

export function placeIconKind(place: IconPlace, filter: CategoryId = "all"): IconKind {
  if (place.rfvVerified) return "plate-verified";
  const products = farmProductIcons(place);
  if (filter === "raw_dairy" && products.includes("raw-milk")) return "raw-milk";
  if ((filter === "grass_fed_beef" || filter === "grass_fed_meat") && products.includes("beef")) return "beef";
  if (filter === "pork" && products.includes("pork")) return "pork";
  if (filter === "chicken" && products.includes("chicken")) return "chicken";
  if (filter === "chicken" && products.includes("chicken")) return "chicken";
  if (filter === "corn_soy_free") return "corn-soy";
  if (filter === "farm") return products[0] || "farm";
  if (filter === "organic_grocery" && place.categories.includes("organic_grocery")) return "grocery";
  if (filter === "farmers_market" && place.categories.includes("farmers_market")) return "market";
  if (filter === "organic" && isOrganicPlace(place) && !place.categories.includes("organic_grocery")) return "plate-organic";
  if (filter === "seed_oil_free" && isSeedOilFreeOnly(place)) return "plate-seed-oil";

  const farmLike = place.source === "us-farm" || place.venueType === "Farm";
  if (products.length && farmLike) return products[0];
  if (farmLike) return "farm";
  if (place.categories.includes("organic_grocery")) return "grocery";
  if (place.categories.includes("farmers_market")) return "market";
  if (place.categories.includes("corn_soy_free")) return "corn-soy";
  if (isOrganicPlace(place)) return "plate-organic";
  if (isSeedOilFreeOnly(place)) return "plate-seed-oil";
  return "plate-other";
}

export function pinTone(place: Pick<Place, "categories" | "organicStatus" | "seedOilFreeLevel">): PinTone {
  if (isOrganicPlace(place)) return "organic";
  if (isSeedOilFreeOnly(place)) return "seed-oil";
  return "default";
}

export function pinColor(place: Pick<Place, "categories" | "organicStatus" | "seedOilFreeLevel">, filter: CategoryId) {
  const tone = pinTone(place);
  if (tone === "organic") return "#2F6F45";
  if (tone === "seed-oil") return "#B4532A";
  if (filter !== "all" && filter !== "rfv_verified" && place.categories.includes(filter)) return categoryColor(filter);
  if (place.seedOilFreeLevel === "Unverified" || place.categories.length === 0) return categoryColor("maybe");
  return categoryColor(place.categories[0] || "maybe");
}

export function placeBadges(place: Pick<Place, "categories" | "seedOilFreeLevel" | "organicStatus" | "venueType" | "refinedSugarFree" | "featured" | "source" | "highlights" | "verificationTags" | "cornSoyFreeEggs" | "rfvVerified" | "verificationStatus" | "communityReported">) {
  const badges: { key: string; label: string; className: string }[] = [];
  if (place.rfvVerified) {
    badges.push({ key: "rfv-verified", label: "RFV Verified", className: "badge-rfv-verified" });
  } else if (place.verificationStatus === "pending") {
    badges.push({ key: "pending-review", label: "Pending Review", className: "badge-verify" });
  }
  if (place.seedOilFreeLevel === "Certified 100% Seed Oil Free") {
    badges.push({ key: "certified-sof", label: "Certified 100% Seed Oil Free", className: "badge-seed_oil_free" });
  } else if (place.seedOilFreeLevel === "100% Seed Oil Free" || place.categories.includes("seed_oil_free")) {
    badges.push({ key: "sof", label: place.seedOilFreeLevel || "Seed Oil Free", className: "badge-seed_oil_free" });
  }
  if (place.seedOilFreeLevel === "Maybe" || place.categories.includes("maybe")) {
    badges.push({ key: "maybe", label: "Unconfirmed Seed Oil Status", className: "badge-maybe" });
  }
  if (place.communityReported || place.seedOilFreeLevel === "Unverified (Community Reported)") {
    badges.push({ key: "community-unverified", label: "Community Reported · Unverified", className: "badge-verify" });
  } else if (place.seedOilFreeLevel === "Unverified") {
    badges.push({ key: "seed-unverified", label: "Seed Oil Status: Unverified", className: "badge-verify" });
  }
  if (place.organicStatus && place.organicStatus !== "Not Specified") {
    badges.push({ key: "organic-status", label: place.organicStatus, className: "badge-organic" });
  } else if (place.categories.includes("organic")) {
    badges.push({ key: "organic", label: "Organic Restaurants", className: "badge-organic" });
  }
  for (const cat of place.categories) {
    if (
      cat === "seed_oil_free" ||
      cat === "maybe" ||
      cat === "organic" ||
      cat === "bakery" ||
      cat === "refined_sugar_free" ||
      cat === "game_meat" ||
      (cat === "chicken" && place.cornSoyFreeEggs) ||
      (cat === "grass_fed_meat" && place.categories.includes("grass_fed_beef"))
    ) {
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
  if (place.cornSoyFreeEggs) badges.push({ key: "eggs", label: "Pasture-Raised Eggs", className: "badge-chicken" });
  if (place.categories.includes("game_meat")) badges.push({ key: "game", label: "Wild/Pasture Game Meat", className: "badge-game_meat" });
  if (place.featured) badges.push({ key: "featured", label: "Featured", className: "badge-featured" });
  if (place.source === "osm") badges.push({ key: "live", label: "Live nearby", className: "badge-live" });
  if (place.categories.includes("raw_dairy") && place.categories.includes("grass_fed_meat") && place.categories.includes("corn_soy_free")) {
    badges.push({ key: "triple", label: "Raw Dairy + Meat + Corn & Soy Free", className: "badge-featured" });
  }
  const verified = place.rfvVerified || evidenceLevel(place) === "Business Confirmed";
  if (!verified) {
    for (const badge of badges) {
      if (badge.key === "certified-sof" || badge.key === "sof") {
        badge.label = badge.label.startsWith("Listed") ? badge.label : `Listed as ${badge.label.replace(/^Certified /, "").toLowerCase()}`;
      }
    }
  }
  return badges;
}
