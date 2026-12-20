import type { Place } from "./types";

export type LocationType = "restaurant" | "farm" | "ranch" | "grocery" | "market" | "raw_milk";
export type FoodStandard =
  | "seed_oil_free"
  | "organic"
  | "grass_fed"
  | "corn_soy_free"
  | "pasture_raised"
  | "refined_sugar_free";
export type VerificationTier =
  | "RFV Verified"
  | "Business Confirmed"
  | "Community Reported"
  | "Public Directory"
  | "Unverified";

export const LOCATION_TYPES: { id: LocationType; label: string }[] = [
  { id: "restaurant", label: "Restaurants" },
  { id: "farm", label: "Local farms" },
  { id: "ranch", label: "Ranches" },
  { id: "grocery", label: "Grocery stores" },
  { id: "market", label: "Farmers markets" },
  { id: "raw_milk", label: "Raw milk suppliers" },
];

export const FOOD_STANDARDS: { id: FoodStandard; label: string }[] = [
  { id: "seed_oil_free", label: "Seed oil-free" },
  { id: "organic", label: "Certified organic" },
  { id: "grass_fed", label: "Grass-fed and grass-finished" },
  { id: "corn_soy_free", label: "Corn- and soy-free" },
  { id: "pasture_raised", label: "Pasture-raised" },
  { id: "refined_sugar_free", label: "Refined sugar-free" },
];

export const VERIFICATION_TIERS: VerificationTier[] = [
  "RFV Verified",
  "Business Confirmed",
  "Community Reported",
  "Public Directory",
  "Unverified",
];

type MatchPlace = Pick<
  Place,
  | "name"
  | "categories"
  | "source"
  | "venueType"
  | "organicStatus"
  | "organicDetails"
  | "seedOilFreeLevel"
  | "refinedSugarFree"
  | "cornSoyFreeEggs"
  | "notes"
  | "productsDetail"
  | "highlights"
  | "gameMeatStandards"
  | "verificationTags"
  | "rfvVerified"
>;

function placeText(place: MatchPlace) {
  return [place.name, place.notes, place.productsDetail, place.organicDetails, place.gameMeatStandards, ...(place.highlights || [])]
    .filter(Boolean)
    .join(" ");
}

export function isFarmPlace(place: Pick<Place, "source" | "venueType" | "categories">) {
  return (
    place.source === "us-farm" ||
    place.venueType === "Farm" ||
    place.venueType === "Ranch" ||
    place.categories.includes("raw_dairy") ||
    place.categories.includes("grass_fed_meat") ||
    place.categories.includes("grass_fed_beef") ||
    place.categories.includes("corn_soy_free") ||
    place.categories.includes("game_meat") ||
    place.categories.includes("multi_category")
  );
}

export function isGroceryPlace(place: Pick<Place, "categories" | "source">) {
  return place.categories.includes("organic_grocery") || place.source === "us-grocer";
}

export function isMarketPlace(place: Pick<Place, "categories">) {
  return place.categories.includes("farmers_market");
}

export function isRanchPlace(place: MatchPlace) {
  if (place.venueType === "Ranch") return true;
  if (!isFarmPlace(place)) return false;
  return /\branch\b|\bcattle\b/i.test(place.name || "");
}

export function isRestaurantPlace(place: MatchPlace) {
  if (isFarmPlace(place) || isGroceryPlace(place) || isMarketPlace(place)) return false;
  return (
    place.source === "us-verified" ||
    place.venueType === "Restaurant" ||
    place.venueType === "Bakery" ||
    place.categories.includes("seed_oil_free") ||
    place.categories.includes("organic") ||
    place.categories.includes("maybe") ||
    place.categories.includes("bakery")
  );
}

export function matchesLocationType(place: MatchPlace, type: LocationType) {
  if (type === "restaurant") return isRestaurantPlace(place);
  if (type === "farm") return isFarmPlace(place);
  if (type === "ranch") return isRanchPlace(place);
  if (type === "grocery") return isGroceryPlace(place);
  if (type === "market") return isMarketPlace(place);
  return place.categories.includes("raw_dairy");
}

export function matchesFoodStandard(place: MatchPlace, standard: FoodStandard) {
  if (standard === "seed_oil_free") {
    return (
      place.categories.includes("seed_oil_free") ||
      place.seedOilFreeLevel === "100% Seed Oil Free" ||
      place.seedOilFreeLevel === "Certified 100% Seed Oil Free"
    );
  }
  if (standard === "organic") {
    return place.organicStatus === "Certified Organic" || /certified organic/i.test(placeText(place));
  }
  if (standard === "grass_fed") {
    return place.categories.includes("grass_fed_beef") || place.categories.includes("grass_fed_meat");
  }
  if (standard === "corn_soy_free") return place.categories.includes("corn_soy_free");
  if (standard === "pasture_raised") {
    return Boolean(place.cornSoyFreeEggs) || /pasture[- ]raised/i.test(placeText(place));
  }
  return place.refinedSugarFree === "Yes" || place.categories.includes("refined_sugar_free");
}

export function verificationTier(place: Pick<Place, "source" | "verificationTags" | "rfvVerified" | "communityReported" | "seedOilFreeLevel">): VerificationTier {
  if (place.rfvVerified) return "RFV Verified";
  const tags = place.verificationTags || [];
  if (tags.includes("confirmed_owner") || tags.includes("asked_staff")) return "Business Confirmed";
  if (place.communityReported || place.source === "community" || place.seedOilFreeLevel === "Unverified (Community Reported)") return "Community Reported";
  if (place.source === "curated" || place.source === "us-verified" || place.source === "us-farm" || place.source === "us-grocer" || place.source === "osm") {
    return "Public Directory";
  }
  return "Unverified";
}

export function matchesVerificationFilter(
  place: Pick<Place, "source" | "verificationTags" | "rfvVerified" | "communityReported" | "seedOilFreeLevel">,
  filter: string,
) {
  if (!filter || filter === "all") return true;
  const tier = verificationTier(place);
  if (filter === "Unverified") return tier === "Unverified" || tier === "Public Directory";
  return tier === filter;
}

export function matchesPlaceFilters(
  place: MatchPlace,
  options: {
    category?: string;
    includeMaybe?: boolean;
    locationTypes?: string[] | string;
    foodStandards?: string[] | string;
    verificationFilter?: string;
  },
) {
  const includeMaybe = options.includeMaybe !== false;
  const category = options.category && options.category !== "all" ? options.category : "";
  if (!includeMaybe && place.categories.includes("maybe") && category !== "maybe") return false;
  if (category === "rfv_verified") {
    if (!place.rfvVerified) return false;
  } else if (category === "farm") {
    if (!isFarmPlace(place)) return false;
  } else if (category === "grass_fed_beef" || category === "grass_fed_meat") {
    if (!matchesFoodStandard(place, "grass_fed")) return false;
  } else if (category && !place.categories.includes(category as Place["categories"][number])) {
    return false;
  }
  const locationTypes = (Array.isArray(options.locationTypes) ? options.locationTypes : String(options.locationTypes || "").split(","))
    .map((item) => item.trim())
    .filter(Boolean);
  if (locationTypes.length && !locationTypes.some((type) => matchesLocationType(place, type as LocationType))) return false;
  const foodStandards = (Array.isArray(options.foodStandards) ? options.foodStandards : String(options.foodStandards || "").split(","))
    .map((item) => item.trim())
    .filter(Boolean);
  if (foodStandards.length && !foodStandards.every((standard) => matchesFoodStandard(place, standard as FoodStandard))) return false;
  if (!matchesVerificationFilter(place, options.verificationFilter || "all")) return false;
  return true;
}

export function countFilterFacets(places: MatchPlace[]) {
  const counts = {
    restaurant: 0,
    ranch: 0,
    grocery: 0,
    market: 0,
    raw_milk: 0,
    certified_organic: 0,
    grass_fed: 0,
    pasture_raised: 0,
    standard_seed_oil_free: 0,
    standard_corn_soy_free: 0,
    standard_sugar_free: 0,
  };
  for (const place of places) {
    if (isRestaurantPlace(place)) counts.restaurant += 1;
    if (isRanchPlace(place)) counts.ranch += 1;
    if (isGroceryPlace(place)) counts.grocery += 1;
    if (isMarketPlace(place)) counts.market += 1;
    if (place.categories.includes("raw_dairy")) counts.raw_milk += 1;
    if (matchesFoodStandard(place, "seed_oil_free")) counts.standard_seed_oil_free += 1;
    if (matchesFoodStandard(place, "organic")) counts.certified_organic += 1;
    if (matchesFoodStandard(place, "grass_fed")) counts.grass_fed += 1;
    if (matchesFoodStandard(place, "corn_soy_free")) counts.standard_corn_soy_free += 1;
    if (matchesFoodStandard(place, "pasture_raised")) counts.pasture_raised += 1;
    if (matchesFoodStandard(place, "refined_sugar_free")) counts.standard_sugar_free += 1;
  }
  return counts;
}

export function displayDirectoryText(value?: string) {
  const text = String(value || "");
  if (/^maybe$/i.test(text.trim())) return "Unconfirmed Seed Oil Status";
  return text
    .replace(/Maybe Seed Oil Free/gi, "Unconfirmed Seed Oil Status")
    .replace(/Maybe seed oil free/gi, "Unconfirmed seed oil status");
}
