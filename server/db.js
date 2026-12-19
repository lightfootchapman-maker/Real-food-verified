import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = path.join(root, "data");
const dbPath = path.join(dataDir, "real-food-verified.db");
const curatedPath = path.join(root, "server/data/curated.json");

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

function rowToPlace(row) {
  return {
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
  };
}

const insertPlace = db.prepare(`
  INSERT OR REPLACE INTO places (
    id, name, categories, lat, lon, address, city, region, country,
    highlights, website, notes, market_days, featured, source, created_at,
    verification_tags, verification_note
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
`);

export function seedCurated() {
  if (!fs.existsSync(curatedPath)) {
    console.warn("Curated dataset missing at", curatedPath);
    return 0;
  }
  const curated = JSON.parse(fs.readFileSync(curatedPath, "utf8"));
  const now = new Date().toISOString();
  db.exec("BEGIN");
  try {
    for (const place of curated) {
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
        "curated",
        now,
        JSON.stringify(place.verificationTags || []),
        place.verificationNote || "",
      );
    }
    db.exec("COMMIT");
  } catch (err) {
    db.exec("ROLLBACK");
    throw err;
  }
  return curated.length;
}

export function listPlaces() {
  return db.prepare("SELECT * FROM places ORDER BY featured DESC, name ASC").all().map(rowToPlace);
}

export function getPlace(id) {
  const row = db.prepare("SELECT * FROM places WHERE id = ?").get(id);
  return row ? rowToPlace(row) : null;
}

export function addPlace(input) {
  const id = `community-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();
  insertPlace.run(
    id,
    input.name,
    JSON.stringify(input.categories),
    input.lat,
    input.lon,
    input.address || "",
    input.city || "",
    input.region || "",
    input.country || "",
    JSON.stringify(input.highlights || []),
    input.website || "",
    input.notes || "",
    input.marketDays || "",
    0,
    "community",
    createdAt,
    JSON.stringify(input.verificationTags || []),
    input.verificationNote || "",
  );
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
    }));
}

export function addComment({ placeId, author, body }) {
  const id = `comment-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const createdAt = new Date().toISOString();
  db.prepare(
    "INSERT INTO comments (id, place_id, author, body, created_at) VALUES (?, ?, ?, ?, ?)",
  ).run(id, placeId, author, body, createdAt);
  return listComments(placeId).find((comment) => comment.id === id);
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

export function createSubscriber({ token, plan, provider }) {
  const now = new Date().toISOString();
  db.prepare(
    `INSERT OR REPLACE INTO subscribers (token, plan, status, provider, created_at, updated_at)
     VALUES (?, ?, 'active', ?, ?, ?)`,
  ).run(token, plan, provider, now, now);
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
  const sub = getSubscriber(token);
  return Boolean(sub && sub.status === "active");
}
