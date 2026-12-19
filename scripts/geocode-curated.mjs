import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const source = JSON.parse(fs.readFileSync(path.join(root, "scripts/places-source.json"), "utf8"));
const outPath = path.join(root, "server/data/curated.json");

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function geocode(query) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("limit", "1");
  const res = await fetch(url, {
    headers: {
      "User-Agent": "HearthRealFoodMap/1.0 (curated dataset geocoding)",
      Accept: "application/json",
    },
  });
  if (!res.ok) throw new Error(`Nominatim ${res.status} for ${query}`);
  const data = await res.json();
  if (!data[0]) return null;
  return {
    lat: Number(data[0].lat),
    lon: Number(data[0].lon),
    display: data[0].display_name,
  };
}

const places = [];
const misses = [];

for (const [index, item] of source.entries()) {
  const query = item.query || [item.name, item.address, item.city, item.country].filter(Boolean).join(", ");
  process.stdout.write(`[${index + 1}/${source.length}] ${item.name} ... `);
  let hit = null;
  try {
    hit = await geocode(query);
    if (!hit && item.address) {
      await sleep(1100);
      hit = await geocode([item.address, item.city, item.country].filter(Boolean).join(", "));
    }
    if (!hit) {
      await sleep(1100);
      hit = await geocode([item.city, item.region, item.country].filter(Boolean).join(", "));
    }
  } catch (err) {
    console.log(`error: ${err.message}`);
  }
  if (!hit) {
    console.log("MISS");
    misses.push(item.name);
  } else {
    console.log(`${hit.lat.toFixed(4)}, ${hit.lon.toFixed(4)}`);
    const { query: _q, ...rest } = item;
    places.push({
      id: `curated-${String(index + 1).padStart(3, "0")}`,
      ...rest,
      lat: hit.lat,
      lon: hit.lon,
      source: "curated",
    });
  }
  await sleep(1100);
}

fs.mkdirSync(path.dirname(outPath), { recursive: true });
fs.writeFileSync(outPath, JSON.stringify(places, null, 2));
console.log(`\nWrote ${places.length} places to ${outPath}`);
if (misses.length) {
  console.log("Misses:", misses.join("; "));
  process.exitCode = 1;
}
