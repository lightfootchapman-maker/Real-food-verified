import type { CategoryId, MapBounds, Place, PlaceCounts, SortMode } from "../types";

export type OfflineQuery = {
  q?: string;
  category?: CategoryId | string;
  includeMaybe?: boolean;
  sort?: SortMode | string;
  lat?: number;
  lon?: number;
  bounds?: MapBounds | null;
  radiusMiles?: number | null;
  verifiedIds?: string[] | string;
};

function verifiedIdSet(value: OfflineQuery["verifiedIds"]) {
  const list = Array.isArray(value) ? value : String(value || "").split(",");
  return new Set(list.map((id) => String(id).trim()).filter(Boolean).slice(0, 400));
}

function withVerified(place: Place, _verified: Set<string>): Place {
  return place;
}

const EMPTY_COUNTS: PlaceCounts = {
  all: 0,
  organic: 0,
  seed_oil_free: 0,
  maybe: 0,
  raw_dairy: 0,
  farm: 0,
  organic_grocery: 0,
  farmers_market: 0,
  bakery: 0,
  refined_sugar_free: 0,
  grass_fed_meat: 0,
  grass_fed_beef: 0,
  pork: 0,
  chicken: 0,
  corn_soy_free: 0,
  game_meat: 0,
  multi_category: 0,
  rfv_verified: 0,
};

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export function isFarmPlace(place: Place) {
  return (
    place.source === "us-farm" ||
    place.venueType === "Farm" ||
    place.categories.includes("raw_dairy") ||
    place.categories.includes("grass_fed_meat") ||
    place.categories.includes("corn_soy_free") ||
    place.categories.includes("game_meat")
  );
}

function placeMatchesQuery(place: Place, q: string) {
  if (!q) return true;
  const haystack = [
    place.name,
    place.brand,
    place.city,
    place.region,
    place.country,
    place.address,
    place.notes,
    place.cookingOils,
    place.organicDetails,
    place.organicStatus,
    place.seedOilFreeLevel,
    place.venueType,
    place.phone,
    place.productsDetail,
    place.fulfillment,
    place.sourceLabel,
    ...(place.highlights || []),
  ]
    .join(" ")
    .toLowerCase();
  return haystack.includes(q);
}

function inBounds(place: Place, bounds: MapBounds | null) {
  if (!bounds) return true;
  if (place.lat < bounds.south || place.lat > bounds.north) return false;
  if (bounds.north - bounds.south > 120 || Math.abs(bounds.east - bounds.west) > 300) return true;
  if (bounds.west <= bounds.east) return place.lon >= bounds.west && place.lon <= bounds.east;
  return place.lon >= bounds.west || place.lon <= bounds.east;
}

export function queryPlaces(places: Place[], options: OfflineQuery = {}) {
  const q = String(options.q || "").trim().toLowerCase();
  const category = options.category && options.category !== "all" ? options.category : "";
  const includeMaybe = options.includeMaybe !== false;
  const originLat = Number(options.lat);
  const originLon = Number(options.lon);
  const hasOrigin = Number.isFinite(originLat) && Number.isFinite(originLon);
  const radiusMiles = Number(options.radiusMiles);
  const radiusKm = Number.isFinite(radiusMiles) && radiusMiles > 0 ? radiusMiles * 1.60934 : null;
  const bounds = options.bounds || null;
  const verified = verifiedIdSet(options.verifiedIds);
  const searched = places.filter((place) => placeMatchesQuery(place, q)).map((place) => withVerified(place, verified));
  const counts = { ...EMPTY_COUNTS };

  for (const place of searched) {
    const isMaybe = place.categories.includes("maybe");
    if (!includeMaybe && isMaybe) continue;
    if (radiusKm != null && hasOrigin && haversineKm(originLat, originLon, place.lat, place.lon) > radiusKm) continue;
    if (isMaybe) counts.maybe += 1;
    counts.all += 1;
    if (isFarmPlace(place)) counts.farm += 1;
    if (place.rfvVerified) counts.rfv_verified += 1;
    for (const cat of place.categories) {
      if (cat !== "maybe" && counts[cat] != null) counts[cat] += 1;
    }
  }

  let matched = searched.filter((place) => {
    if (!includeMaybe && place.categories.includes("maybe") && category !== "maybe") return false;
    if (category === "farm") {
      if (!isFarmPlace(place)) return false;
    } else if (category === "rfv_verified") {
      if (!place.rfvVerified) return false;
    } else if (category && !place.categories.includes(category as Place["categories"][number])) return false;
    if (radiusKm != null && hasOrigin && haversineKm(originLat, originLon, place.lat, place.lon) > radiusKm) return false;
    if (!inBounds(place, bounds)) return false;
    return true;
  });

  if (hasOrigin) {
    matched = matched.map((place) => ({
      ...place,
      distanceKm: haversineKm(originLat, originLon, place.lat, place.lon),
    }));
  }

  const sort = options.sort || "featured";
  matched.sort((a, b) => {
    if (sort === "az") return a.name.localeCompare(b.name);
    if (sort === "nearest" && hasOrigin) return (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9);
    return Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name);
  });

  return { places: matched, counts, total: matched.length };
}

export function compactPlace(place: Place) {
  return {
    id: place.id,
    name: place.name,
    categories: place.categories,
    lat: place.lat,
    lon: place.lon,
    city: place.city,
    region: place.region,
    country: place.country,
    featured: place.featured,
    source: place.source,
    seedOilFreeLevel: place.seedOilFreeLevel || "",
    organicStatus: place.organicStatus || "",
    venueType: place.venueType || "",
    refinedSugarFree: place.refinedSugarFree || "",
    distanceKm: place.distanceKm,
    verificationTags: place.verificationTags || [],
    rfvVerified: Boolean(place.rfvVerified),
    verificationStatus: place.verificationStatus || "",
    address: place.address || "",
    lastVerified: place.lastVerified || "",
    createdAt: place.createdAt || "",
    website: place.website || "",
    cookingOils: place.cookingOils || "",
    cornSoyFreeEggs: Boolean(place.cornSoyFreeEggs),
    photoUrl: place.photoUrl || "",
  };
}

export function clusterMapPlaces(places: Place[], zoom: number) {
  const verified = places.filter((place) => place.rfvVerified);
  const rest = places.filter((place) => !place.rfvVerified);
  const cell = zoom <= 3 ? 12 : zoom <= 4 ? 7 : zoom <= 5 ? 3.2 : zoom <= 6 ? 1.8 : zoom <= 7 ? 0.9 : zoom <= 8 ? 0.45 : zoom <= 9 ? 0.22 : zoom <= 10 ? 0.12 : 0.06;
  const groups = new Map<string, Place[]>();
  for (const place of rest) {
    const key = `${Math.round(place.lat / cell)}:${Math.round(place.lon / cell)}`;
    const group = groups.get(key);
    if (group) group.push(place);
    else groups.set(key, [place]);
  }
  const clusters: { id: string; lat: number; lon: number; count: number; focusLat: number; focusLon: number }[] = [];
  const singles: ReturnType<typeof compactPlace>[] = [];
  for (const group of groups.values()) {
    if (group.length === 1) {
      singles.push(compactPlace(group[0]));
      continue;
    }
    const lat = group.reduce((sum, place) => sum + place.lat, 0) / group.length;
    const lon = group.reduce((sum, place) => sum + place.lon, 0) / group.length;
    const focus = densestClusterFocus(group);
    clusters.push({
      id: `cluster-${lat.toFixed(3)}-${lon.toFixed(3)}-${group.length}`,
      lat,
      lon,
      count: group.length,
      focusLat: focus.lat,
      focusLon: focus.lon,
    });
  }
  return { clusters, places: [...verified.map(compactPlace), ...singles] };
}

function densestClusterFocus(group: Place[]) {
  const bins = new Map<string, Place[]>();
  for (const place of group) {
    const key = `${Math.round(place.lat / 0.28)}:${Math.round(place.lon / 0.28)}`;
    const bin = bins.get(key);
    if (bin) bin.push(place);
    else bins.set(key, [place]);
  }
  let best: Place[] = [];
  for (const bin of bins.values()) {
    if (bin.length > best.length) best = bin;
  }
  if (!best.length) best = group;
  return {
    lat: best.reduce((sum, place) => sum + place.lat, 0) / best.length,
    lon: best.reduce((sum, place) => sum + place.lon, 0) / best.length,
  };
}

function placeText(place: Place) {
  return [place.name, place.notes, place.productsDetail, place.fulfillment, place.gameMeatStandards, ...(place.highlights || [])].join(" ");
}

function compactHomePlace(place: Place) {
  return {
    id: place.id,
    name: place.name,
    categories: place.categories,
    lat: place.lat,
    lon: place.lon,
    address: place.address,
    city: place.city,
    region: place.region,
    country: place.country,
    highlights: place.highlights || [],
    website: place.website || "",
    notes: place.notes || "",
    featured: place.featured,
    source: place.source,
    seedOilFreeLevel: place.seedOilFreeLevel || "",
    organicStatus: place.organicStatus || "",
    venueType: place.venueType || "",
    refinedSugarFree: place.refinedSugarFree || "",
    distanceKm: place.distanceKm,
    createdAt: place.createdAt,
    verificationTags: place.verificationTags || [],
    lastVerified: place.lastVerified || "",
    rfvVerified: Boolean(place.rfvVerified),
    phone: place.phone || "",
    cookingOils: place.cookingOils || "",
  };
}

export function homeSections(places: Place[], options: { lat?: number; lon?: number } = {}) {
  const originLat = Number(options.lat);
  const originLon = Number(options.lon);
  const hasOrigin = Number.isFinite(originLat) && Number.isFinite(originLon);
  const withDistance = places.map((place) => ({
    ...place,
    distanceKm: hasOrigin ? haversineKm(originLat, originLon, place.lat, place.lon) : undefined,
  }));
  const byDistance = (a: Place, b: Place) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9) || a.name.localeCompare(b.name);
  const restaurantRank = (place: Place) => (place.categories.includes("seed_oil_free") || place.categories.includes("organic") ? 0 : 1);
  const restaurants = withDistance
    .filter((place) => place.categories.includes("seed_oil_free") || place.categories.includes("organic") || place.source === "us-verified")
    .sort((a, b) => restaurantRank(a) - restaurantRank(b) || (hasOrigin ? byDistance(a, b) : Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name)))
    .slice(0, 12);
  const farms = withDistance.filter(isFarmPlace).sort(hasOrigin ? byDistance : (a, b) => a.name.localeCompare(b.name)).slice(0, 12);
  const isGenuinelyVerified = (place: Place) => {
    if (place.rfvVerified) return true;
    const tags = place.verificationTags || [];
    return tags.includes("confirmed_owner") || tags.includes("asked_staff");
  };
  const verifiedPool = (predicate: (place: Place) => boolean) =>
    withDistance
      .filter((place) => isGenuinelyVerified(place) && predicate(place))
      .sort(hasOrigin ? byDistance : (a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name));
  const recent: Place[] = [];
  const recentGroups = [
    verifiedPool((place) => place.categories.includes("seed_oil_free") || place.categories.includes("organic")),
    verifiedPool(isFarmPlace),
    verifiedPool((place) => place.categories.includes("organic_grocery")),
  ];
  for (let index = 0; recent.length < 12; index += 1) {
    let added = false;
    for (const group of recentGroups) {
      if (group[index] && !recent.some((place) => place.id === group[index].id)) {
        recent.push(group[index]);
        added = true;
      }
      if (recent.length === 12) break;
    }
    if (!added) break;
  }
  const ranches = withDistance
    .filter((place) => place.categories.includes("grass_fed_beef"))
    .sort(hasOrigin ? byDistance : (a, b) => a.name.localeCompare(b.name))
    .slice(0, 12);
  const farmToTable = withDistance
    .filter((place) => /farm[- ]to[- ]table/i.test(placeText(place)))
    .sort(hasOrigin ? byDistance : (a, b) => a.name.localeCompare(b.name))
    .slice(0, 12);
  const delivery = withDistance
    .filter((place) => /deliver|ship/i.test(place.fulfillment || ""))
    .sort(hasOrigin ? byDistance : (a, b) => a.name.localeCompare(b.name))
    .slice(0, 12);
  return {
    restaurants: restaurants.map(compactHomePlace),
    farms: farms.map(compactHomePlace),
    recent: recent.map(compactHomePlace),
    ranches: ranches.map(compactHomePlace),
    farmToTable: farmToTable.map(compactHomePlace),
    delivery: delivery.map(compactHomePlace),
  };
}

function isGrocerySpot(place: Place) {
  return place.categories.includes("organic_grocery");
}

function isBakerySpot(place: Place) {
  return place.venueType === "Bakery" || place.categories.includes("bakery");
}

function isRestaurantSpot(place: Place) {
  if (isFarmPlace(place)) return false;
  if (place.venueType === "Restaurant" || isBakerySpot(place) || place.source === "us-verified") return true;
  if (isGrocerySpot(place) || place.categories.includes("farmers_market")) return false;
  return place.categories.includes("seed_oil_free") || place.categories.includes("organic") || place.categories.includes("maybe");
}

function isFarmOrDairySpot(place: Place) {
  if (place.categories.includes("farmers_market") && place.source !== "us-farm" && place.venueType !== "Farm") return false;
  return isFarmPlace(place);
}

function trendingRank(a: Place, b: Place) {
  const community = Number(b.source === "community") - Number(a.source === "community");
  if (community) return community;
  const featured = Number(b.featured) - Number(a.featured);
  if (featured) return featured;
  const curated = Number(b.source === "curated") - Number(a.source === "curated");
  if (curated) return curated;
  const verified = String(b.lastVerified || b.createdAt || "").localeCompare(String(a.lastVerified || a.createdAt || ""));
  if (verified) return verified;
  return a.name.localeCompare(b.name);
}

function uniqueByName(list: Place[]) {
  const seen = new Set<string>();
  return list.filter((place) => {
    if (seen.has(place.name)) return false;
    seen.add(place.name);
    return true;
  });
}

function takeTrending(list: Place[], seen: Set<string>, mixed: Place[]) {
  while (list.length) {
    const next = list.shift();
    if (next && !seen.has(next.id)) {
      seen.add(next.id);
      mixed.push(next);
      return;
    }
  }
}

export function trendingSpots(places: Place[], filter = "all") {
  const pool = places.filter((place) => place.source !== "osm");
  if (filter === "snacks") return [];
  if (filter === "restaurants") {
    const ranked = uniqueByName(pool.filter(isRestaurantSpot).sort(trendingRank));
    const bakeries = ranked.filter(isBakerySpot);
    const restaurants = ranked.filter((place) => !isBakerySpot(place));
    const mixed: Place[] = [];
    const seen = new Set<string>();
    while (mixed.length < 24 && (restaurants.length || bakeries.length)) {
      takeTrending(restaurants, seen, mixed);
      if (mixed.length >= 24) break;
      takeTrending(restaurants, seen, mixed);
      if (mixed.length >= 24) break;
      takeTrending(restaurants, seen, mixed);
      if (mixed.length >= 24) break;
      takeTrending(bakeries, seen, mixed);
    }
    return mixed.slice(0, 24);
  }
  if (filter === "farms") return uniqueByName(pool.filter(isFarmOrDairySpot).sort(trendingRank)).slice(0, 24);
  if (filter === "groceries") return uniqueByName(pool.filter(isGrocerySpot).sort(trendingRank)).slice(0, 24);

  const community = pool
    .filter((place) => place.source === "community" && (isRestaurantSpot(place) || isFarmOrDairySpot(place) || isGrocerySpot(place)))
    .sort(trendingRank);
  const restaurants = uniqueByName(pool.filter((place) => place.source !== "community" && isRestaurantSpot(place)).sort(trendingRank));
  const farms = uniqueByName(pool.filter((place) => place.source !== "community" && isFarmOrDairySpot(place)).sort(trendingRank));
  const groceries = uniqueByName(pool.filter((place) => place.source !== "community" && isGrocerySpot(place)).sort(trendingRank));
  const mixed: Place[] = [];
  const seen = new Set<string>();
  for (const place of community) {
    if (!seen.has(place.id)) {
      seen.add(place.id);
      mixed.push(place);
    }
  }
  while (mixed.length < 24 && (restaurants.length || farms.length || groceries.length)) {
    takeTrending(restaurants, seen, mixed);
    if (mixed.length >= 24) break;
    takeTrending(farms, seen, mixed);
    if (mixed.length >= 24) break;
    takeTrending(groceries, seen, mixed);
  }
  return mixed.slice(0, 24);
}
