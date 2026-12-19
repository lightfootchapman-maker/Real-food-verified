const USER_AGENT = "RealFoodVerified/1.0 (https://realfoodverified.local; discovery map)";

export function haversineKm(aLat, aLon, bLat, bLon) {
  const toRad = (d) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

export async function geocode(query) {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("q", query);
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  url.searchParams.set("limit", "6");
  const res = await fetch(url, {
    headers: { "User-Agent": USER_AGENT, Accept: "application/json" },
  });
  if (!res.ok) throw new Error(`Geocoding failed (${res.status})`);
  const data = await res.json();
  return data.map((item) => ({
    label: item.display_name,
    lat: Number(item.lat),
    lon: Number(item.lon),
    city: item.address?.city || item.address?.town || item.address?.village || item.address?.municipality || "",
    region: item.address?.state || item.address?.region || "",
    country: item.address?.country || "",
  }));
}

function categoryForTags(tags = {}) {
  const categories = [];
  if (tags.amenity === "marketplace" || tags.shop === "farm") categories.push("farmers_market");
  if (tags.shop === "dairy" || tags.produce === "dairy" || /raw.?milk|raw.?dairy/i.test(`${tags.name || ""} ${tags.description || ""}`)) {
    categories.push("raw_dairy");
  }
  if (
    tags.shop === "health_food" ||
    tags.organic === "only" ||
    tags.organic === "yes" ||
    tags["diet:organic"] === "only" ||
    tags["diet:organic"] === "yes"
  ) {
    if (tags.amenity === "restaurant" || tags.amenity === "cafe" || tags.amenity === "fast_food") {
      categories.push("organic");
    } else {
      categories.push("organic_grocery");
    }
  }
  if ((tags.amenity === "restaurant" || tags.amenity === "cafe") && (tags.organic === "yes" || tags.organic === "only")) {
    if (!categories.includes("organic")) categories.push("organic");
  }
  return [...new Set(categories)];
}

function placeFromElement(el) {
  const lat = el.lat ?? el.center?.lat;
  const lon = el.lon ?? el.center?.lon;
  if (lat == null || lon == null) return null;
  const tags = el.tags || {};
  const name = tags.name || tags["name:en"];
  if (!name) return null;
  const categories = categoryForTags(tags);
  if (!categories.length) return null;
  const address = [tags["addr:housenumber"], tags["addr:street"], tags["addr:city"]].filter(Boolean).join(" ");
  return {
    id: `osm-${el.type}-${el.id}`,
    name,
    categories,
    lat,
    lon,
    address: address || tags["addr:full"] || "",
    city: tags["addr:city"] || "",
    region: tags["addr:state"] || "",
    country: tags["addr:country"] || "",
    highlights: [
      categories.includes("farmers_market") ? "OpenStreetMap market or farm shop" : null,
      categories.includes("organic_grocery") ? "Tagged organic or natural grocery" : null,
      categories.includes("organic") ? "Tagged organic cafe or restaurant" : null,
      categories.includes("raw_dairy") ? "Dairy shop or farm listing — confirm raw availability" : null,
    ].filter(Boolean),
    website: tags.website || tags["contact:website"] || "",
    notes: "Discovered live from OpenStreetMap. Hours and offerings can change.",
    marketDays: tags.opening_hours || "",
    featured: false,
    source: "osm",
    verificationTags: ["checked_menu"],
    verificationNote:
      "How we know: OpenStreetMap tags this place as a market, farm shop, dairy, organic grocer, or organic cafe. Confirm oils, raw dairy, and hours on site.",
  };
}

const OVERPASS_ENDPOINTS = [
  "https://overpass-api.de/api/interpreter",
  "https://overpass.kumi.systems/api/interpreter",
];

export async function discoverNearby(lat, lon, radiusM = 18000) {
  const query = `
    [out:json][timeout:8];
    (
      nwr["amenity"="marketplace"](around:${radiusM},${lat},${lon});
      nwr["shop"="farm"](around:${radiusM},${lat},${lon});
      nwr["shop"="dairy"](around:${radiusM},${lat},${lon});
      nwr["shop"="health_food"](around:${radiusM},${lat},${lon});
      nwr["organic"="only"](around:${radiusM},${lat},${lon});
      nwr["shop"]["organic"="yes"](around:${radiusM},${lat},${lon});
      nwr["amenity"~"restaurant|cafe"]["organic"~"yes|only"](around:${radiusM},${lat},${lon});
      nwr["amenity"~"restaurant|cafe"]["diet:organic"~"yes|only"](around:${radiusM},${lat},${lon});
    );
    out center tags 80;
  `;

  let lastError = null;
  for (const endpoint of OVERPASS_ENDPOINTS) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 7000);
    try {
      const res = await fetch(endpoint, {
        method: "POST",
        headers: {
          "User-Agent": USER_AGENT,
          "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8",
        },
        body: `data=${encodeURIComponent(query)}`,
        signal: controller.signal,
      });
      clearTimeout(timer);
      if (!res.ok) {
        lastError = new Error(`Overpass ${res.status}`);
        continue;
      }
      const data = await res.json();
      const places = (data.elements || []).map(placeFromElement).filter(Boolean);
      return { places, source: "overpass", endpoint };
    } catch (err) {
      clearTimeout(timer);
      lastError = err;
    }
  }
  throw lastError || new Error("Overpass unavailable");
}
