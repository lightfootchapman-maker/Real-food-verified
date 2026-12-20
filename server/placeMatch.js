export function isFarmPlace(place) {
  const categories = place.categories || [];
  return (
    place.source === "us-farm" ||
    place.venueType === "Farm" ||
    place.venueType === "Ranch" ||
    categories.includes("raw_dairy") ||
    categories.includes("grass_fed_meat") ||
    categories.includes("grass_fed_beef") ||
    categories.includes("corn_soy_free") ||
    categories.includes("game_meat") ||
    categories.includes("multi_category")
  );
}

export function isGroceryPlace(place) {
  return (place.categories || []).includes("organic_grocery") || place.source === "us-grocer";
}

export function isMarketPlace(place) {
  return (place.categories || []).includes("farmers_market");
}

function placeText(place) {
  return [place.name, place.notes, place.productsDetail, place.organicDetails, place.gameMeatStandards, ...(place.highlights || [])]
    .filter(Boolean)
    .join(" ");
}

export function isRanchPlace(place) {
  if (place.venueType === "Ranch") return true;
  if (!isFarmPlace(place)) return false;
  return /\branch\b|\bcattle\b/i.test(place.name || "");
}

export function isRestaurantPlace(place) {
  if (isFarmPlace(place) || isGroceryPlace(place) || isMarketPlace(place)) return false;
  const categories = place.categories || [];
  return (
    place.source === "us-verified" ||
    place.venueType === "Restaurant" ||
    place.venueType === "Bakery" ||
    categories.includes("seed_oil_free") ||
    categories.includes("organic") ||
    categories.includes("maybe") ||
    categories.includes("bakery")
  );
}

export function matchesLocationType(place, type) {
  if (type === "restaurant") return isRestaurantPlace(place);
  if (type === "farm") return isFarmPlace(place);
  if (type === "ranch") return isRanchPlace(place);
  if (type === "grocery") return isGroceryPlace(place);
  if (type === "market") return isMarketPlace(place);
  return (place.categories || []).includes("raw_dairy");
}

export function matchesFoodStandard(place, standard) {
  const categories = place.categories || [];
  if (standard === "seed_oil_free") {
    return (
      categories.includes("seed_oil_free") ||
      place.seedOilFreeLevel === "100% Seed Oil Free" ||
      place.seedOilFreeLevel === "Certified 100% Seed Oil Free"
    );
  }
  if (standard === "organic") {
    return place.organicStatus === "Certified Organic" || /certified organic/i.test(placeText(place));
  }
  if (standard === "grass_fed") {
    return categories.includes("grass_fed_beef") || categories.includes("grass_fed_meat");
  }
  if (standard === "corn_soy_free") return categories.includes("corn_soy_free");
  if (standard === "pasture_raised") {
    return Boolean(place.cornSoyFreeEggs) || /pasture[- ]raised/i.test(placeText(place));
  }
  return place.refinedSugarFree === "Yes" || categories.includes("refined_sugar_free");
}

export function verificationTier(place) {
  if (place.rfvVerified) return "RFV Verified";
  const tags = place.verificationTags || [];
  if (tags.includes("confirmed_owner") || tags.includes("asked_staff")) return "Business Confirmed";
  if (place.communityReported || place.source === "community") return "Community Reported";
  if (["curated", "us-verified", "us-farm", "us-grocer", "osm"].includes(place.source)) return "Public Directory";
  return "Unverified";
}

export function matchesVerificationFilter(place, filter) {
  if (!filter || filter === "all") return true;
  const tier = verificationTier(place);
  if (filter === "Unverified") return tier === "Unverified" || tier === "Public Directory";
  return tier === filter;
}

function splitList(value) {
  if (Array.isArray(value)) return value.map((item) => String(item).trim()).filter(Boolean);
  return String(value || "")
    .split(",")
    .map((item) => item.trim())
    .filter(Boolean);
}

export function matchesPlaceFilters(place, options = {}) {
  const includeMaybe = options.includeMaybe !== false;
  const category = options.category && options.category !== "all" ? options.category : "";
  const categories = place.categories || [];
  if (!includeMaybe && categories.includes("maybe") && category !== "maybe") return false;
  if (category === "rfv_verified") {
    if (!place.rfvVerified) return false;
  } else if (category === "farm") {
    if (!isFarmPlace(place)) return false;
  } else if (category === "grass_fed_beef" || category === "grass_fed_meat") {
    if (!matchesFoodStandard(place, "grass_fed")) return false;
  } else if (category && !categories.includes(category)) {
    return false;
  }
  const locationTypes = splitList(options.locationTypes);
  if (locationTypes.length && !locationTypes.some((type) => matchesLocationType(place, type))) return false;
  const foodStandards = splitList(options.foodStandards);
  if (foodStandards.length && !foodStandards.every((standard) => matchesFoodStandard(place, standard))) return false;
  if (!matchesVerificationFilter(place, options.verificationFilter || "all")) return false;
  return true;
}

export function countFilterFacets(places) {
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
    if ((place.categories || []).includes("raw_dairy")) counts.raw_milk += 1;
    if (matchesFoodStandard(place, "seed_oil_free")) counts.standard_seed_oil_free += 1;
    if (matchesFoodStandard(place, "organic")) counts.certified_organic += 1;
    if (matchesFoodStandard(place, "grass_fed")) counts.grass_fed += 1;
    if (matchesFoodStandard(place, "corn_soy_free")) counts.standard_corn_soy_free += 1;
    if (matchesFoodStandard(place, "pasture_raised")) counts.pasture_raised += 1;
    if (matchesFoodStandard(place, "refined_sugar_free")) counts.standard_sugar_free += 1;
  }
  return counts;
}
