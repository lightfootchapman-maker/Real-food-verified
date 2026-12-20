import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  addComment,
  addCorrection,
  addPlace,
  getPlace,
  getUserPreferences,
  getUserSaved,
  listComments,
  mergeUserSaved,
  saveUserPreferences,
  saveUserSaved,
  clusterMapPlaces,
  compactPlace,
  getPlacesByIds,
  homeSections,
  listPlaces,
  queryPlaces,
  readCache,
  seedComments,
  seedCurated,
  seedUsFarms,
  seedUsGrocers,
  seedUsVerified,
  seedStarterProducts,
  listTrendingProducts,
  addTrendingProduct,
  addProductReview,
  addVerificationRequest,
  listProductReviews,
  listProductReviewSummaries,
  listVerificationRequests,
  listVerifiedPlaceIds,
  resolveVerificationRequest,
  setPlaceVerified,
  summarizeProductReviews,
  trendingSpots,
  writeCache,
} from "./db.js";
import {
  billingConfig,
  cancelDemoSubscription,
  createStripeCheckout,
  readToken,
  requireSubscriber,
  startDemoSubscription,
  subscriptionStatus,
} from "./billing.js";
import {
  authConfig,
  clearSession,
  finishGoogleAuth,
  publicUser,
  readSessionUser,
  startGoogleAuth,
} from "./auth.js";
import { isOwnerAccount } from "./owner.js";
import { discoverNearby, geocode, haversineKm } from "./geo.js";
import { classifyIngredients, highlightIngredients, lookupBarcode } from "./scan.js";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dist = path.join(root, "dist");
const PORT = Number(process.env.PORT || 8787);

const ALLOWED = new Set(["seed_oil_free", "organic", "farmers_market", "raw_dairy", "organic_grocery"]);
const VERIFY_TAGS = new Set([
  "asked_staff",
  "confirmed_owner",
  "checked_menu",
  "saw_kitchen",
  "visited_farm_market",
]);

seedCurated();
const usCount = seedUsVerified();
const farmCount = seedUsFarms();
const grocerCount = seedUsGrocers();
seedComments();
seedStarterProducts();
console.log(
  `Seeded ${listPlaces().length} places, including ${usCount} US verified locations, ${farmCount} farms, and ${grocerCount} grocery stores`,
);

const app = express();
app.set("trust proxy", 1);
app.use((req, res, next) => {
  const origin = req.headers.origin;
  if (origin) {
    res.setHeader("Access-Control-Allow-Origin", origin);
    res.setHeader("Vary", "Origin");
    res.setHeader("Access-Control-Allow-Credentials", "true");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,PUT,OPTIONS");
  }
  if (req.method === "OPTIONS") return res.sendStatus(204);
  next();
});
app.use(express.json({ limit: "200kb" }));

function requireUser(req, res, next) {
  const user = readSessionUser(req);
  if (!user) return res.status(401).json({ error: "Sign in with Google to continue.", code: "auth_required" });
  req.user = user;
  next();
}

app.get("/api/health", (_req, res) => {
  res.json({ ok: true, name: "Real Food Verified" });
});

function readPlaceQuery(req) {
  const north = Number(req.query.north);
  const south = Number(req.query.south);
  const east = Number(req.query.east);
  const west = Number(req.query.west);
  const hasBounds = [north, south, east, west].every(Number.isFinite);
  return {
    q: String(req.query.q || ""),
    category: String(req.query.category || "all"),
    includeMaybe: String(req.query.includeMaybe ?? "1") !== "0",
    locationTypes: String(req.query.locationTypes || ""),
    foodStandards: String(req.query.foodStandards || ""),
    verificationFilter: String(req.query.verificationFilter || "all"),
    sort: String(req.query.sort || "featured"),
    lat: req.query.lat,
    lon: req.query.lon,
    radiusMiles: req.query.radiusMiles,
    bounds: hasBounds ? { north, south, east, west } : null,
    verifiedIds: String(req.query.verifiedIds || ""),
  };
}

app.get("/api/places", (req, res) => {
  const query = readPlaceQuery(req);
  const mode = String(req.query.mode || "feed");
  const result = queryPlaces(query);
  if (mode === "map") {
    const zoom = Number(req.query.zoom) || 3;
    if (result.places.length > 140 && zoom < 11) {
      const clustered = clusterMapPlaces(result.places, zoom);
      res.json({
        places: clustered.places,
        clusters: clustered.clusters,
        total: result.total,
        counts: result.counts,
      });
      return;
    }
    res.json({
      places: result.places.map(compactPlace),
      clusters: [],
      total: result.total,
      counts: result.counts,
    });
    return;
  }
  const page = Math.max(1, Number(req.query.page) || 1);
  const pageSize = Math.min(60, Math.max(1, Number(req.query.pageSize) || 24));
  const start = (page - 1) * pageSize;
  res.json({
    places: result.places.slice(start, start + pageSize),
    total: result.total,
    page,
    pageSize,
    hasMore: start + pageSize < result.total,
    counts: result.counts,
  });
});

app.get("/api/places/summary", (req, res) => {
  const result = queryPlaces(readPlaceQuery(req));
  res.json({ total: result.total, counts: result.counts });
});

app.get("/api/home", (req, res) => {
  res.json(homeSections({ lat: req.query.lat, lon: req.query.lon }));
});

app.get("/api/trending", (req, res) => {
  const filter = String(req.query.filter || "all");
  const products = filter === "all" || filter === "snacks" ? listTrendingProducts() : [];
  res.json({
    filter,
    products,
    spots: trendingSpots(filter),
  });
});

app.post("/api/trending/products", requireSubscriber, (req, res) => {
  const user = readSessionUser(req);
  if (!user) return res.status(401).json({ error: "Sign in with Google to suggest a trending item.", code: "auth_required" });
  const name = String(req.body?.name || "").trim();
  const brand = String(req.body?.brand || "").trim();
  const fatOil = String(req.body?.fatOil || "").trim();
  const category = String(req.body?.category || "Snacks").trim() || "Snacks";
  const verificationTags = Array.isArray(req.body?.verificationTags)
    ? req.body.verificationTags.filter((tag) => VERIFY_TAGS.has(tag))
    : [];
  const verificationNote = String(req.body?.verificationNote || "").trim();
  if (!name || !brand || !fatOil) {
    return res.status(400).json({ error: "Add the product name, brand, and the fat or oil used." });
  }
  if (!verificationTags.length) {
    return res.status(400).json({ error: "Pick at least one way you verified this item." });
  }
  if (verificationNote.length < 20) {
    return res.status(400).json({ error: "Explain what you verified, such as the fat or oil on the label." });
  }
  const product = addTrendingProduct({
    name,
    brand,
    fatOil,
    category,
    notes: String(req.body?.notes || "").trim(),
    submittedBy: user.id,
    verificationTags,
    verificationNote,
  });
  res.status(201).json({ product });
});

app.get("/api/trending/reviews", (_req, res) => {
  res.json({ summaries: listProductReviewSummaries() });
});

app.get("/api/trending/products/:id/reviews", (req, res) => {
  const reviews = listProductReviews(req.params.id);
  res.json({ reviews, summary: summarizeProductReviews(reviews) });
});

app.post("/api/trending/products/:id/reviews", (req, res) => {
  const productId = String(req.params.id || "").trim();
  const comment = String(req.body?.comment || "").trim();
  const user = readSessionUser(req);
  const author = String(req.body?.author || user?.name || "").trim() || "RFV Member";
  if (!productId) return res.status(400).json({ error: "Choose a product to review." });
  if (comment.length < 2) return res.status(400).json({ error: "Add a short comment with your review." });
  if (comment.length > 800) return res.status(400).json({ error: "That comment is too long." });
  try {
    const review = addProductReview({
      id: String(req.body?.id || "").trim() || undefined,
      productId,
      rating: req.body?.rating,
      comment,
      author: author.slice(0, 60),
      userId: user?.id || "",
    });
    const reviews = listProductReviews(productId);
    res.status(201).json({ review, reviews, summary: summarizeProductReviews(reviews) });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Could not save that review." });
  }
});

app.get("/api/places/lookup", (req, res) => {
  const ids = String(req.query.ids || "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean)
    .slice(0, 200);
  res.json({ places: getPlacesByIds(ids) });
});

app.get("/api/scan/barcode", async (req, res) => {
  try {
    res.json(await lookupBarcode(req.query.code));
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message || "Could not check that barcode." });
  }
});

app.post("/api/scan/ingredients", (req, res) => {
  const classified = classifyIngredients(req.body?.ingredients);
  res.json({
    found: Boolean(classified.ingredientsText),
    source: "Ingredient list",
    note: classified.ingredientsText
      ? "Classification uses only the ingredient list you provided and the listed avoided seed oils."
      : "Paste an ingredient list to check it.",
    ...classified,
    highlightedIngredients: highlightIngredients(classified.ingredientsText, classified.matchedOils),
  });
});

app.get("/api/auth/config", (req, res) => {
  res.json(authConfig(req));
});

app.get("/api/auth/me", (req, res) => {
  const user = readSessionUser(req);
  if (!user) return res.json({ user: null });
  res.json({
    user: publicUser(user),
    saved: getUserSaved(user.id),
    preferences: getUserPreferences(user.id),
    subscription: subscriptionStatus(req),
  });
});

app.get("/api/auth/google", (req, res) => {
  startGoogleAuth(req, res);
});

app.get("/api/auth/google/callback", (req, res) => {
  void finishGoogleAuth(req, res);
});

app.post("/api/auth/demo", (_req, res) => {
  res.status(403).json({ error: "Sign in with Google.", code: "google_required" });
});

app.post("/api/auth/email", (_req, res) => {
  res.status(403).json({ error: "Sign in with Google.", code: "google_required" });
});

function requireOwner(req, res, next) {
  const user = readSessionUser(req);
  if (!user) return res.status(401).json({ error: "Sign in with the owner account to verify places.", code: "auth_required" });
  if (!isOwnerAccount(user)) {
    return res.status(403).json({ error: "Only the Real Food Verified owner can verify places.", code: "owner_required" });
  }
  req.user = user;
  next();
}

app.get("/api/verifications", (req, res) => {
  const user = readSessionUser(req);
  const owner = isOwnerAccount(user);
  res.json({
    verifiedIds: listVerifiedPlaceIds(),
    requests: owner ? listVerificationRequests("pending") : [],
  });
});

app.post("/api/places/:id/verification-request", requireUser, (req, res) => {
  const place = getPlace(req.params.id);
  if (!place) return res.status(404).json({ error: "Spot not found." });
  if (place.rfvVerified) return res.status(409).json({ error: "This place is already RFV Verified." });
  const request = addVerificationRequest({
    placeId: place.id,
    placeName: place.name,
    city: place.city,
    region: place.region,
    requestedBy: req.user.name,
    requestedEmail: req.user.email,
    note: String(req.body?.note || "").trim(),
  });
  res.status(201).json({ request, place: getPlace(place.id) });
});

app.post("/api/places/:id/verify", requireOwner, (req, res) => {
  const place = getPlace(req.params.id);
  if (!place) return res.status(404).json({ error: "Spot not found." });
  const verified = req.body?.verified !== false;
  const next = setPlaceVerified(place.id, verified, req.user.email);
  res.json({ place: next, verifiedIds: listVerifiedPlaceIds() });
});

app.post("/api/verification-requests/:id/approve", requireOwner, (req, res) => {
  const request = resolveVerificationRequest(req.params.id, "approved");
  if (!request) return res.status(404).json({ error: "Verification request not found." });
  res.json({ request, place: getPlace(request.placeId), verifiedIds: listVerifiedPlaceIds(), requests: listVerificationRequests("pending") });
});

app.post("/api/verification-requests/:id/reject", requireOwner, (req, res) => {
  const request = resolveVerificationRequest(req.params.id, "rejected");
  if (!request) return res.status(404).json({ error: "Verification request not found." });
  res.json({ request, place: getPlace(request.placeId), requests: listVerificationRequests("pending") });
});

app.post("/api/auth/logout", (req, res) => {
  clearSession(req, res);
  res.json({ ok: true });
});

app.put("/api/account/saved", requireUser, (req, res) => {
  res.json({ saved: saveUserSaved(req.user.id, req.body || {}) });
});

app.post("/api/account/migrate", requireUser, (req, res) => {
  const saved = mergeUserSaved(req.user.id, req.body?.saved || {});
  let preferences = getUserPreferences(req.user.id);
  if (!preferences && req.body?.preferences) {
    preferences = saveUserPreferences(req.user.id, req.body.preferences);
  }
  res.json({ saved, preferences, subscription: subscriptionStatus(req) });
});

app.put("/api/account/preferences", requireUser, (req, res) => {
  res.json({ preferences: saveUserPreferences(req.user.id, req.body?.preferences || req.body || {}) });
});

app.get("/api/billing/config", (_req, res) => {
  res.json(billingConfig());
});

app.get("/api/billing/status", (req, res) => {
  res.json(subscriptionStatus(req));
});

app.post("/api/billing/demo-subscribe", (req, res) => {
  try {
    const user = readSessionUser(req);
    if (!user) return res.status(401).json({ error: "Sign in with Google to manage Real Food Verified Plus.", code: "auth_required" });
    const plan = String(req.body?.plan || "monthly");
    const subscriber = startDemoSubscription(plan, user);
    res.status(201).json({
      token: subscriber.token,
      plan: subscriber.plan,
      status: subscriber.status,
      provider: subscriber.provider,
      trialEndsAt: subscriber.trialEndsAt || null,
      mode: "demo",
    });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.post("/api/billing/demo-cancel", (req, res) => {
  try {
    const user = readSessionUser(req);
    const subscriber = cancelDemoSubscription(readToken(req), user);
    res.json({ active: false, status: subscriber.status });
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message });
  }
});

app.post("/api/billing/checkout", async (req, res) => {
  try {
    const session = await createStripeCheckout(String(req.body?.plan || "monthly"));
    res.json(session);
  } catch (err) {
    res.status(err.status || 500).json({ error: err.message, mode: billingConfig().mode, price: err.price || null });
  }
});

app.post("/api/places", requireSubscriber, async (req, res) => {
  try {
    const body = req.body || {};
    const name = String(body.name || "").trim();
    const categories = Array.isArray(body.categories)
      ? body.categories.filter((c) => ALLOWED.has(c))
      : [];
    if (!name) return res.status(400).json({ error: "Name is required." });
    if (!categories.length) return res.status(400).json({ error: "Pick at least one category." });

    let lat = Number(body.lat);
    let lon = Number(body.lon);
    let address = String(body.address || "").trim();
    let city = String(body.city || "").trim();
    let region = String(body.region || "").trim();
    let country = String(body.country || "").trim();

    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      const query = [address, city, region, country].filter(Boolean).join(", ");
      if (!query) return res.status(400).json({ error: "Add an address or coordinates." });
      const hits = await geocode(query);
      if (!hits.length) return res.status(400).json({ error: "Could not find that address. Try a city or a fuller street address." });
      lat = hits[0].lat;
      lon = hits[0].lon;
      city = city || hits[0].city;
      region = region || hits[0].region;
      country = country || hits[0].country;
      address = address || hits[0].label;
    }

    const notes = String(body.notes || "").trim();
    const website = String(body.website || "").trim();
    const marketDays = String(body.marketDays || "").trim();
    const verificationTags = Array.isArray(body.verificationTags)
      ? body.verificationTags.filter((tag) => VERIFY_TAGS.has(tag))
      : [];
    const verificationNote = String(body.verificationNote || "").trim();
    if (!verificationTags.length) {
      return res.status(400).json({ error: "Pick at least one way you verified this spot." });
    }
    if (verificationNote.length < 20) {
      return res.status(400).json({ error: "Explain what you verified, such as the oils used or where the raw dairy comes from." });
    }
    const highlights = notes ? [notes] : ["Verified Contributor submission"];

    const place = addPlace({
      name,
      categories,
      lat,
      lon,
      address,
      city,
      region,
      country,
      highlights,
      website,
      notes,
      marketDays,
      verificationTags,
      verificationNote,
      submittedBy: req.user?.id || "",
    });
    if (body.requestVerification) {
      addVerificationRequest({
        placeId: place.id,
        placeName: place.name,
        city: place.city,
        region: place.region,
        requestedBy: req.user?.name || "RFV Member",
        requestedEmail: req.user?.email || "",
        note: verificationNote,
      });
    }
    res.status(201).json({ place: getPlace(place.id) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not save that spot." });
  }
});

app.get("/api/places/:id", (req, res) => {
  const place = getPlace(req.params.id);
  if (!place) return res.status(404).json({ error: "Spot not found." });
  res.json({ place });
});

app.get("/api/places/:id/comments", (req, res) => {
  const place = getPlace(req.params.id);
  if (!place && !String(req.params.id).startsWith("osm-")) {
    return res.status(404).json({ error: "Spot not found." });
  }
  res.json({ comments: listComments(req.params.id) });
});

app.post("/api/places/:id/comments", requireUser, (req, res) => {
  const placeId = req.params.id;
  const place = getPlace(placeId);
  if (!place && !placeId.startsWith("osm-")) {
    return res.status(404).json({ error: "Spot not found." });
  }
  const body = String(req.body?.body || "").trim();
  if (body.length < 4) return res.status(400).json({ error: "Write a short comment or tip." });
  if (body.length > 800) {
    return res.status(400).json({ error: "That comment is too long." });
  }
  const comment = addComment({
    placeId,
    author: req.user.name,
    body,
    userId: req.user.id,
    avatarUrl: req.user.avatarUrl,
  });
  res.status(201).json({ comment, comments: listComments(placeId) });
});

const contentReports = [];

app.post("/api/moderation/reports", (req, res) => {
  const contentId = String(req.body?.contentId || "").trim();
  const reason = String(req.body?.reason || "").trim();
  if (!contentId || !reason) return res.status(400).json({ error: "Choose a report reason." });
  const report = {
    id: String(req.body?.id || `report-${Date.now().toString(36)}`),
    kind: String(req.body?.kind || "place-comment"),
    contentId,
    author: String(req.body?.author || "").trim(),
    reason,
    createdAt: String(req.body?.createdAt || new Date().toISOString()),
  };
  if (!contentReports.some((row) => row.id === report.id)) contentReports.push(report);
  res.status(201).json({ ok: true, report });
});

app.post("/api/places/:id/corrections", requireUser, (req, res) => {
  const placeId = req.params.id;
  const place = getPlace(placeId);
  if (!place && !placeId.startsWith("osm-")) {
    return res.status(404).json({ error: "Spot not found." });
  }
  const role = req.body?.role === "owner" ? "owner" : "visitor";
  const note = String(req.body?.note || "").trim();
  if (note.length < 8) return res.status(400).json({ error: "Describe the correction or update in a short note." });
  if (note.length > 800) return res.status(400).json({ error: "That correction is too long." });
  const correction = addCorrection({
    placeId,
    userId: req.user.id,
    author: req.user.name,
    role,
    note,
  });
  res.status(201).json({ correction });
});

app.get("/api/geocode", async (req, res) => {
  const q = String(req.query.q || "").trim();
  if (!q) return res.status(400).json({ error: "Search text is required." });
  const cacheKey = `geo:${q.toLowerCase()}`;
  const cached = readCache(cacheKey);
  if (cached) return res.json(cached);
  try {
    const results = await geocode(q);
    const payload = { results };
    writeCache(cacheKey, payload, 1000 * 60 * 60 * 24);
    res.json(payload);
  } catch (err) {
    console.error(err);
    res.status(502).json({ error: "Place search is unavailable right now." });
  }
});

app.get("/api/discover", async (req, res) => {
  const lat = Number(req.query.lat);
  const lon = Number(req.query.lon);
  const radius = Math.min(Math.max(Number(req.query.radius) || 18000, 3000), 40000);
  if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
    return res.status(400).json({ error: "lat and lon are required." });
  }

  const cacheKey = `discover:${lat.toFixed(2)}:${lon.toFixed(2)}:${radius}`;
  const cached = readCache(cacheKey);
  if (cached) return res.json({ ...cached, cached: true });

  try {
    const live = await discoverNearby(lat, lon, radius);
    const payload = {
      places: live.places,
      live: true,
      fallback: false,
      message: live.places.length
        ? `Found ${live.places.length} nearby markets, farm shops, and organic spots from OpenStreetMap.`
        : "OpenStreetMap returned no extra nearby matches. Showing the curated map.",
    };
    writeCache(cacheKey, payload, 1000 * 60 * 60 * 6);
    res.json(payload);
  } catch (err) {
    console.warn("Discover fallback:", err.message);
    const nearbyCurated = listPlaces()
      .filter((p) => haversineKm(lat, lon, p.lat, p.lon) <= radius / 1000)
      .slice(0, 40);
    res.json({
      places: [],
      live: false,
      fallback: true,
      nearbyCuratedCount: nearbyCurated.length,
      message: "Live discovery is slow or rate-limited. Showing the curated Real Food Verified map.",
    });
  }
});

function sendAppIndex(res, next) {
  fs.readFile(path.join(dist, "index.html"), "utf8", (err, html) => {
    if (err) return next(err);
    const marked = html.includes("__RFV_HAS_API__")
      ? html
      : html.replace("<head>", "<head>\n    <script>window.__RFV_HAS_API__=true</script>");
    res.setHeader("Cache-Control", "no-cache");
    res.type("html").send(marked);
  });
}

app.get(["/", "/index.html"], (_req, res, next) => sendAppIndex(res, next));
app.use(express.static(dist, { index: false }));
app.get(/.*/, (req, res, next) => {
  if (req.path.startsWith("/api")) return next();
  sendAppIndex(res, next);
});

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Real Food Verified running on http://127.0.0.1:${PORT}`);
});
