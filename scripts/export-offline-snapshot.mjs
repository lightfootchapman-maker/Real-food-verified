import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  db,
  listPlaces,
  listTrendingProducts,
  listVerifiedPlaceIds,
  seedComments,
  seedCurated,
  seedStarterProducts,
  seedUsFarms,
  seedUsGrocers,
  seedUsVerified,
} from "../server/db.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const outDir = path.join(root, "client/public/data");

seedCurated();
seedUsVerified();
seedUsFarms();
seedUsGrocers();
seedComments();
seedStarterProducts();

function compactValue(value) {
  if (value == null) return undefined;
  if (typeof value === "string" && !value.trim()) return undefined;
  if (Array.isArray(value) && value.length === 0) return undefined;
  if (value === false) return undefined;
  return value;
}

function compactPlace(place) {
  const next = {};
  for (const [key, value] of Object.entries(place)) {
    const kept = compactValue(value);
    if (kept !== undefined) next[key] = kept;
  }
  next.categories = Array.isArray(place.categories) ? place.categories : [];
  return next;
}

const places = listPlaces().map(compactPlace);
const products = listTrendingProducts();
const comments = db
  .prepare("SELECT id, place_id, author, body, created_at, avatar_url FROM comments ORDER BY created_at ASC")
  .all()
  .map((row) => ({
    id: row.id,
    placeId: row.place_id,
    author: row.author,
    body: row.body,
    createdAt: row.created_at,
    avatarUrl: row.avatar_url || "",
  }));

fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, "places.json"), JSON.stringify({ count: places.length, places }));
fs.writeFileSync(path.join(outDir, "products.json"), JSON.stringify({ products }));
fs.writeFileSync(path.join(outDir, "comments.json"), JSON.stringify({ comments }));
fs.writeFileSync(path.join(outDir, "verified-places.json"), JSON.stringify({ verifiedIds: listVerifiedPlaceIds() }));

console.log(`Exported ${places.length} places, ${products.length} products, and ${comments.length} comments to client/public/data`);
