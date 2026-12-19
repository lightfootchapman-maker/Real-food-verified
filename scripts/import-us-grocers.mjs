import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import zipcodes from "zipcodes";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const sourcePath = path.join(root, "server/data/us-organic-grocery-stores.json");
const curatedPath = path.join(root, "server/data/curated.json");
const outPath = path.join(root, "server/data/us-grocers.json");
const enrichmentPath = path.join(root, "server/data/curated-grocer-enrichment.json");

const STREET_SKIP = new Set([
  "st",
  "street",
  "ave",
  "avenue",
  "rd",
  "road",
  "blvd",
  "boulevard",
  "dr",
  "drive",
  "ln",
  "lane",
  "way",
  "hwy",
  "highway",
  "pkwy",
  "parkway",
  "n",
  "s",
  "e",
  "w",
  "ne",
  "nw",
  "se",
  "sw",
  "north",
  "south",
  "east",
  "west",
  "suite",
  "ste",
  "unit",
]);

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function zip5(value) {
  const digits = String(value || "").replace(/\D/g, "");
  return digits.length >= 5 ? digits.slice(0, 5) : "";
}

function hash32(value) {
  let hash = 2166136261;
  for (let i = 0; i < value.length; i += 1) {
    hash ^= value.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function streetNumber(value) {
  const match = String(value || "").match(/\b\d{1,6}\b/);
  return match ? match[0] : "";
}

function streetTokens(value) {
  return normalize(value)
    .split(" ")
    .filter((token) => token && !STREET_SKIP.has(token) && !/^\d+$/.test(token));
}

function streetsMatch(a, b) {
  const left = new Set(streetTokens(a));
  const right = streetTokens(b);
  return right.some((token) => left.has(token));
}

function locateFallback(record) {
  const zip = zip5(record.zip_code);
  if (zip) {
    const hit = zipcodes.lookup(zip);
    if (hit?.latitude && hit?.longitude) return { lat: hit.latitude, lon: hit.longitude, method: "zip" };
  }
  if (record.city && record.state) {
    const cityHits = zipcodes.lookupByName(record.city, record.state) || [];
    const cityHit = cityHits.find((hit) => hit.latitude && hit.longitude);
    if (cityHit) return { lat: cityHit.latitude, lon: cityHit.longitude, method: "city" };
  }
  return null;
}

function sourceUrl(record) {
  const source = String(record.source || "").trim();
  return /^https?:\/\//i.test(source) ? source.split(" ")[0] : "";
}

function fullAddress(record) {
  return [record.street_address, record.city, record.state, record.zip_code].filter(Boolean).join(", ");
}

function verificationNote(record) {
  const parts = ["Verified organic grocery listing."];
  if (record.category) parts.push(`Store type: ${record.category}.`);
  if (record.chain_or_network) parts.push(`Chain or network: ${record.chain_or_network}.`);
  const address = fullAddress(record);
  if (address) parts.push(`Address: ${address}.`);
  if (record.source) parts.push(`Source: ${record.source}.`);
  return parts.join(" ");
}

function storePlace(record, lat, lon, method) {
  const id = `grocer-${hash32(`${record.store_name}|${record.street_address}|${record.city}|${record.state}|${record.zip_code}`).toString(16)}`;
  const url = sourceUrl(record);
  return {
    id,
    name: record.store_name,
    brand: record.chain_or_network || "",
    venueType: record.category || "Organic grocery",
    categories: ["organic_grocery"],
    lat: Number(lat.toFixed(6)),
    lon: Number(lon.toFixed(6)),
    address: fullAddress(record),
    city: record.city || "",
    region: record.state || "",
    country: "United States",
    zip: zip5(record.zip_code),
    highlights: [record.category, record.chain_or_network].filter(Boolean),
    website: record.official && url ? url : "",
    notes: "",
    organicStatus: "Organic grocery",
    organicDetails: record.category || "",
    sourceUrl: url,
    sourceLabel: record.source || "",
    featured: false,
    source: "us-grocer",
    verificationTags: ["visited_farm_market"],
    verificationNote: verificationNote(record),
    coordMethod: method,
  };
}

function overlapsCurated(record, curated) {
  const city = normalize(record.city);
  const number = streetNumber(record.street_address);
  return curated.find((place) => {
    if (!place.categories?.includes("organic_grocery")) return false;
    const placeCity = normalize(place.city);
    const sameCity = city && placeCity && (city === placeCity || placeCity.includes(city) || city.includes(placeCity));
    if (!sameCity) return false;
    const placeNumber = streetNumber(place.address);
    if (number && placeNumber && number === placeNumber && streetsMatch(record.street_address, place.address)) return true;
    return false;
  });
}

const source = JSON.parse(fs.readFileSync(sourcePath, "utf8"));
const curated = JSON.parse(fs.readFileSync(curatedPath, "utf8"));
const imported = [];
const enrichments = [];
const methods = { exact: 0, zip: 0, city: 0, missing: 0 };
const usedCurated = new Set();

for (const record of source) {
  let lat = record.lat == null || record.lat === "" ? NaN : Number(record.lat);
  let lon = record.lon == null || record.lon === "" ? NaN : Number(record.lon);
  let method = "exact";
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    const fallback = locateFallback(record);
    if (!fallback) {
      methods.missing += 1;
      continue;
    }
    const hash = hash32(`${record.store_name}|${record.street_address}|${record.zip_code}|${record.city}`);
    lat = fallback.lat + ((hash % 1000) / 1000 - 0.5) * 0.012;
    lon = fallback.lon + (((Math.floor(hash / 1000) % 1000) / 1000) - 0.5) * 0.014;
    method = fallback.method;
  }
  methods[method] += 1;

  const overlap = overlapsCurated(record, curated);
  if (overlap && !usedCurated.has(overlap.id)) {
    usedCurated.add(overlap.id);
    const url = sourceUrl(record);
    enrichments.push({
      id: overlap.id,
      storeName: record.store_name,
      address: fullAddress(record),
      brand: record.chain_or_network || "",
      venueType: record.category || "",
      zip: zip5(record.zip_code),
      website: overlap.website || (record.official && url ? url : ""),
      sourceUrl: url,
      sourceLabel: record.source || "",
      organicStatus: "Organic grocery",
      organicDetails: record.category || "",
      extraCategories: ["organic_grocery"],
      verificationNote: verificationNote(record),
      lat: method === "exact" ? Number(lat.toFixed(6)) : overlap.lat,
      lon: method === "exact" ? Number(lon.toFixed(6)) : overlap.lon,
    });
    continue;
  }
  imported.push(storePlace(record, lat, lon, method));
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
      overlaps: enrichments.map((row) => ({ store: row.storeName, curatedId: row.id, address: row.address })),
    },
    null,
    2,
  ),
);
