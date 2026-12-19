const BEEF = /\b(beef|bison|steaks?|cattle)\b/i;
const GENERIC_MEAT = /\bmeats?\b/i;
const OTHER_RED_MEAT = /\b(lamb|goat|sheep|mutton)\b/i;
const PORK = /\b(pork|hogs?|bacon|pigs?)\b/i;
const POULTRY = /\b(chickens?|poultry|eggs?|turkeys?|ducks?|goose|geese)\b/i;

function farmText(place) {
  return [place.name, place.productsDetail, place.notes, ...(place.highlights || [])].filter(Boolean).join(" ");
}

function isFarmPlace(place) {
  const categories = place.categories || [];
  return (
    place.source === "us-farm" ||
    place.venueType === "Farm" ||
    categories.includes("raw_dairy") ||
    categories.includes("grass_fed_meat") ||
    categories.includes("corn_soy_free") ||
    categories.includes("game_meat") ||
    categories.includes("multi_category")
  );
}

export function farmProductCategories(place) {
  if (!isFarmPlace(place)) return [];
  const text = farmText(place);
  const categories = place.categories || [];
  const extra = [];
  const gameOnly = categories.includes("game_meat") && !/\b(beef|bison|cattle)\b/i.test(text);
  const beefNamed = /\b(beef|bison|cattle)\b/i.test(text) || (!gameOnly && /\bsteaks?\b/i.test(text));
  const genericMeat = GENERIC_MEAT.test(text) && !gameOnly;
  const otherRedMeatOnly = OTHER_RED_MEAT.test(text) && !beefNamed && !genericMeat;
  if (beefNamed || (categories.includes("grass_fed_meat") && !gameOnly && !otherRedMeatOnly && (genericMeat || !text.trim()))) {
    extra.push("grass_fed_beef");
  }
  if (PORK.test(text)) extra.push("pork");
  if (place.cornSoyFreeEggs || POULTRY.test(text) || /\bchicken\b/i.test(place.name || "")) extra.push("chicken");
  return extra;
}

export function withFarmProducts(place) {
  const extra = farmProductCategories(place);
  if (!extra.length) return place;
  return {
    ...place,
    categories: [...new Set([...(place.categories || []), ...extra])],
  };
}
