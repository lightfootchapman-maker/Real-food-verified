import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zipcodes from "zipcodes";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath = path.join(root, "server/data/us-regenerative-farms.json");
const curatedPath = path.join(root, "server/data/curated.json");
const outPath = path.join(root, "server/data/us-farms.json");
const enrichmentPath = path.join(root, "server/data/curated-farm-enrichment.json");

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function zip5(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length >= 5) return digits.slice(0, 5);
  return "";
}

function hash32(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function haversineKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

const STATE_CENTROIDS = {
  AL: [32.806671, -86.79113],
  AK: [61.370716, -152.404419],
  AZ: [33.729759, -111.431221],
  AR: [34.969704, -92.373123],
  CA: [36.116203, -119.681564],
  CO: [39.059811, -105.311104],
  CT: [41.597782, -72.755371],
  DE: [39.318523, -75.507141],
  DC: [38.897438, -77.026817],
  FL: [27.766279, -81.686783],
  GA: [33.040619, -83.643074],
  HI: [21.094318, -157.498337],
  ID: [44.240459, -114.478828],
  IL: [40.349457, -88.986137],
  IN: [39.849426, -86.258278],
  IA: [42.011539, -93.210526],
  KS: [38.5266, -96.726486],
  KY: [37.66814, -84.670067],
  LA: [31.169546, -91.867805],
  ME: [44.693947, -69.381927],
  MD: [39.063946, -76.802101],
  MA: [42.230171, -71.530106],
  MI: [43.326618, -84.536095],
  MN: [45.694454, -93.900192],
  MS: [32.741646, -89.678696],
  MO: [38.456085, -92.288368],
  MT: [46.921925, -110.454353],
  NE: [41.12537, -98.268082],
  NV: [38.313515, -117.055374],
  NH: [43.452492, -71.563896],
  NJ: [40.298904, -74.521011],
  NM: [34.840515, -106.248482],
  NY: [42.165726, -74.948051],
  NC: [35.630066, -79.806419],
  ND: [47.528912, -99.784012],
  OH: [40.388783, -82.764915],
  OK: [35.565342, -96.928917],
  OR: [44.572021, -122.070938],
  PA: [40.590752, -77.209755],
  RI: [41.680893, -71.51178],
  SC: [33.856892, -80.945007],
  SD: [44.299782, -99.438828],
  TN: [35.747845, -86.692345],
  TX: [31.054487, -97.563461],
  UT: [40.150032, -111.862434],
  VT: [44.045876, -72.710686],
  VA: [37.769337, -78.169968],
  WA: [47.400902, -121.490494],
  WV: [38.491226, -80.954453],
  WI: [44.268543, -89.616508],
  WY: [42.755966, -107.30249],
};

function cityCandidates(record) {
  const raw = String(record.city || "");
  const parts = raw.split(/[\/,]/).map((part) => part.trim()).filter(Boolean);
  return [...new Set([raw, ...parts].filter(Boolean))];
}

function zipFitsRecord(hit, record) {
  if (!hit?.latitude || !hit?.longitude) return false;
  if (record.state && hit.state && hit.state !== record.state) return false;
  const recordCity = normalize(record.city);
  const zipCity = normalize(hit.city);
  if (!recordCity || !zipCity || recordCity === zipCity || recordCity.includes(zipCity) || zipCity.includes(recordCity)) {
    return true;
  }
  for (const city of cityCandidates(record)) {
    const cityHits = zipcodes.lookupByName(city, record.state) || [];
    const cityHit = cityHits.find((row) => row.latitude && row.longitude);
    if (cityHit) return haversineKm(hit.latitude, hit.longitude, cityHit.latitude, cityHit.longitude) <= 40;
  }
  return true;
}

function locateFallback(record) {
  const zip = zip5(record.zip);
  if (zip) {
    const hit = zipcodes.lookup(zip);
    if (zipFitsRecord(hit, record)) return { lat: hit.latitude, lon: hit.longitude, method: "zip" };
  }
  for (const city of cityCandidates(record)) {
    const cityHits = zipcodes.lookupByName(city, record.state) || [];
    const cityHit = cityHits.find((hit) => hit.latitude && hit.longitude);
    if (cityHit) return { lat: cityHit.latitude, lon: cityHit.longitude, method: "city" };
  }
  const centroid = STATE_CENTROIDS[record.state];
  if (centroid) return { lat: centroid[0], lon: centroid[1], method: "state" };
  return null;
}

function uniqueList(value) {
  const seen = new Set();
  const parts = String(value || "")
    .split(",")
    .map((part) => part.trim())
    .filter((part) => {
      const key = part.toLowerCase();
      if (!part || seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  return parts
    .filter((part) => !parts.some((other) => other !== part && other.toLowerCase().startsWith(part.toLowerCase())))
    .join(", ");
}

function categoryList(record) {
  return Array.isArray(record?.categories) ? record.categories.filter(Boolean) : [];
}

function categoriesFor(record) {
  const categories = [];
  if (record.raw_dairy) categories.push("raw_dairy");
  if (record.grass_fed_grass_finished_meat) categories.push("grass_fed_meat");
  if (record.pasture_raised_corn_soy_free || record.corn_soy_free_eggs) categories.push("corn_soy_free");
  if (record.pasture_raised_elk || record.pasture_raised_venison || record.pasture_raised_boar) categories.push("game_meat");
  if (record.multi_category) categories.push("multi_category");
  const text = `${record.name || ""} ${record.products_detail || ""}`;
  const gameOnly = (record.pasture_raised_elk || record.pasture_raised_venison || record.pasture_raised_boar) && !/\b(beef|bison|cattle)\b/i.test(text);
  const beefNamed = /\b(beef|bison|cattle)\b/i.test(text) || (!gameOnly && /\bsteaks?\b/i.test(text));
  const genericMeat = /\bmeats?\b/i.test(text) && !gameOnly;
  const otherRedMeatOnly = /\b(lamb|goat|sheep|mutton)\b/i.test(text) && !beefNamed && !genericMeat;
  if (beefNamed || (record.grass_fed_grass_finished_meat && !gameOnly && !otherRedMeatOnly && (genericMeat || !String(record.products_detail || "").trim()))) {
    categories.push("grass_fed_beef");
  }
  if (/\b(pork|hogs?|bacon|pigs?)\b/i.test(text)) categories.push("pork");
  if (
    record.corn_soy_free_eggs ||
    /\b(chickens?|poultry|eggs?|turkeys?|ducks?|goose|geese)\b/i.test(text) ||
    /\bchicken\b/i.test(record.name || "")
  ) {
    categories.push("chicken");
  }
  return categories;
}

function isTriple(record) {
  return Boolean(record.raw_dairy && record.grass_fed_grass_finished_meat && record.pasture_raised_corn_soy_free);
}

function highlightsFor(record) {
  const highlights = [];
  if (isTriple(record)) highlights.push("Raw dairy, grass-fed meat, and corn- and soy-free foods");
  else if (record.multi_category) highlights.push("Multi-category farm");
  if (record.products_detail) highlights.push(record.products_detail);
  if (record.fulfillment) highlights.push(uniqueList(record.fulfillment));
  return highlights.slice(0, 3);
}

function verificationNote(record) {
  const parts = ["Verified farm directory listing."];
  const listed = categoryList(record);
  if (listed.length) parts.push(`Categories: ${listed.join(", ")}.`);
  parts.push("Listed in the verified US farm directory for raw dairy, grass-fed meat, and pasture-raised foods.");
  return parts.join(" ");
}

function farmPlace(record, lat, lon, coordMethod) {
  const triple = isTriple(record);
  return {
    id: `farm-${record.id}`,
    name: record.name,
    categories: categoriesFor(record),
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6)),
    address: record.full_address || [record.street_address, record.city, record.state, record.zip].filter(Boolean).join(", "),
    city: record.city || "",
    region: record.state || "",
    country: "United States",
    zip: zip5(record.zip) || String(record.zip || ""),
    highlights: highlightsFor(record),
    website: record.website || "",
    notes: record.products_detail || "",
    phone: record.phone || "",
    productsDetail: record.products_detail || "",
    fulfillment: uniqueList(record.fulfillment),
    sourceUrl: record.source_url || "",
    cornSoyFreeEggs: Boolean(record.corn_soy_free_eggs),
    pastureRaisedElk: Boolean(record.pasture_raised_elk),
    pastureRaisedVenison: Boolean(record.pasture_raised_venison),
    pastureRaisedBoar: Boolean(record.pasture_raised_boar),
    gameMeatStandards: record.game_meat_standards || "",
    venueType: "Farm",
    featured: triple || Boolean(record.multi_category),
    source: "us-farm",
    verificationTags: ["visited_farm_market"],
    verificationNote: verificationNote(record),
    coordMethod,
    tripleCategory: triple,
  };
}

function overlapsCurated(record, lat, lon, curated) {
  const name = normalize(record.name);
  const city = normalize(record.city);
  const state = normalize(record.state);
  return curated.find((place) => {
    const placeName = normalize(place.name);
    const placeCity = normalize(place.city);
    const sameName = placeName === name || placeName.includes(name) || name.includes(placeName);
    const sameCity = city && placeCity && (city === placeCity || placeCity.includes(city) || city.includes(placeCity));
    const sameState = !state || !place.region || normalize(place.region) === state || normalize(place.address).includes(state);
    if (sameName && sameCity && sameState) return true;
    if (Number.isFinite(lat) && Number.isFinite(lon) && Number.isFinite(place.lat) && Number.isFinite(place.lon)) {
      const distance = haversineKm(lat, lon, place.lat, place.lon);
      if (distance <= 0.6 && sameName) return true;
    }
    return false;
  });
}

const source = JSON.parse(fs.readFileSync(sourcePath, "utf8"));
const curated = JSON.parse(fs.readFileSync(curatedPath, "utf8"));
const imported = [];
const enrichments = [];
const methods = { exact: 0, zip: 0, city: 0, state: 0, missing: 0 };

for (const record of source) {
  let lat = record.latitude == null || record.latitude === "" ? NaN : Number(record.latitude);
  let lon = record.longitude == null || record.longitude === "" ? NaN : Number(record.longitude);
  let method = "exact";
  const exact = Number.isFinite(lat) && Number.isFinite(lon) && lat >= -90 && lat <= 90 && lon >= -180 && lon <= 180;
  if (!exact) {
    const fallback = locateFallback(record);
    if (!fallback) {
      methods.missing += 1;
      continue;
    }
    const hash = hash32(record.id);
    lat = fallback.lat + ((hash % 1000) / 1000 - 0.5) * 0.01;
    lon = fallback.lon + (((Math.floor(hash / 1000) % 1000) / 1000) - 0.5) * 0.012;
    method = fallback.method;
  }
  methods[method] += 1;
  const overlap = overlapsCurated(record, lat, lon, curated);
  if (overlap) {
    enrichments.push({
      id: overlap.id,
      farmId: record.id,
      name: record.name,
      lat: Number(lat.toFixed(6)),
      lon: Number(lon.toFixed(6)),
      address: record.full_address || overlap.address,
      city: record.city || overlap.city,
      region: record.state || overlap.region,
      zip: zip5(record.zip),
      website: record.website || overlap.website || "",
      phone: record.phone || "",
      productsDetail: record.products_detail || "",
      fulfillment: uniqueList(record.fulfillment),
      sourceUrl: record.source_url || "",
      cornSoyFreeEggs: Boolean(record.corn_soy_free_eggs),
      pastureRaisedElk: Boolean(record.pasture_raised_elk),
      pastureRaisedVenison: Boolean(record.pasture_raised_venison),
      pastureRaisedBoar: Boolean(record.pasture_raised_boar),
      gameMeatStandards: record.game_meat_standards || "",
      extraCategories: categoriesFor(record),
      highlights: highlightsFor(record),
      featured: isTriple(record) || Boolean(record.multi_category) || Boolean(overlap.featured),
      verificationNote: verificationNote(record),
      coordMethod: method,
    });
    continue;
  }
  imported.push(farmPlace(record, lat, lon, method));
}

fs.writeFileSync(outPath, JSON.stringify(imported));
fs.writeFileSync(enrichmentPath, JSON.stringify(enrichments, null, 2));
console.log(
  JSON.stringify(
    {
      source: source.length,
      imported: imported.length,
      mergedOverlaps: enrichments.length,
      accounted: imported.length + enrichments.length,
      methods,
      overlaps: enrichments.map((row) => ({ farm: row.name, curatedId: row.id })),
    },
    null,
    2,
  ),
);
