import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import { withFarmProducts } from "./farmProducts.js";
import { countFilterFacets, isFarmPlace, matchesPlaceFilters } from "./placeMatch.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, "data");
const dbPath = path.join(dataDir, "real-food-verified.db");
const curatedPath = path.join(root, "server/data/curated.json");
const usVerifiedPath = path.join(root, "server/data/us-verified.json");
const enrichmentPath = path.join(root, "server/data/curated-us-enrichment.json");
const farmsPath = path.join(root, "server/data/us-farms.json");
const farmEnrichmentPath = path.join(root, "server/data/curated-farm-enrichment.json");
const grocersPath = path.join(root, "server/data/us-grocers.json");
const grocerEnrichmentPath = path.join(root, "server/data/curated-grocer-enrichment.json");

fs.mkdirSync(dataDir, { recursive: true });

export const db = new DatabaseSync(dbPath);

function ensureColumn(table, column, definition) {
  const cols = db.prepare(`PRAGMA table_info(${table})`).all().map((row) => row.name);
  if (!cols.includes(column)) db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
}

db.exec(`
  CREATE TABLE IF NOT EXISTS places (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    categories TEXT NOT NULL,
    lat REAL NOT NULL,
    lon REAL NOT NULL,
    address TEXT,
    city TEXT,
    region TEXT,
    country TEXT,
    highlights TEXT,
    website TEXT,
    notes TEXT,
    market_days TEXT,
    featured INTEGER DEFAULT 0,
    source TEXT NOT NULL,
    created_at TEXT NOT NULL,
    verification_tags TEXT,
    verification_note TEXT
  );
  CREATE TABLE IF NOT EXISTS comments (
    id TEXT PRIMARY KEY,
    place_id TEXT NOT NULL,
    author TEXT NOT NULL,
    body TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS place_verifications (
    place_id TEXT PRIMARY KEY,
    verified INTEGER NOT NULL,
    updated_at TEXT NOT NULL,
    verified_by TEXT
  );
  CREATE TABLE IF NOT EXISTS verification_requests (
    id TEXT PRIMARY KEY,
    place_id TEXT NOT NULL,
    place_name TEXT NOT NULL,
    city TEXT,
    region TEXT,
    requested_by TEXT,
    requested_email TEXT,
    note TEXT,
    status TEXT NOT NULL,
    created_at TEXT NOT NULL,
    resolved_at TEXT
  );
  CREATE TABLE IF NOT EXISTS product_reviews (
    id TEXT PRIMARY KEY,
    product_id TEXT NOT NULL,
    rating REAL NOT NULL,
    comment TEXT NOT NULL,
    author TEXT NOT NULL,
    created_at TEXT NOT NULL,
    user_id TEXT
  );
  CREATE TABLE IF NOT EXISTS cache (
    key TEXT PRIMARY KEY,
    payload TEXT NOT NULL,
    expires_at INTEGER NOT NULL
  );
  CREATE TABLE IF NOT EXISTS subscribers (
    token TEXT PRIMARY KEY,
    plan TEXT NOT NULL,
    status TEXT NOT NULL,
    provider TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);

ensureColumn("places", "verification_tags", "TEXT");
ensureColumn("places", "verification_note", "TEXT");
ensureColumn("places", "brand", "TEXT");
ensureColumn("places", "venue_type", "TEXT");
ensureColumn("places", "zip", "TEXT");
ensureColumn("places", "cooking_oils", "TEXT");
ensureColumn("places", "organic_status", "TEXT");
ensureColumn("places", "organic_details", "TEXT");
ensureColumn("places", "seed_oil_free_level", "TEXT");
ensureColumn("places", "refined_sugar_free", "TEXT");
ensureColumn("places", "source_url", "TEXT");
ensureColumn("places", "phone", "TEXT");
ensureColumn("places", "products_detail", "TEXT");
ensureColumn("places", "fulfillment", "TEXT");
ensureColumn("places", "source_label", "TEXT");
ensureColumn("places", "last_verified", "TEXT");
ensureColumn("places", "corn_soy_free_eggs", "INTEGER");
ensureColumn("places", "game_meat_standards", "TEXT");
ensureColumn("places", "community_reported", "INTEGER");
ensureColumn("subscribers", "trial_ends_at", "TEXT");
db.prepare(
  "UPDATE places SET last_verified = created_at WHERE source = 'community' AND (last_verified IS NULL OR last_verified = '')",
).run();
ensureColumn("places", "submitted_by", "TEXT");
ensureColumn("comments", "user_id", "TEXT");
ensureColumn("comments", "avatar_url", "TEXT");

db.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    google_sub TEXT UNIQUE,
    email TEXT NOT NULL,
    name TEXT NOT NULL,
    avatar_url TEXT,
    provider TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS sessions (
    token_hash TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS user_saved (
    user_id TEXT NOT NULL,
    place_id TEXT NOT NULL,
    collection TEXT,
    PRIMARY KEY (user_id, place_id)
  );
  CREATE TABLE IF NOT EXISTS user_preferences (
    user_id TEXT PRIMARY KEY,
    prefs TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS corrections (
    id TEXT PRIMARY KEY,
    place_id TEXT NOT NULL,
    user_id TEXT NOT NULL,
    author TEXT NOT NULL,
    role TEXT NOT NULL,
    note TEXT NOT NULL,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS trending_products (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    brand TEXT NOT NULL,
    fat_oil TEXT NOT NULL,
    category TEXT NOT NULL,
    verification_badge TEXT NOT NULL,
    notes TEXT,
    sample INTEGER DEFAULT 0,
    source TEXT NOT NULL,
    submitted_by TEXT,
    verification_tags TEXT,
    verification_note TEXT,
    created_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS user_subscriptions (
    user_id TEXT PRIMARY KEY,
    plan TEXT NOT NULL,
    status TEXT NOT NULL,
    provider TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );
`);
ensureColumn("user_subscriptions", "trial_ends_at", "TEXT");
ensureColumn("trending_products", "rank", "INTEGER");
ensureColumn("trending_products", "organic_status", "TEXT");
ensureColumn("trending_products", "sweetener", "TEXT");
ensureColumn("trending_products", "url", "TEXT");
ensureColumn("trending_products", "image_url", "TEXT");
ensureColumn("trending_products", "ingredients", "TEXT");
ensureColumn("trending_products", "price", "TEXT");
ensureColumn("trending_products", "price_note", "TEXT");
ensureColumn("trending_products", "price_source_url", "TEXT");

db.exec(`
  CREATE INDEX IF NOT EXISTS idx_places_lat_lon ON places(lat, lon);
  CREATE INDEX IF NOT EXISTS idx_places_source ON places(source);
`);

let placeCache = null;

function rowToPlace(row) {
  return withFarmProducts({
    id: row.id,
    name: row.name,
    categories: JSON.parse(row.categories),
    lat: row.lat,
    lon: row.lon,
    address: row.address || "",
    city: row.city || "",
    region: row.region || "",
    country: row.country || "",
    highlights: row.highlights ? JSON.parse(row.highlights) : [],
    website: row.website || "",
    notes: row.notes || "",
    marketDays: row.market_days || "",
    featured: Boolean(row.featured),
    source: row.source,
    createdAt: row.created_at,
    verificationTags: row.verification_tags ? JSON.parse(row.verification_tags) : [],
    verificationNote: row.verification_note || "",
    brand: row.brand || "",
    venueType: row.venue_type || "",
    zip: row.zip || "",
    cookingOils: row.cooking_oils || "",
    organicStatus: row.organic_status || "",
    organicDetails: row.organic_details || "",
    seedOilFreeLevel: row.seed_oil_free_level || "",
    refinedSugarFree: row.refined_sugar_free || "",
    sourceUrl: row.source_url || "",
    phone: row.phone || "",
    productsDetail: row.products_detail || "",
    fulfillment: row.fulfillment || "",
    sourceLabel: row.source_label || "",
    lastVerified: row.last_verified || "",
    cornSoyFreeEggs: Boolean(row.corn_soy_free_eggs),
    gameMeatStandards: row.game_meat_standards || "",
    communityReported: Boolean(row.community_reported),
  });
}

function verificationSets() {
  return {
    verified: new Set(db.prepare("SELECT place_id FROM place_verifications WHERE verified = 1").all().map((row) => row.place_id)),
    pending: new Set(db.prepare("SELECT place_id FROM verification_requests WHERE status = 'pending'").all().map((row) => row.place_id)),
  };
}

function applyStoredVerification(place, sets = verificationSets()) {
  const verified = sets.verified.has(place.id);
  const pending = !verified && sets.pending.has(place.id);
  if (!verified && !pending && !place.rfvVerified && !place.verificationStatus) return place;
  return {
    ...place,
    rfvVerified: verified,
    verificationStatus: verified ? "verified" : pending ? "pending" : "",
  };
}

function refreshPlaceCache() {
  const sets = verificationSets();
  placeCache = db.prepare("SELECT * FROM places").all().map((row) => applyStoredVerification(rowToPlace(row), sets));
  return placeCache;
}

const insertPlace = db.prepare(`
  INSERT OR REPLACE INTO places (
    id, name, categories, lat, lon, address, city, region, country,
    highlights, website, notes, market_days, featured, source, created_at,
    verification_tags, verification_note, brand, venue_type, zip, cooking_oils,
    organic_status, organic_details, seed_oil_free_level, refined_sugar_free, source_url,
    phone, products_detail, fulfillment, source_label, last_verified, corn_soy_free_eggs, game_meat_standards, community_reported
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

function datesBySource(source) {
  return new Map(
    db.prepare("SELECT id, created_at, last_verified FROM places WHERE source = ?").all(source).map((row) => [row.id, row]),
  );
}

function writePlace(place, source, createdAt) {
  const existing = db.prepare("SELECT created_at, last_verified FROM places WHERE id = ?").get(place.id);
  const recordedAt = existing?.created_at || createdAt;
  const lastVerified = place.lastVerified || existing?.last_verified || "";
  insertPlace.run(
    place.id,
    place.name,
    JSON.stringify(place.categories || []),
    place.lat,
    place.lon,
    place.address || "",
    place.city || "",
    place.region || "",
    place.country || "",
    JSON.stringify(place.highlights || []),
    place.website || "",
    place.notes || "",
    place.marketDays || "",
    place.featured ? 1 : 0,
    source,
    recordedAt,
    JSON.stringify(place.verificationTags || []),
    place.verificationNote || "",
    place.brand || "",
    place.venueType || "",
    place.zip || "",
    place.cookingOils || "",
    place.organicStatus || "",
    place.organicDetails || "",
    place.seedOilFreeLevel || "",
    place.refinedSugarFree || "",
    place.sourceUrl || "",
    place.phone || "",
    place.productsDetail || "",
    place.fulfillment || "",
    place.sourceLabel || "",
    lastVerified,
    place.cornSoyFreeEggs ? 1 : 0,
    place.gameMeatStandards || "",
    place.communityReported ? 1 : 0,
  );
}

export function seedCurated() {
  if (!fs.existsSync(curatedPath)) {
    console.warn("Curated dataset missing at", curatedPath);
    return 0;
  }
  const curated = JSON.parse(fs.readFileSync(curatedPath, "utf8"));
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    for (const place of curated) writePlace(place, "curated", now);
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  applyCuratedEnrichment();
  refreshPlaceCache();
  return curated.length;
}

function applyCuratedEnrichment() {
  if (!fs.existsSync(enrichmentPath)) return 0;
  const enrichments = JSON.parse(fs.readFileSync(enrichmentPath, "utf8"));
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    for (const extra of enrichments) {
      const current = getPlace(extra.id);
      if (!current) continue;
      const categories = [...new Set([...(current.categories || []), ...(extra.extraCategories || [])])].filter((cat) => {
        if (extra.seedOilFreeLevel === "Maybe") return cat !== "seed_oil_free";
        if (extra.seedOilFreeLevel === "Unverified") return cat !== "seed_oil_free" && cat !== "maybe";
        if (extra.seedOilFreeLevel === "Certified 100% Seed Oil Free" || extra.seedOilFreeLevel === "100% Seed Oil Free") {
          return cat !== "maybe";
        }
        return true;
      });
      if (
        (extra.seedOilFreeLevel === "Certified 100% Seed Oil Free" || extra.seedOilFreeLevel === "100% Seed Oil Free") &&
        !categories.includes("seed_oil_free")
      ) {
        categories.push("seed_oil_free");
      }
      if (extra.seedOilFreeLevel === "Maybe" && !categories.includes("maybe")) categories.push("maybe");
      writePlace(
        {
          ...current,
          categories,
          brand: extra.brand || current.brand,
          venueType: extra.venueType || current.venueType,
          zip: extra.zip || current.zip,
          cookingOils: extra.cookingOils || current.cookingOils,
          organicStatus: extra.organicStatus || current.organicStatus,
          organicDetails: extra.organicDetails || current.organicDetails,
          seedOilFreeLevel: extra.seedOilFreeLevel || current.seedOilFreeLevel,
          refinedSugarFree: extra.refinedSugarFree || current.refinedSugarFree,
          sourceUrl: extra.sourceUrl || current.sourceUrl,
          website: extra.website || current.website,
          notes: extra.notes || current.notes,
          verificationNote: extra.verificationNote || current.verificationNote,
        },
        current.source,
        current.createdAt || now,
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return enrichments.length;
}

export function seedUsVerified() {
  if (!fs.existsSync(usVerifiedPath)) {
    console.warn("US verified dataset missing at", usVerifiedPath);
    return 0;
  }
  const places = JSON.parse(fs.readFileSync(usVerifiedPath, "utf8"));
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    const previous = datesBySource("us-verified");
    db.prepare("DELETE FROM places WHERE source = 'us-verified'").run();
    for (const place of places) {
      const prior = previous.get(place.id);
      writePlace(
        { ...place, lastVerified: place.lastVerified || prior?.last_verified || "" },
        "us-verified",
        place.createdAt || prior?.created_at || now,
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  refreshPlaceCache();
  return places.length;
}

export function seedUsFarms() {
  if (!fs.existsSync(farmsPath)) {
    console.warn("US farm dataset missing at", farmsPath);
    return 0;
  }
  const places = JSON.parse(fs.readFileSync(farmsPath, "utf8"));
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    const previous = datesBySource("us-farm");
    db.prepare("DELETE FROM places WHERE source = 'us-farm'").run();
    for (const place of places) {
      const prior = previous.get(place.id);
      writePlace({ ...place, lastVerified: prior?.last_verified || "" }, "us-farm", prior?.created_at || now);
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  applyFarmEnrichment();
  refreshPlaceCache();
  return places.length;
}

function applyFarmEnrichment() {
  if (!fs.existsSync(farmEnrichmentPath)) return 0;
  const enrichments = JSON.parse(fs.readFileSync(farmEnrichmentPath, "utf8"));
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    for (const extra of enrichments) {
      const current = getPlace(extra.id);
      if (!current) continue;
      const categories = [...new Set([...(current.categories || []), ...(extra.extraCategories || [])])];
      writePlace(
        {
          ...current,
          categories,
          lat: extra.lat ?? current.lat,
          lon: extra.lon ?? current.lon,
          address: extra.address || current.address,
          city: extra.city || current.city,
          region: extra.region || current.region,
          zip: extra.zip || current.zip,
          website: extra.website || current.website,
          phone: extra.phone || current.phone,
          productsDetail: extra.productsDetail || current.productsDetail,
          fulfillment: extra.fulfillment || current.fulfillment,
          sourceUrl: extra.sourceUrl || current.sourceUrl,
          cornSoyFreeEggs: Boolean(extra.cornSoyFreeEggs || current.cornSoyFreeEggs),
          gameMeatStandards: extra.gameMeatStandards || current.gameMeatStandards,
          highlights: extra.highlights?.length ? extra.highlights : current.highlights,
          featured: Boolean(extra.featured || current.featured),
          venueType: current.venueType || "Farm",
          notes: extra.productsDetail || current.notes,
          verificationNote: extra.verificationNote || current.verificationNote,
          verificationTags: current.verificationTags?.length ? current.verificationTags : ["visited_farm_market"],
        },
        current.source,
        current.createdAt || now,
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return enrichments.length;
}

export function seedUsGrocers() {
  if (!fs.existsSync(grocersPath)) {
    console.warn("US grocery dataset missing at", grocersPath);
    return 0;
  }
  const places = JSON.parse(fs.readFileSync(grocersPath, "utf8"));
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    const previous = datesBySource("us-grocer");
    db.prepare("DELETE FROM places WHERE source = 'us-grocer'").run();
    for (const place of places) {
      const prior = previous.get(place.id);
      writePlace({ ...place, lastVerified: prior?.last_verified || "" }, "us-grocer", prior?.created_at || now);
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  applyGrocerEnrichment();
  refreshPlaceCache();
  return places.length;
}

function applyGrocerEnrichment() {
  if (!fs.existsSync(grocerEnrichmentPath)) return 0;
  const enrichments = JSON.parse(fs.readFileSync(grocerEnrichmentPath, "utf8"));
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    for (const extra of enrichments) {
      const current = getPlace(extra.id);
      if (!current) continue;
      const categories = [...new Set([...(current.categories || []), ...(extra.extraCategories || [])])];
      writePlace(
        {
          ...current,
          categories,
          lat: extra.lat ?? current.lat,
          lon: extra.lon ?? current.lon,
          address: extra.address || current.address,
          brand: extra.brand || current.brand,
          venueType: extra.venueType || current.venueType,
          zip: extra.zip || current.zip,
          website: extra.website || current.website,
          sourceUrl: extra.sourceUrl || current.sourceUrl,
          sourceLabel: extra.sourceLabel || current.sourceLabel,
          organicStatus: extra.organicStatus || current.organicStatus,
          organicDetails: extra.organicDetails || current.organicDetails,
          verificationNote: extra.verificationNote || current.verificationNote,
        },
        current.source,
        current.createdAt || now,
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return enrichments.length;
}

export function listPlaces() {
  if (!placeCache) refreshPlaceCache();
  return placeCache;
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

function placeMatchesQuery(place, q) {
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

function inBounds(place, bounds) {
  if (!bounds) return true;
  if (place.lat < bounds.south || place.lat > bounds.north) return false;
  if (bounds.north - bounds.south > 120 || Math.abs(bounds.east - bounds.west) > 300) return true;
  if (bounds.west <= bounds.east) return place.lon >= bounds.west && place.lon <= bounds.east;
  return place.lon >= bounds.west || place.lon <= bounds.east;
}

function verifiedIdSet(value) {
  const list = Array.isArray(value) ? value : String(value || "").split(",");
  return new Set(list.map((id) => String(id).trim()).filter(Boolean).slice(0, 400));
}

function withVerified(place) {
  return place;
}

export function queryPlaces(options = {}) {
  const q = String(options.q || "").trim().toLowerCase();
  const includeMaybe = options.includeMaybe !== false;
  const originLat = Number(options.lat);
  const originLon = Number(options.lon);
  const hasOrigin = Number.isFinite(originLat) && Number.isFinite(originLon);
  const radiusMiles = Number(options.radiusMiles);
  const radiusKm = Number.isFinite(radiusMiles) && radiusMiles > 0 ? radiusMiles * 1.60934 : null;
  const bounds = options.bounds || null;
  const searched = listPlaces().filter((place) => placeMatchesQuery(place, q));
  const counts = {
    all: 0,
    organic: 0,
    seed_oil_free: 0,
    maybe: 0,
    raw_dairy: 0,
    organic_grocery: 0,
    farmers_market: 0,
    bakery: 0,
    refined_sugar_free: 0,
    farm: 0,
    grass_fed_meat: 0,
    grass_fed_beef: 0,
    pork: 0,
    chicken: 0,
    corn_soy_free: 0,
    game_meat: 0,
    multi_category: 0,
    rfv_verified: 0,
  };
  const inRadius = searched.filter((place) => {
    const isMaybe = place.categories.includes("maybe");
    if (!includeMaybe && isMaybe) return false;
    if (radiusKm != null && hasOrigin && haversineKm(originLat, originLon, place.lat, place.lon) > radiusKm) return false;
    return true;
  });
  for (const place of inRadius) {
    const isMaybe = place.categories.includes("maybe");
    if (isMaybe) counts.maybe += 1;
    counts.all += 1;
    if (isFarmPlace(place) && counts.farm != null) counts.farm += 1;
    if (place.rfvVerified) counts.rfv_verified += 1;
    for (const cat of place.categories) {
      if (cat !== "maybe" && counts[cat] != null) counts[cat] += 1;
    }
  }
  Object.assign(counts, countFilterFacets(inRadius));
  counts.grass_fed_beef = counts.grass_fed;
  counts.grass_fed_meat = counts.grass_fed;

  let matched = searched.filter((place) => {
    if (!matchesPlaceFilters(place, options)) return false;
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

export function clusterMapPlaces(places, zoom) {
  const verified = places.filter((place) => place.rfvVerified);
  const rest = places.filter((place) => !place.rfvVerified);
  const cell = zoom <= 3 ? 12 : zoom <= 4 ? 7 : zoom <= 5 ? 3.2 : zoom <= 6 ? 1.8 : zoom <= 7 ? 0.9 : zoom <= 8 ? 0.45 : zoom <= 9 ? 0.22 : zoom <= 10 ? 0.12 : 0.06;
  const groups = new Map();
  for (const place of rest) {
    const key = `${Math.round(place.lat / cell)}:${Math.round(place.lon / cell)}`;
    const group = groups.get(key);
    if (group) group.push(place);
    else groups.set(key, [place]);
  }
  const clusters = [];
  const singles = [];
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

function densestClusterFocus(group) {
  const bins = new Map();
  for (const place of group) {
    const key = `${Math.round(place.lat / 0.28)}:${Math.round(place.lon / 0.28)}`;
    const bin = bins.get(key);
    if (bin) bin.push(place);
    else bins.set(key, [place]);
  }
  let best = [];
  for (const bin of bins.values()) {
    if (bin.length > best.length) best = bin;
  }
  if (!best.length) best = group;
  return {
    lat: best.reduce((sum, place) => sum + place.lat, 0) / best.length,
    lon: best.reduce((sum, place) => sum + place.lon, 0) / best.length,
  };
}

export function compactPlace(place) {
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
    communityReported: Boolean(place.communityReported),
  };
}


function placeText(place) {
  return [place.name, place.notes, place.productsDetail, place.fulfillment, place.gameMeatStandards, ...(place.highlights || [])].join(" ");
}

export function homeSections(options = {}) {
  const originLat = Number(options.lat);
  const originLon = Number(options.lon);
  const hasOrigin = Number.isFinite(originLat) && Number.isFinite(originLon);
  const withDistance = listPlaces().map((place) => ({
    ...place,
    distanceKm: hasOrigin ? haversineKm(originLat, originLon, place.lat, place.lon) : undefined,
  }));
  const byDistance = (a, b) => (a.distanceKm ?? 1e9) - (b.distanceKm ?? 1e9) || a.name.localeCompare(b.name);
  const restaurantRank = (place) => (place.categories.includes("seed_oil_free") || place.categories.includes("organic") ? 0 : 1);
  const restaurants = withDistance
    .filter((place) => place.categories.includes("seed_oil_free") || place.categories.includes("organic") || place.source === "us-verified")
    .sort((a, b) => restaurantRank(a) - restaurantRank(b) || (hasOrigin ? byDistance(a, b) : Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name)))
    .slice(0, 12);
  const farms = withDistance.filter(isFarmPlace).sort(hasOrigin ? byDistance : (a, b) => a.name.localeCompare(b.name)).slice(0, 12);
  const isGenuinelyVerified = (place) => {
    if (place.rfvVerified) return true;
    const tags = place.verificationTags || [];
    return tags.includes("confirmed_owner") || tags.includes("asked_staff");
  };
  const verifiedPool = (predicate) =>
    withDistance
      .filter((place) => isGenuinelyVerified(place) && predicate(place))
      .sort(hasOrigin ? byDistance : (a, b) => Number(b.featured) - Number(a.featured) || a.name.localeCompare(b.name));
  const recent = [];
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

function compactHomePlace(place) {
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
    communityReported: Boolean(place.communityReported),
  };
}

export function getPlacesByIds(ids) {
  const wanted = new Set(ids);
  return listPlaces().filter((place) => wanted.has(place.id));
}

export function getPlace(id) {
  const row = db.prepare("SELECT * FROM places WHERE id = ?").get(id);
  return row ? applyStoredVerification(rowToPlace(row)) : null;
}

function rowToVerificationRequest(row) {
  return {
    id: row.id,
    placeId: row.place_id,
    placeName: row.place_name,
    city: row.city || "",
    region: row.region || "",
    requestedBy: row.requested_by || "RFV Member",
    requestedEmail: row.requested_email || "",
    note: row.note || "",
    status: row.status,
    createdAt: row.created_at,
  };
}

export function listVerifiedPlaceIds() {
  return db
    .prepare("SELECT place_id FROM place_verifications WHERE verified = 1")
    .all()
    .map((row) => row.place_id);
}

export function listVerificationRequests(status) {
  const rows = status
    ? db.prepare("SELECT * FROM verification_requests WHERE status = ? ORDER BY created_at DESC").all(status)
    : db.prepare("SELECT * FROM verification_requests ORDER BY created_at DESC").all();
  return rows.map(rowToVerificationRequest);
}

export function setPlaceVerified(placeId, verified, verifiedBy = "") {
  const now = new Date().toISOString();
  db.prepare(`
    INSERT INTO place_verifications (place_id, verified, updated_at, verified_by)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(place_id) DO UPDATE SET verified = excluded.verified, updated_at = excluded.updated_at, verified_by = excluded.verified_by
  `).run(placeId, verified ? 1 : 0, now, verifiedBy);
  if (verified) {
    db.prepare("UPDATE verification_requests SET status = 'approved', resolved_at = ? WHERE place_id = ? AND status = 'pending'").run(now, placeId);
  }
  refreshPlaceCache();
  return getPlace(placeId);
}

export function addVerificationRequest(input) {
  const existing = db
    .prepare("SELECT * FROM verification_requests WHERE place_id = ? AND status = 'pending'")
    .get(input.placeId);
  if (existing) return rowToVerificationRequest(existing);
  const id = `verify-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO verification_requests (
      id, place_id, place_name, city, region, requested_by, requested_email, note, status, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'pending', ?)
  `).run(
    id,
    input.placeId,
    input.placeName,
    input.city || "",
    input.region || "",
    input.requestedBy || "RFV Member",
    input.requestedEmail || "",
    input.note || "",
    createdAt,
  );
  refreshPlaceCache();
  return rowToVerificationRequest(db.prepare("SELECT * FROM verification_requests WHERE id = ?").get(id));
}

export function resolveVerificationRequest(requestId, status) {
  const current = db.prepare("SELECT * FROM verification_requests WHERE id = ?").get(requestId);
  if (!current) return null;
  const now = new Date().toISOString();
  db.prepare("UPDATE verification_requests SET status = ?, resolved_at = ? WHERE id = ?").run(status, now, requestId);
  if (status === "approved") setPlaceVerified(current.place_id, true, "owner");
  else refreshPlaceCache();
  return rowToVerificationRequest(db.prepare("SELECT * FROM verification_requests WHERE id = ?").get(requestId));
}

export function addPlace(input) {
  const id = `community-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();
  writePlace(
    {
      id,
      name: input.name,
      categories: input.categories,
      lat: input.lat,
      lon: input.lon,
      address: input.address || "",
      city: input.city || "",
      region: input.region || "",
      country: input.country || "",
      highlights: input.highlights || [],
      website: input.website || "",
      notes: input.notes || "",
      marketDays: input.marketDays || "",
      featured: false,
      verificationTags: input.verificationTags || [],
      verificationNote: input.verificationNote || "",
      lastVerified: createdAt,
    },
    "community",
    createdAt,
  );
  if (input.submittedBy) {
    db.prepare("UPDATE places SET submitted_by = ? WHERE id = ?").run(input.submittedBy, id);
  }
  refreshPlaceCache();
  return getPlace(id);
}

export function listComments(placeId) {
  return db
    .prepare("SELECT * FROM comments WHERE place_id = ? ORDER BY created_at ASC")
    .all(placeId)
    .map((row) => ({
      id: row.id,
      placeId: row.place_id,
      author: row.author,
      body: row.body,
      createdAt: row.created_at,
      userId: row.user_id || "",
      avatarUrl: row.avatar_url || "",
    }));
}

function normalizeProductRating(value) {
  const tenths = Math.round(Number(value) * 10);
  if (!Number.isFinite(tenths) || tenths < 10 || tenths > 50) return null;
  return tenths / 10;
}

function rowToProductReview(row) {
  return {
    id: row.id,
    productId: row.product_id,
    rating: Number(row.rating),
    comment: row.comment,
    author: row.author,
    createdAt: row.created_at,
  };
}

export function summarizeProductReviews(reviews) {
  if (!reviews.length) return null;
  const average = Math.round((reviews.reduce((sum, review) => sum + review.rating, 0) / reviews.length) * 10) / 10;
  return { average, count: reviews.length };
}

export function listProductReviews(productId) {
  return db
    .prepare("SELECT * FROM product_reviews WHERE product_id = ? ORDER BY created_at DESC")
    .all(productId)
    .map(rowToProductReview);
}

export function listProductReviewSummaries() {
  const rows = db
    .prepare(`
      SELECT product_id, AVG(rating) AS average, COUNT(*) AS count
      FROM product_reviews
      GROUP BY product_id
    `)
    .all();
  const summaries = {};
  for (const row of rows) {
    summaries[row.product_id] = {
      average: Math.round(Number(row.average) * 10) / 10,
      count: Number(row.count),
    };
  }
  return summaries;
}

export function addProductReview({ id, productId, rating, comment, author, userId }) {
  const normalized = normalizeProductRating(rating);
  if (normalized == null) {
    const error = new Error("Choose a rating from 1.0 to 5.0.");
    error.status = 400;
    throw error;
  }
  const reviewId = String(id || `review-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`);
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT OR IGNORE INTO product_reviews (id, product_id, rating, comment, author, created_at, user_id)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(reviewId, productId, normalized, comment, author, createdAt, userId || "");
  return listProductReviews(productId).find((review) => review.id === reviewId);
}

export function addComment({ placeId, author, body, userId, avatarUrl }) {
  const id = `comment-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    "INSERT INTO comments (id, place_id, author, body, created_at, user_id, avatar_url) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(id, placeId, author, body, createdAt, userId || "", avatarUrl || "");
  return listComments(placeId).find((comment) => comment.id === id);
}

export function addCorrection({ placeId, userId, author, role, note }) {
  const id = `correction-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    "INSERT INTO corrections (id, place_id, user_id, author, role, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)",
  ).run(id, placeId, userId, author, role, note, createdAt);
  return { id, placeId, userId, author, role, note, createdAt };
}

export function seedComments() {
  const commentsPath = path.join(root, "server/data/starter-comments.json");
  if (!fs.existsSync(commentsPath)) return 0;
  const existing = db.prepare("SELECT COUNT(*) AS n FROM comments WHERE id LIKE 'seed-%'").get();
  if (existing.n > 0) return existing.n;
  const comments = JSON.parse(fs.readFileSync(commentsPath, "utf8"));
  const insert = db.prepare(
    "INSERT OR IGNORE INTO comments (id, place_id, author, body, created_at) VALUES (?, ?, ?, ?, ?)",
  );
  db.exec("BEGIN");
  try {
    for (const comment of comments) {
      insert.run(comment.id, comment.placeId, comment.author, comment.body, comment.createdAt);
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return comments.length;
}

export function readCache(key) {
  const row = db.prepare("SELECT payload, expires_at FROM cache WHERE key = ?").get(key);
  if (!row) return null;
  if (row.expires_at < Date.now()) {
    db.prepare("DELETE FROM cache WHERE key = ?").run(key);
    return null;
  }
  return JSON.parse(row.payload);
}

export function writeCache(key, payload, ttlMs) {
  db.prepare(
    "INSERT OR REPLACE INTO cache (key, payload, expires_at) VALUES (?, ?, ?)",
  ).run(key, JSON.stringify(payload), Date.now() + ttlMs);
}

export function createSubscriber({ token, plan, provider, status = "trialing", trialEndsAt = "" }) {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR REPLACE INTO subscribers (token, plan, status, provider, created_at, updated_at, trial_ends_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
  ).run(token, plan, status, provider, now, now, trialEndsAt || "");
  return getSubscriber(token);
}

export function getSubscriber(token) {
  if (!token) return null;
  const row = db.prepare("SELECT * FROM subscribers WHERE token = ?").get(token);
  if (!row) return null;
  return {
    token: row.token,
    plan: row.plan,
    status: row.status,
    provider: row.provider,
    trialEndsAt: row.trial_ends_at || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function setSubscriberStatus(token, status) {
  const now = new Date().toISOString();
  db.prepare("UPDATE subscribers SET status = ?, updated_at = ? WHERE token = ?").run(status, now, token);
  return getSubscriber(token);
}

export function isActiveSubscriber(token) {
  return subscriptionIsActive(getSubscriber(token));
}

function rowToUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    googleSub: row.google_sub || "",
    email: row.email,
    name: row.name,
    avatarUrl: row.avatar_url || "",
    provider: row.provider,
    createdAt: row.created_at,
  };
}

export function upsertUser({ googleSub, email, name, avatarUrl, provider }) {
  const now = new Date().toISOString();
  const existing = googleSub
    ? db.prepare("SELECT * FROM users WHERE google_sub = ?").get(googleSub)
    : null;
  if (existing) {
    db.prepare(
      "UPDATE users SET email = ?, name = ?, avatar_url = ?, provider = ?, updated_at = ? WHERE id = ?",
    ).run(email, name, avatarUrl || "", provider, now, existing.id);
    return rowToUser(db.prepare("SELECT * FROM users WHERE id = ?").get(existing.id));
  }
  const id = `user-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  db.prepare(
    `INSERT INTO users (id, google_sub, email, name, avatar_url, provider, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(id, googleSub || null, email, name, avatarUrl || "", provider, now, now);
  return rowToUser(db.prepare("SELECT * FROM users WHERE id = ?").get(id));
}

export function getUser(id) {
  return rowToUser(db.prepare("SELECT * FROM users WHERE id = ?").get(id));
}

export function createSession(userId, tokenHash, expiresAt) {
  db.prepare(
    "INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)",
  ).run(tokenHash, userId, new Date().toISOString(), expiresAt);
}

export function getSessionUser(tokenHash) {
  if (!tokenHash) return null;
  const row = db.prepare("SELECT * FROM sessions WHERE token_hash = ?").get(tokenHash);
  if (!row) return null;
  if (row.expires_at < new Date().toISOString()) {
    db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
    return null;
  }
  return getUser(row.user_id);
}

export function deleteSession(tokenHash) {
  if (tokenHash) db.prepare("DELETE FROM sessions WHERE token_hash = ?").run(tokenHash);
}

const DEFAULT_ACCOUNT_COLLECTIONS = [
  "Restaurants to try",
  "Local farms",
  "Raw milk locations",
  "Weekly groceries",
];

export function getUserSaved(userId) {
  const rows = db.prepare("SELECT place_id, collection FROM user_saved WHERE user_id = ?").all(userId);
  const collections = Object.fromEntries(DEFAULT_ACCOUNT_COLLECTIONS.map((name) => [name, []]));
  const ids = [];
  for (const row of rows) {
    ids.push(row.place_id);
    const name = row.collection || "";
    if (!name) continue;
    if (!collections[name]) collections[name] = [];
    collections[name].push(row.place_id);
  }
  return { ids, collections };
}

export function saveUserSaved(userId, state) {
  const ids = [...new Set((state?.ids || []).map((id) => String(id)).filter(Boolean))].slice(0, 500);
  const collections = state?.collections && typeof state.collections === "object" ? state.collections : {};
  const collectionFor = new Map();
  for (const [name, placeIds] of Object.entries(collections)) {
    if (!Array.isArray(placeIds)) continue;
    for (const placeId of placeIds) collectionFor.set(String(placeId), String(name).slice(0, 80));
  }
  db.exec("BEGIN");
  try {
    db.prepare("DELETE FROM user_saved WHERE user_id = ?").run(userId);
    const insert = db.prepare("INSERT INTO user_saved (user_id, place_id, collection) VALUES (?, ?, ?)");
    for (const placeId of ids) insert.run(userId, placeId, collectionFor.get(placeId) || "");
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return getUserSaved(userId);
}

export function mergeUserSaved(userId, incoming) {
  const current = getUserSaved(userId);
  const ids = [...new Set([...(current.ids || []), ...((incoming && incoming.ids) || [])])];
  const collections = { ...current.collections };
  for (const [name, placeIds] of Object.entries((incoming && incoming.collections) || {})) {
    if (!Array.isArray(placeIds)) continue;
    collections[name] = [...new Set([...(collections[name] || []), ...placeIds])];
  }
  return saveUserSaved(userId, { ids, collections });
}

export function getUserPreferences(userId) {
  const row = db.prepare("SELECT prefs FROM user_preferences WHERE user_id = ?").get(userId);
  if (!row) return null;
  try {
    return JSON.parse(row.prefs);
  } catch {
    return null;
  }
}

export function saveUserPreferences(userId, prefs) {
  db.prepare(
    `INSERT INTO user_preferences (user_id, prefs, updated_at) VALUES (?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET prefs = excluded.prefs, updated_at = excluded.updated_at`,
  ).run(userId, JSON.stringify(prefs || {}), new Date().toISOString());
  return getUserPreferences(userId);
}

export function getUserSubscription(userId) {
  const row = db.prepare("SELECT * FROM user_subscriptions WHERE user_id = ?").get(userId);
  if (!row) return null;
  return {
    userId: row.user_id,
    plan: row.plan,
    status: row.status,
    provider: row.provider,
    trialEndsAt: row.trial_ends_at || "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export function setUserSubscription(userId, { plan, status, provider, trialEndsAt }) {
  const now = new Date().toISOString();
  const current = getUserSubscription(userId);
  const nextTrialEndsAt = trialEndsAt === undefined ? current?.trialEndsAt || "" : trialEndsAt || "";
  db.prepare(
    `INSERT INTO user_subscriptions (user_id, plan, status, provider, created_at, updated_at, trial_ends_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(user_id) DO UPDATE SET plan = excluded.plan, status = excluded.status, provider = excluded.provider, updated_at = excluded.updated_at, trial_ends_at = excluded.trial_ends_at`,
  ).run(userId, plan, status, provider, current?.createdAt || now, now, nextTrialEndsAt);
  return getUserSubscription(userId);
}

export function subscriptionIsActive(sub) {
  if (!sub) return false;
  if (sub.status === "active") return true;
  if (sub.status === "trialing" && sub.trialEndsAt && Date.parse(sub.trialEndsAt) > Date.now()) return true;
  return false;
}

export function isUserSubscribed(userId) {
  return subscriptionIsActive(getUserSubscription(userId));
}

function rowToProduct(row) {
  return {
    id: row.id,
    rank: row.rank == null ? null : Number(row.rank),
    name: row.name,
    brand: row.brand,
    fatOil: row.fat_oil,
    sweetener: row.sweetener || "",
    category: row.category,
    organicStatus: row.organic_status || "",
    verificationBadge: row.verification_badge,
    notes: row.notes || "",
    url: row.url || "",
    imageUrl: row.image_url || "",
    ingredients: row.ingredients || "",
    ...(row.price ? { price: row.price } : {}),
    ...(row.price_note ? { priceNote: row.price_note } : {}),
    ...(row.price_source_url ? { priceSourceUrl: row.price_source_url } : {}),
    sample: Boolean(row.sample),
    source: row.source,
    verificationTags: row.verification_tags ? JSON.parse(row.verification_tags) : [],
    verificationNote: row.verification_note || "",
    createdAt: row.created_at,
  };
}

function catalogProductId(item) {
  const slug = `${item.brand}-${item.product}`
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 56);
  return `product-rank-${item.rank}-${slug}`;
}

export function seedStarterProducts() {
  const productPath = path.join(root, "server/data/trending-foods.json");
  if (!fs.existsSync(productPath)) return 0;
  const products = JSON.parse(fs.readFileSync(productPath, "utf8"));
  db.prepare("DELETE FROM trending_products WHERE sample = 1 OR source = 'starter' OR source = 'catalog'").run();
  const insert = db.prepare(`
    INSERT INTO trending_products (
      id, name, brand, fat_oil, category, verification_badge, notes, sample, source, submitted_by,
      verification_tags, verification_note, created_at, rank, organic_status, sweetener, url, image_url, ingredients, price, price_note, price_source_url
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'catalog', '', '[]', '', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const now = new Date().toISOString();
  for (const product of products) {
    insert.run(
      catalogProductId(product),
      product.product,
      product.brand,
      product.fatSource,
      product.category,
      `Trending #${product.rank}`,
      product.whyTrending || "",
      now,
      product.rank,
      product.organicStatus || "",
      product.sweetener || "",
      product.url || "",
      product.imageUrl || "",
      product.ingredients || "",
      product.price || "",
      product.priceNote || "",
      product.priceSourceUrl || "",
    );
  }
  return products.length;
}

export function listTrendingProducts() {
  return db
    .prepare(`
      SELECT * FROM trending_products
      ORDER BY CASE WHEN rank IS NULL THEN 1 ELSE 0 END, rank ASC, created_at DESC, name ASC
    `)
    .all()
    .map(rowToProduct);
}

export function addTrendingProduct(input) {
  const id = `product-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO trending_products (
      id, name, brand, fat_oil, category, verification_badge, notes, sample, source, submitted_by,
      verification_tags, verification_note, created_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 'community', ?, ?, ?, ?)
  `).run(
    id,
    input.name,
    input.brand,
    input.fatOil,
    input.category,
    "Community submitted",
    input.notes || "",
    input.submittedBy || "",
    JSON.stringify(input.verificationTags || []),
    input.verificationNote || "",
    createdAt,
  );
  return listTrendingProducts().find((product) => product.id === id);
}

function isGrocerySpot(place) {
  return place.categories.includes("organic_grocery");
}

function isBakerySpot(place) {
  return place.venueType === "Bakery" || place.categories.includes("bakery");
}

function isRestaurantSpot(place) {
  if (isFarmPlace(place)) return false;
  if (place.venueType === "Restaurant" || isBakerySpot(place) || place.source === "us-verified") {
    return true;
  }
  if (isGrocerySpot(place) || place.categories.includes("farmers_market")) return false;
  return place.categories.includes("seed_oil_free") || place.categories.includes("organic") || place.categories.includes("maybe");
}

function isFarmOrDairySpot(place) {
  if (place.categories.includes("farmers_market") && place.source !== "us-farm" && place.venueType !== "Farm") return false;
  return isFarmPlace(place);
}

function trendingRank(a, b) {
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

function uniqueByName(list) {
  const seen = new Set();
  return list.filter((place) => {
    if (seen.has(place.name)) return false;
    seen.add(place.name);
    return true;
  });
}

function takeTrending(list, seen, mixed) {
  while (list.length) {
    const next = list.shift();
    if (!seen.has(next.id)) {
      seen.add(next.id);
      mixed.push(next);
      return;
    }
  }
}

export function trendingSpots(filter = "all") {
  const places = listPlaces().filter((place) => place.source !== "osm");
  if (filter === "snacks") return [];
  if (filter === "restaurants") {
    const ranked = uniqueByName(places.filter(isRestaurantSpot).sort(trendingRank));
    const bakeries = ranked.filter(isBakerySpot);
    const restaurants = ranked.filter((place) => !isBakerySpot(place));
    const mixed = [];
    const seen = new Set();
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
  if (filter === "farms") return uniqueByName(places.filter(isFarmOrDairySpot).sort(trendingRank)).slice(0, 24);
  if (filter === "groceries") return uniqueByName(places.filter(isGrocerySpot).sort(trendingRank)).slice(0, 24);

  const community = places
    .filter((place) => place.source === "community" && (isRestaurantSpot(place) || isFarmOrDairySpot(place) || isGrocerySpot(place)))
    .sort(trendingRank);
  const restaurants = uniqueByName(places.filter((place) => place.source !== "community" && isRestaurantSpot(place)).sort(trendingRank));
  const farms = uniqueByName(places.filter((place) => place.source !== "community" && isFarmOrDairySpot(place)).sort(trendingRank));
  const groceries = uniqueByName(places.filter((place) => place.source !== "community" && isGrocerySpot(place)).sort(trendingRank));
  const mixed = [];
  const seen = new Set();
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
