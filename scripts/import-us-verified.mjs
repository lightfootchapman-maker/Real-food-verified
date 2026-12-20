import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zipcodes from "zipcodes";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath = path.join(root, "server/data/us-seed-oil-free-restaurants.json");
const organicPath = path.join(root, "server/data/us-organic-restaurants.json");
const curatedPath = path.join(root, "server/data/curated.json");
const outPath = path.join(root, "server/data/us-verified.json");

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

function hash32(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function normalize(value) {
  return String(value || "")
    .normalize("NFKD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function seedRank(level) {
  if (level === "Certified 100% Seed Oil Free") return 3;
  if (level === "100% Seed Oil Free") return 2;
  if (level === "Maybe") return 1;
  return 0;
}

function confirmedSeedOilFree(level) {
  return level === "Certified 100% Seed Oil Free" || level === "100% Seed Oil Free" || level === "Certified";
}

function isCommunityReported(record) {
  return (
    record?.communityReported === true ||
    record?.app_pin_category === "Unverified (Community Reported)" ||
    record?.seed_oil_free_level === "Unverified (Community Reported)"
  );
}

function needsUnverifiedSeedOil(record) {
  if (isCommunityReported(record)) return true;
  if (record.app_pin_category === "Organic (Not Seed Oil Free)") return true;
  return !confirmedSeedOilFree(record.seed_oil_free_level);
}

function scrubScout(value) {
  return String(value || "")
    .replace(/https?:\/\/(?:www\.)?seedoilscout\.com[^\s)"]*/gi, "")
    .replace(/seed oil scout(?:'s)?/gi, "")
    .replace(/\bSOS\b/g, "")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:])/g, "$1")
    .trim();
}

function scrubSourceUrl(value) {
  const url = String(value || "").trim();
  if (/seedoilscout\.com/i.test(url)) return "";
  return url;
}

function normalizeCommunityRecord(record) {
  const cleaned = {
    ...record,
    notes: scrubScout(record.notes),
    organic_details: scrubScout(record.organic_details),
    cooking_oils: scrubScout(record.cooking_oils),
    source_url: scrubSourceUrl(record.source_url),
  };
  if (!isCommunityReported(cleaned)) return cleaned;
  return {
    ...cleaned,
    seed_oil_free_level: "Unverified",
    app_pin_category: "Unverified (Community Reported)",
    communityReported: true,
  };
}

function addressKey(record) {
  return `${normalize(record.name)}|${normalize(record.full_address || record.street_address || record.address)}`;
}

function cityKey(record) {
  return `${normalize(record.name)}|${normalize(record.city)}|${normalize(record.state || record.region)}`;
}

function mergeOrganicRestaurants(seedOilRows, organicRows) {
  const byAddress = new Map();
  const byCity = new Map();
  seedOilRows.forEach((record, index) => {
    const address = addressKey(record);
    if (address.split("|")[1]) byAddress.set(address, index);
    const city = cityKey(record);
    const list = byCity.get(city) || [];
    list.push(index);
    byCity.set(city, list);
  });

  const merged = seedOilRows.map((record) => ({ ...record }));
  let upgraded = 0;
  let added = 0;

  for (const organic of organicRows) {
    let index = -1;
    const address = addressKey(organic);
    if (address.split("|")[1] && byAddress.has(address)) index = byAddress.get(address);
    if (index < 0) {
      const candidates = byCity.get(cityKey(organic)) || [];
      if (candidates.length === 1) index = candidates[0];
      else if (candidates.length > 1) {
        const street = normalize(organic.street_address || organic.full_address);
        const streetMatch = candidates.find((candidate) => {
          const existingStreet = normalize(merged[candidate].street_address || merged[candidate].full_address);
          return street && existingStreet && (existingStreet.includes(street) || street.includes(existingStreet));
        });
        if (streetMatch != null) index = streetMatch;
      }
    }

    const organicStatus = organic.organic_status || "Organic Ingredients";
    const unverified = needsUnverifiedSeedOil(organic);
    if (index >= 0) {
      const current = merged[index];
      const keepConfirmed = confirmedSeedOilFree(current.seed_oil_free_level);
      merged[index] = {
        ...current,
        organic_status: organicStatus,
        organic_details: scrubScout(organic.organic_details || current.organic_details),
        cooking_oils: current.cooking_oils || organic.cooking_oils || "",
        website: current.website || organic.website || "",
        source_url: current.source_url || organic.source_url || "",
        notes: scrubScout(current.notes || organic.notes || ""),
        source_url: scrubSourceUrl(current.source_url || organic.source_url || ""),
        seed_oil_free_level: isCommunityReported(current) || isCommunityReported(organic)
          ? "Unverified"
          : keepConfirmed
            ? current.seed_oil_free_level
            : unverified
              ? "Unverified"
              : organic.seed_oil_free_level || current.seed_oil_free_level,
        app_pin_category: isCommunityReported(current) || isCommunityReported(organic)
          ? "Unverified (Community Reported)"
          : keepConfirmed
            ? current.app_pin_category || organic.app_pin_category
            : organic.app_pin_category,
        communityReported: isCommunityReported(current) || isCommunityReported(organic),
        organic: true,
      };
      upgraded += 1;
      continue;
    }

    const next = {
      ...organic,
      organic_status: organicStatus,
      organic_details: scrubScout(organic.organic_details),
      notes: scrubScout(organic.notes),
      seed_oil_free_level: confirmedSeedOilFree(organic.seed_oil_free_level)
        ? organic.seed_oil_free_level
        : unverified
          ? "Unverified"
          : organic.seed_oil_free_level,
      organic: true,
    };
    const nextIndex = merged.length;
    merged.push(next);
    const nextAddress = addressKey(next);
    if (nextAddress.split("|")[1]) byAddress.set(nextAddress, nextIndex);
    const nextCity = cityKey(next);
    byCity.set(nextCity, [...(byCity.get(nextCity) || []), nextIndex]);
    added += 1;
  }

  return { merged, upgraded, added };
}

function zip5(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.length === 5) return digits;
  if (digits.length === 9) return digits.slice(0, 5);
  return "";
}

function distanceKm(lat1, lon1, lat2, lon2) {
  const toRad = (deg) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function zipFitsRecord(hit, record) {
  if (!hit?.latitude || !hit?.longitude) return false;
  if (record.state && hit.state && hit.state !== record.state) return false;
  const recordCity = normalize(record.city);
  const zipCity = normalize(hit.city);
  if (!recordCity || !zipCity || recordCity === zipCity || recordCity.includes(zipCity) || zipCity.includes(recordCity)) {
    return true;
  }
  const cityHits = zipcodes.lookupByName(record.city, record.state) || [];
  const cityHit = cityHits.find((row) => row.latitude && row.longitude);
  if (!cityHit) return true;
  return distanceKm(hit.latitude, hit.longitude, cityHit.latitude, cityHit.longitude) <= 40;
}

function locate(record) {
  const zip = zip5(record.zip);
  if (zip) {
    const hit = zipcodes.lookup(zip);
    if (zipFitsRecord(hit, record)) {
      return { lat: hit.latitude, lon: hit.longitude, method: "zip" };
    }
  }
  const cityHits = zipcodes.lookupByName(record.city, record.state) || [];
  const cityHit = cityHits.find((hit) => hit.latitude && hit.longitude);
  if (cityHit) {
    return { lat: cityHit.latitude, lon: cityHit.longitude, method: "city" };
  }
  const centroid = STATE_CENTROIDS[record.state];
  if (centroid) return { lat: centroid[0], lon: centroid[1], method: "state" };
  return null;
}

function jitter(id, lat, lon) {
  const hash = hash32(id);
  const dLat = ((hash % 1000) / 1000 - 0.5) * 0.014;
  const dLon = (((Math.floor(hash / 1000) % 1000) / 1000) - 0.5) * 0.018;
  return { lat: lat + dLat, lon: lon + dLon };
}

function categoriesFor(record) {
  const categories = [];
  if (isCommunityReported(record) || record.seed_oil_free_level === "Unverified") {
    if (
      record.organic === true ||
      ["Certified Organic", "Organic Ingredients", "Partially Organic"].includes(record.organic_status)
    ) {
      categories.push("organic");
    }
    if (record.category === "Bakery") categories.push("bakery");
    if (record.refined_sugar_free === "Yes" || record.refined_sugar_free === "Partial / Options") {
      categories.push("refined_sugar_free");
    }
    return categories;
  }
  if (
    record.seed_oil_free_level === "Certified 100% Seed Oil Free" ||
    record.seed_oil_free_level === "100% Seed Oil Free"
  ) {
    categories.push("seed_oil_free");
  }
  if (record.seed_oil_free_level === "Maybe") categories.push("maybe");
  if (
    record.organic === true ||
    ["Certified Organic", "Organic Ingredients", "Partially Organic"].includes(record.organic_status)
  ) {
    categories.push("organic");
  }
  if (record.category === "Bakery") categories.push("bakery");
  if (record.refined_sugar_free === "Yes" || record.refined_sugar_free === "Partial / Options") {
    categories.push("refined_sugar_free");
  }
  return categories;
}

function highlightsFor(record) {
  const highlights = [];
  if (isCommunityReported(record)) highlights.push("Community Reported · Unverified");
  else if (record.seed_oil_free_level === "Unverified") highlights.push("Seed Oil Status: Unverified");
  else if (record.seed_oil_free_level) highlights.push(record.seed_oil_free_level);
  if (record.organic_status && record.organic_status !== "Not Specified") highlights.push(record.organic_status);
  if (record.category === "Bakery") highlights.push("Bakery");
  if (record.refined_sugar_free === "Yes") highlights.push("Refined Sugar Free");
  if (record.refined_sugar_free === "Partial / Options") highlights.push("Refined sugar free options");
  if (record.cooking_oils) highlights.push(record.cooking_oils);
  return highlights.slice(0, 4);
}

function verificationNote(record) {
  const parts = [];
  if (isCommunityReported(record)) {
    parts.push("Community Reported · Unverified.");
  } else if (record.seed_oil_free_level === "Maybe") {
    parts.push("Maybe Seed Oil Free.");
  } else if (record.seed_oil_free_level === "Unverified") {
    parts.push("Seed oil status: Unverified.");
  } else if (record.seed_oil_free_level) {
    parts.push(`${record.seed_oil_free_level}.`);
  }
  if (record.cooking_oils) parts.push(`Cooking oils: ${record.cooking_oils}.`);
  if (record.organic_details) parts.push(record.organic_details);
  if (record.notes) parts.push(record.notes);
  if (record.source_url) parts.push(`Source: ${record.source_url}`);
  return parts.join(" ");
}

function streetNumber(value) {
  const match = String(value || "").match(/\b\d{1,6}\b/);
  return match ? match[0] : "";
}

function namesMatch(a, b) {
  const left = normalize(a);
  const right = normalize(b);
  if (!left || !right) return false;
  if (left === right) return true;
  const shorter = left.length <= right.length ? left : right;
  const longer = left.length <= right.length ? right : left;
  if (shorter.length >= 8 && longer.startsWith(shorter)) return true;
  const leftHead = left.split(" ").slice(0, 2).join(" ");
  const rightHead = right.split(" ").slice(0, 2).join(" ");
  return leftHead.length >= 6 && leftHead === rightHead;
}

function overlapsCurated(record, curated) {
  const city = normalize(record.city);
  const address = normalize(record.street_address || record.full_address);
  const number = streetNumber(record.street_address || record.full_address);
  return curated.find((place) => {
    const curatedCats = place.categories || [];
    const curatedIsMarketOrGrocer = curatedCats.includes("farmers_market") || curatedCats.includes("organic_grocery");
    if (curatedIsMarketOrGrocer && normalize(place.name) !== normalize(record.name)) return false;
    if (!namesMatch(place.name, record.name)) return false;
    const placeCity = normalize(place.city);
    const placeAddress = normalize(place.address);
    const placeNumber = streetNumber(place.address);
    const sameCity = Boolean(city && placeCity && city === placeCity);
    if (number && placeNumber) return sameCity && number === placeNumber;
    if (address && placeAddress && (placeAddress.includes(address) || address.includes(placeAddress))) return true;
    return sameCity && (!number || !placeNumber);
  });
}

const seedOilSource = JSON.parse(fs.readFileSync(sourcePath, "utf8")).map(normalizeCommunityRecord);
const organicSource = fs.existsSync(organicPath) ? JSON.parse(fs.readFileSync(organicPath, "utf8")).map(normalizeCommunityRecord) : [];
const organicMerge = mergeOrganicRestaurants(seedOilSource, organicSource);
const source = organicMerge.merged;
const curated = JSON.parse(fs.readFileSync(curatedPath, "utf8"));
const previousPlaces = fs.existsSync(outPath) ? JSON.parse(fs.readFileSync(outPath, "utf8")) : [];
const previousByKey = new Map(
  previousPlaces
    .filter((place) => place.coordMethod === "address" && Number.isFinite(place.lat) && Number.isFinite(place.lon))
    .map((place) => [`${normalize(place.name)}|${normalize(place.address)}`, place]),
);
const imported = [];
const skipped = [];
const enrichments = [];
const methods = { zip: 0, city: 0, state: 0, missing: 0 };

for (const record of source) {
  const overlap = overlapsCurated(record, curated);
  if (overlap) {
    skipped.push({ name: record.name, city: record.city, address: record.full_address, curatedId: overlap.id, curatedName: overlap.name });
    const enrichment = {
      id: overlap.id,
      brand: record.brand_or_chain || "",
      venueType: record.category || "Restaurant",
      zip: zip5(record.zip) || String(record.zip || ""),
      cookingOils: record.cooking_oils || "",
      organicStatus: record.organic_status || "Not Specified",
      organicDetails: record.organic_details || "",
      seedOilFreeLevel: record.seed_oil_free_level || "",
      refinedSugarFree: record.refined_sugar_free || "Not Specified",
      sourceUrl: record.source_url || "",
      website: record.website || overlap.website || "",
      notes: record.notes || overlap.notes || "",
      extraCategories: categoriesFor(record),
      verificationNote: verificationNote(record),
    };
    const existing = enrichments.findIndex((item) => item.id === overlap.id);
    if (existing === -1) enrichments.push(enrichment);
    else if (seedRank(enrichment.seedOilFreeLevel) >= seedRank(enrichments[existing].seedOilFreeLevel)) {
      enrichments[existing] = enrichment;
    }
    continue;
  }
  const id = `us-${hash32(`${record.name}|${record.full_address}|${record.city}|${record.state}`).toString(16)}`;
  const address = record.full_address || [record.street_address, record.city, record.state, record.zip].filter(Boolean).join(", ");
  const previous = previousByKey.get(`${normalize(record.name)}|${normalize(address)}`);
  const point = previous
    ? { lat: previous.lat, lon: previous.lon, method: "address" }
    : locate(record);
  if (!point) {
    methods.missing += 1;
    continue;
  }
  methods[point.method] = (methods[point.method] || 0) + 1;
  const placed = previous ? { lat: previous.lat, lon: previous.lon } : jitter(id, point.lat, point.lon);
  const featured =
    record.seed_oil_free_level === "Certified 100% Seed Oil Free" || record.organic_status === "Certified Organic";
  imported.push({
    id,
    name: record.name,
    brand: record.brand_or_chain || "",
    venueType: record.category || "Restaurant",
    categories: categoriesFor(record),
    lat: Number(placed.lat.toFixed(6)),
    lon: Number(placed.lon.toFixed(6)),
    address: record.full_address || [record.street_address, record.city, record.state, record.zip].filter(Boolean).join(", "),
    city: record.city || "",
    region: record.state || "",
    country: "United States",
    zip: zip5(record.zip) || String(record.zip || ""),
    highlights: highlightsFor(record),
    website: record.website || "",
      notes: scrubScout(record.notes),
      cookingOils: scrubScout(record.cooking_oils),
      organicStatus: record.organic_status || "Not Specified",
      organicDetails: scrubScout(record.organic_details),
      seedOilFreeLevel: isCommunityReported(record) ? "Unverified" : record.seed_oil_free_level || "",
      refinedSugarFree: record.refined_sugar_free || "Not Specified",
      sourceUrl: scrubSourceUrl(record.source_url),
      communityReported: isCommunityReported(record),
      featured: isCommunityReported(record) ? false : featured,
      source: "us-verified",
      verificationTags: isCommunityReported(record) ? [] : ["checked_menu"],
    verificationNote: verificationNote(record),
    coordMethod: point.method,
  });
}

fs.writeFileSync(outPath, JSON.stringify(imported));
fs.writeFileSync(path.join(root, "server/data/curated-us-enrichment.json"), JSON.stringify(enrichments, null, 2));
console.log(
  JSON.stringify(
    {
      source: source.length,
      seedOilSource: seedOilSource.length,
      organicSource: organicSource.length,
      organicUpgraded: organicMerge.upgraded,
      organicAdded: organicMerge.added,
      imported: imported.length,
      skippedOverlaps: skipped.length,
      accounted: imported.length + skipped.length,
      skipped,
      methods,
      missingCoords: methods.missing,
    },
    null,
    2,
  ),
);
