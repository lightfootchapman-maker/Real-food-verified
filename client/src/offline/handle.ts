import type { Comment, GeoHit, Place, PlaceCategory } from "../types";
import { clusterMapPlaces, compactPlace, homeSections, queryPlaces, trendingSpots } from "./query";
import { classifyIngredients, highlightIngredients, lookupBarcodeOffline } from "./scan";
import {
  allPlaces,
  allProducts,
  loadSnapshot,
  readAccountPrefs,
  readAccountSaved,
  readLocalComments,
  readLocalPlaces,
  readSubscription,
  readUser,
  subscriptionActive,
  writeAccountPrefs,
  writeAccountSaved,
  writeCorrections,
  readCorrections,
  writeLocalComments,
  writeLocalPlaces,
  writeLocalProducts,
  readLocalProducts,
  writeSubscription,
  writeUser,
  type OfflineProduct,
} from "./store";
import {
  averageRating,
  listLocalReviews,
  saveLocalReview,
  summarizeAllLocalReviews,
  summarizeLocalReviews,
} from "../productReviews";
import { isOwnerAccount } from "../owner";
import {
  addLocalVerificationRequest,
  loadVerificationRequests,
  loadVerifiedIds,
  resolveLocalVerificationRequest,
  setLocalPlaceVerified,
} from "../verifiedStore";

const ALLOWED = new Set(["seed_oil_free", "organic", "farmers_market", "raw_dairy", "organic_grocery"]);
const VERIFY_TAGS = new Set(["asked_staff", "confirmed_owner", "checked_menu", "saw_kitchen", "visited_farm_market"]);

function json(data: unknown, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function error(message: string, status: number, code?: string) {
  return json({ error: message, ...(code ? { code } : {}) }, status);
}

async function bodyOf(init?: RequestInit) {
  if (!init?.body) return {};
  if (typeof init.body === "string") {
    try {
      return JSON.parse(init.body) as Record<string, unknown>;
    } catch {
      return {};
    }
  }
  return {};
}

function readJsonReports() {
  try {
    const rows = JSON.parse(localStorage.getItem("rfv-content-reports") || "[]");
    return Array.isArray(rows) ? rows : [];
  } catch {
    return [];
  }
}

function optionalNumber(url: URL, key: string) {
  const raw = url.searchParams.get(key);
  if (raw == null || raw === "") return null;
  const value = Number(raw);
  return Number.isFinite(value) ? value : null;
}

function readQuery(url: URL) {
  const north = optionalNumber(url, "north");
  const south = optionalNumber(url, "south");
  const east = optionalNumber(url, "east");
  const west = optionalNumber(url, "west");
  const hasBounds = north != null && south != null && east != null && west != null;
  return {
    q: url.searchParams.get("q") || "",
    category: url.searchParams.get("category") || "all",
    includeMaybe: (url.searchParams.get("includeMaybe") ?? "1") !== "0",
    locationTypes: url.searchParams.get("locationTypes") || "",
    foodStandards: url.searchParams.get("foodStandards") || "",
    verificationFilter: url.searchParams.get("verificationFilter") || "all",
    sort: url.searchParams.get("sort") || "featured",
    lat: optionalNumber(url, "lat") ?? undefined,
    lon: optionalNumber(url, "lon") ?? undefined,
    radiusMiles: optionalNumber(url, "radiusMiles"),
    verifiedIds: url.searchParams.get("verifiedIds") || "",
    bounds: hasBounds ? { north, south, east, west } : null,
    page: Math.max(1, Number(url.searchParams.get("page")) || 1),
    pageSize: Math.min(60, Math.max(1, Number(url.searchParams.get("pageSize")) || 24)),
    zoom: Number(url.searchParams.get("zoom")) || 3,
    mode: url.searchParams.get("mode") || "feed",
  };
}

function billingStatus() {
  const sub = readSubscription();
  const active = subscriptionActive(sub);
  return {
    active,
    plan: active ? sub?.plan || null : null,
    provider: active ? sub?.provider || null : null,
    mode: "demo",
    status: sub?.status || null,
    trialing: Boolean(active && sub?.status === "trialing"),
    trialEndsAt: sub?.trialEndsAt || null,
  };
}

function requireUser() {
  const user = readUser();
  if (!user) return { user: null, response: error("Sign in to continue.", 401, "auth_required") };
  return { user, response: null };
}

function requireSubscriber() {
  const user = readUser();
  if (!subscriptionActive(readSubscription())) {
    return {
      user,
      response: error(
        user ? "An active Real Food Verified subscription is required to add a spot." : "Sign in to manage Real Food Verified Plus.",
        user ? 402 : 401,
        user ? "subscription_required" : "auth_required",
      ),
    };
  }
  return { user, response: null };
}

async function geocodeOffline(q: string): Promise<GeoHit[]> {
  const query = q.trim().toLowerCase();
  const places = await allPlaces();
  const local = places
    .filter((place) => [place.name, place.city, place.region, place.country, place.address].join(" ").toLowerCase().includes(query))
    .slice(0, 6)
    .map((place) => ({
      label: [place.name, place.city, place.region, place.country].filter(Boolean).join(", "),
      lat: place.lat,
      lon: place.lon,
      city: place.city,
      region: place.region,
      country: place.country,
    }));
  try {
    const url = new URL("https://nominatim.openstreetmap.org/search");
    url.searchParams.set("q", q);
    url.searchParams.set("format", "jsonv2");
    url.searchParams.set("addressdetails", "1");
    url.searchParams.set("limit", "5");
    const res = await fetch(url, { headers: { Accept: "application/json" } });
    if (res.ok) {
      const rows = (await res.json()) as Array<{
        display_name?: string;
        lat?: string;
        lon?: string;
        address?: { city?: string; town?: string; state?: string; country?: string };
      }>;
      const remote = rows
        .map((row) => ({
          label: row.display_name || q,
          lat: Number(row.lat),
          lon: Number(row.lon),
          city: row.address?.city || row.address?.town || "",
          region: row.address?.state || "",
          country: row.address?.country || "",
        }))
        .filter((row) => Number.isFinite(row.lat) && Number.isFinite(row.lon));
      if (remote.length) return remote;
    }
  } catch {
    // Bundled place matches still let city search work offline.
  }
  return local;
}

export async function handleOffline(path: string, init?: RequestInit) {
  const url = new URL(path, "https://realfoodverified.local");
  const method = (init?.method || "GET").toUpperCase();
  const route = url.pathname;

  if (route === "/api/health") return json({ ok: true, name: "Real Food Verified", offline: true });

  if (route === "/api/places" && method === "GET") {
    const query = readQuery(url);
    const result = queryPlaces(await allPlaces(), query);
    if (query.mode === "map") {
      if (result.places.length > 140 && query.zoom < 11) {
        const clustered = clusterMapPlaces(result.places, query.zoom);
        return json({ places: clustered.places, clusters: clustered.clusters, total: result.total, counts: result.counts });
      }
      return json({ places: result.places.map(compactPlace), clusters: [], total: result.total, counts: result.counts });
    }
    const start = (query.page - 1) * query.pageSize;
    return json({
      places: result.places.slice(start, start + query.pageSize),
      total: result.total,
      page: query.page,
      pageSize: query.pageSize,
      hasMore: start + query.pageSize < result.total,
      counts: result.counts,
    });
  }

  if (route === "/api/places/summary") {
    const result = queryPlaces(await allPlaces(), readQuery(url));
    return json({ total: result.total, counts: result.counts });
  }

  if (route === "/api/home") {
    return json(homeSections(await allPlaces(), {
      lat: optionalNumber(url, "lat") ?? undefined,
      lon: optionalNumber(url, "lon") ?? undefined,
    }));
  }

  if (route === "/api/trending" && method === "GET") {
    const filter = url.searchParams.get("filter") || "all";
    const products = filter === "all" || filter === "snacks" ? await allProducts() : [];
    return json({ filter, products, spots: trendingSpots(await allPlaces(), filter) });
  }

  if (route === "/api/trending/reviews" && method === "GET") {
    return json({ summaries: summarizeAllLocalReviews() });
  }

  const productReviewMatch = route.match(/^\/api\/trending\/products\/([^/]+)\/reviews$/);
  if (productReviewMatch && method === "GET") {
    const productId = decodeURIComponent(productReviewMatch[1]);
    const reviews = listLocalReviews(productId);
    return json({ reviews, summary: summarizeLocalReviews(productId) });
  }

  if (productReviewMatch && method === "POST") {
    const productId = decodeURIComponent(productReviewMatch[1]);
    const body = await bodyOf(init);
    try {
      const review = saveLocalReview({
        id: String(body.id || "").trim() || undefined,
        productId,
        rating: Number(body.rating),
        comment: String(body.comment || ""),
        author: String(body.author || readUser()?.name || "").trim() || "RFV Member",
      });
      const reviews = listLocalReviews(productId);
      return json({ review, reviews, summary: summarizeLocalReviews(productId) || { average: averageRating(reviews), count: reviews.length } }, 201);
    } catch (err) {
      return error(err instanceof Error ? err.message : "Could not save that review.", 400);
    }
  }

  if (route === "/api/trending/products" && method === "POST") {
    const gate = requireSubscriber();
    if (gate.response) return gate.response;
    if (!gate.user) return error("Sign in to suggest a trending item.", 401, "auth_required");
    const body = await bodyOf(init);
    const name = String(body.name || "").trim();
    const brand = String(body.brand || "").trim();
    const fatOil = String(body.fatOil || "").trim();
    const category = String(body.category || "Snacks").trim() || "Snacks";
    const verificationTags = Array.isArray(body.verificationTags) ? body.verificationTags.filter((tag) => VERIFY_TAGS.has(String(tag))) : [];
    const verificationNote = String(body.verificationNote || "").trim();
    if (!name || !brand || !fatOil) return error("Add the product name, brand, and the fat or oil used.", 400);
    if (!verificationTags.length) return error("Pick at least one way you verified this item.", 400);
    if (verificationNote.length < 20) return error("Explain what you verified, such as the fat or oil on the label.", 400);
    const product: OfflineProduct = {
      id: `product-${Date.now().toString(36)}`,
      name,
      brand,
      fatOil,
      category,
      verificationBadge: "Community submitted",
      notes: String(body.notes || "").trim(),
      sample: false,
      source: "community",
      verificationNote,
      createdAt: new Date().toISOString(),
    };
    writeLocalProducts([product, ...readLocalProducts()]);
    return json({ product }, 201);
  }

  if (route === "/api/places/lookup") {
    const ids = String(url.searchParams.get("ids") || "")
      .split(",")
      .map((id) => id.trim())
      .filter(Boolean)
      .slice(0, 200);
    const wanted = new Set(ids);
    return json({ places: (await allPlaces()).filter((place) => wanted.has(place.id)) });
  }

  if (route === "/api/scan/barcode") {
    try {
      return json(await lookupBarcodeOffline(url.searchParams.get("code") || ""));
    } catch (err) {
      const status = typeof err === "object" && err && "status" in err ? Number((err as { status: number }).status) : 500;
      return error(err instanceof Error ? err.message : "Could not check that barcode.", status || 500);
    }
  }

  if (route === "/api/scan/ingredients" && method === "POST") {
    const body = await bodyOf(init);
    const classified = classifyIngredients(String(body.ingredients || ""));
    return json({
      found: Boolean(classified.ingredientsText),
      source: "Ingredient list",
      note: classified.ingredientsText
        ? "Classification uses only the ingredient list you provided and the listed avoided seed oils."
        : "Paste an ingredient list to check it.",
      ...classified,
      highlightedIngredients: highlightIngredients(classified.ingredientsText, classified.matchedOils),
    });
  }

  if (route === "/api/auth/config") {
    return json({ googleReady: true, demoFallback: false, callbackUrl: "", env: ["GOOGLE_CLIENT_ID"] });
  }

  if (route === "/api/auth/me") {
    const user = readUser();
    if (!user) return json({ user: null });
    return json({
      user,
      saved: readAccountSaved() || { ids: [], collections: {} },
      preferences: readAccountPrefs(),
      subscription: billingStatus(),
    });
  }

  if ((route === "/api/auth/email" || route === "/api/auth/demo") && method === "POST") {
    return error("Sign in with Apple or Google.", 403, "auth_required");
  }

  if (route === "/api/verifications" && method === "GET") {
    const user = readUser();
    const owner = isOwnerAccount(user);
    const snapshot = await loadSnapshot();
    return json({
      verifiedIds: [...new Set([...snapshot.verifiedIds, ...loadVerifiedIds()])],
      requests: owner ? loadVerificationRequests().filter((request) => request.status === "pending") : [],
    });
  }

  const verificationRequestMatch = route.match(/^\/api\/places\/([^/]+)\/verification-request$/);
  if (verificationRequestMatch && method === "POST") {
    const gate = requireUser();
    if (gate.response || !gate.user) return gate.response || error("Sign in to request verification.", 401, "auth_required");
    const placeId = decodeURIComponent(verificationRequestMatch[1]);
    const place = (await allPlaces()).find((item) => item.id === placeId);
    if (!place) return error("Spot not found.", 404);
    if (place.rfvVerified) return error("This place is already RFV Verified.", 409);
    const body = await bodyOf(init);
    const request = addLocalVerificationRequest({
      placeId: place.id,
      placeName: place.name,
      city: place.city,
      region: place.region,
      requestedBy: gate.user.name,
      requestedEmail: gate.user.email,
      note: String(body.note || "").trim(),
    });
    return json({ request, place: { ...place, verificationStatus: "pending", rfvVerified: false } }, 201);
  }

  const verifyMatch = route.match(/^\/api\/places\/([^/]+)\/verify$/);
  if (verifyMatch && method === "POST") {
    const user = readUser();
    if (!user) return error("Sign in with the owner account to verify places.", 401, "auth_required");
    if (!isOwnerAccount(user)) return error("Only the Real Food Verified owner can verify places.", 403, "owner_required");
    const placeId = decodeURIComponent(verifyMatch[1]);
    const place = (await allPlaces()).find((item) => item.id === placeId);
    if (!place) return error("Spot not found.", 404);
    const body = await bodyOf(init);
    const verified = body.verified !== false;
    const verifiedIds = setLocalPlaceVerified(placeId, verified);
    return json({
      place: { ...place, rfvVerified: verified, verificationStatus: verified ? "verified" : "" },
      verifiedIds,
    });
  }

  const approveMatch = route.match(/^\/api\/verification-requests\/([^/]+)\/(approve|reject)$/);
  if (approveMatch && method === "POST") {
    const user = readUser();
    if (!user) return error("Sign in with the owner account to verify places.", 401, "auth_required");
    if (!isOwnerAccount(user)) return error("Only the Real Food Verified owner can verify places.", 403, "owner_required");
    const status = approveMatch[2] === "approve" ? "approved" : "rejected";
    const request = resolveLocalVerificationRequest(decodeURIComponent(approveMatch[1]), status);
    if (!request) return error("Verification request not found.", 404);
    const place = (await allPlaces()).find((item) => item.id === request.placeId) || null;
    return json({
      request,
      place,
      verifiedIds: loadVerifiedIds(),
      requests: loadVerificationRequests().filter((item) => item.status === "pending"),
    });
  }

  if (route === "/api/auth/logout" && method === "POST") {
    writeUser(null);
    return json({ ok: true });
  }

  if (route === "/api/account/saved" && method === "PUT") {
    const gate = requireUser();
    if (gate.response) return gate.response;
    const body = await bodyOf(init);
    const saved = {
      ids: Array.isArray(body.ids) ? body.ids.map(String) : [],
      collections: body.collections && typeof body.collections === "object" ? (body.collections as Record<string, string[]>) : {},
    };
    writeAccountSaved(saved);
    return json({ saved });
  }

  if (route === "/api/account/migrate" && method === "POST") {
    const gate = requireUser();
    if (gate.response) return gate.response;
    const body = await bodyOf(init);
    const incoming = (body.saved || {}) as { ids?: string[]; collections?: Record<string, string[]> };
    const current = readAccountSaved() || { ids: [], collections: {} };
    const saved = {
      ids: [...new Set([...(current.ids || []), ...((incoming.ids || []).map(String))])],
      collections: { ...current.collections, ...(incoming.collections || {}) },
    };
    writeAccountSaved(saved);
    let preferences = readAccountPrefs();
    if (!preferences && body.preferences && typeof body.preferences === "object") {
      preferences = body.preferences as Record<string, boolean>;
      writeAccountPrefs(preferences);
    }
    return json({ saved, preferences, subscription: billingStatus() });
  }

  if (route === "/api/account/preferences" && method === "PUT") {
    const gate = requireUser();
    if (gate.response) return gate.response;
    const body = await bodyOf(init);
    const preferences = (body.preferences || body) as Record<string, boolean>;
    writeAccountPrefs(preferences);
    return json({ preferences });
  }

  if (route === "/api/billing/config") {
    return json({
      mode: "demo",
      stripeReady: false,
      trialPeriodDays: 3,
      plans: [
        { id: "monthly", label: "Monthly", priceLabel: "$3.99 / month", detail: "Add restaurants, farms, markets, and grocers whenever you find them." },
        {
          id: "annual",
          label: "Annual",
          priceLabel: "$25 / year",
          detail: "Saves ~48% compared with paying monthly, about $2.08/mo.",
          savingsLabel: "Saves ~48%",
        },
      ],
      note: "Preview mode: the 3-day free trial unlocks submissions instantly. Live payments can be connected later.",
    });
  }

  if (route === "/api/billing/status") return json(billingStatus());

  if (route === "/api/billing/demo-subscribe" && method === "POST") {
    const gate = requireUser();
    if (gate.response) return gate.response;
    const body = await bodyOf(init);
    const plan = String(body.plan || "monthly");
    if (plan !== "monthly" && plan !== "annual") return error("Choose a monthly or annual plan.", 400);
    const trialEndsAt = new Date(Date.now() + 3 * 24 * 60 * 60 * 1000).toISOString();
    const sub = {
      token: `offline-${crypto.randomUUID()}`,
      plan,
      status: "trialing",
      provider: "demo",
      trialEndsAt,
    };
    writeSubscription(sub);
    return json({ ...sub, mode: "demo" }, 201);
  }

  if (route === "/api/billing/demo-cancel" && method === "POST") {
    const sub = readSubscription();
    if (sub) writeSubscription({ ...sub, status: "canceled" });
    return json({ active: false, status: "canceled" });
  }

  if (route === "/api/places" && method === "POST") {
    const gate = requireSubscriber();
    if (gate.response) return gate.response;
    const body = await bodyOf(init);
    const name = String(body.name || "").trim();
    const categories = Array.isArray(body.categories) ? body.categories.filter((cat) => ALLOWED.has(String(cat))) as PlaceCategory[] : [];
    if (!name) return error("Name is required.", 400);
    if (!categories.length) return error("Pick at least one category.", 400);
    let lat = Number(body.lat);
    let lon = Number(body.lon);
    let address = String(body.address || "").trim();
    let city = String(body.city || "").trim();
    let region = String(body.region || "").trim();
    let country = String(body.country || "").trim();
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      const query = [address, city, region, country].filter(Boolean).join(", ");
      if (!query) return error("Add an address or coordinates.", 400);
      const hits = await geocodeOffline(query);
      if (!hits.length) return error("Could not find that address. Try a city or a fuller street address.", 400);
      lat = hits[0].lat;
      lon = hits[0].lon;
      city = city || hits[0].city;
      region = region || hits[0].region;
      country = country || hits[0].country;
      address = address || hits[0].label;
    }
    const verificationTags = Array.isArray(body.verificationTags) ? body.verificationTags.map(String).filter((tag) => VERIFY_TAGS.has(tag)) : [];
    const verificationNote = String(body.verificationNote || "").trim();
    if (!verificationTags.length) return error("Pick at least one way you verified this spot.", 400);
    if (verificationNote.length < 20) return error("Explain what you verified, such as the oils used or where the raw dairy comes from.", 400);
    const notes = String(body.notes || "").trim();
    const createdAt = new Date().toISOString();
    const place: Place = {
      id: `community-${Date.now().toString(36)}`,
      name,
      categories,
      lat,
      lon,
      address,
      city,
      region,
      country,
      highlights: notes ? [notes] : ["Verified Contributor submission"],
      website: String(body.website || "").trim(),
      notes,
      marketDays: String(body.marketDays || "").trim(),
      featured: false,
      source: "community",
      createdAt,
      verificationTags,
      verificationNote,
      lastVerified: createdAt,
    };
    writeLocalPlaces([place, ...readLocalPlaces()]);
    if (body.requestVerification) {
      addLocalVerificationRequest({
        placeId: place.id,
        placeName: place.name,
        city: place.city,
        region: place.region,
        requestedBy: readUser()?.name || "RFV Member",
        requestedEmail: readUser()?.email || "",
        note: verificationNote,
      });
      return json({ place: { ...place, verificationStatus: "pending", rfvVerified: false } }, 201);
    }
    return json({ place }, 201);
  }

  const placeMatch = route.match(/^\/api\/places\/([^/]+)$/);
  if (placeMatch && method === "GET") {
    const place = (await allPlaces()).find((item) => item.id === decodeURIComponent(placeMatch[1]));
    if (!place) return error("Spot not found.", 404);
    return json({ place });
  }

  const commentMatch = route.match(/^\/api\/places\/([^/]+)\/comments$/);
  if (commentMatch) {
    const placeId = decodeURIComponent(commentMatch[1]);
    const snapshot = await loadSnapshot();
    const comments = [...snapshot.comments, ...readLocalComments()]
      .filter((comment) => comment.placeId === placeId)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    if (method === "GET") return json({ comments });
    const gate = requireUser();
    if (gate.response || !gate.user) return gate.response || error("Sign in to continue.", 401, "auth_required");
    const body = await bodyOf(init);
    const text = String(body.body || "").trim();
    if (text.length < 4) return error("Write a short comment or tip.", 400);
    if (text.length > 800) return error("That comment is too long.", 400);
    const comment: Comment = {
      id: `comment-${Date.now().toString(36)}`,
      placeId,
      author: gate.user.name,
      body: text,
      createdAt: new Date().toISOString(),
      avatarUrl: gate.user.avatarUrl,
    };
    writeLocalComments([...readLocalComments(), comment]);
    return json({ comment, comments: [...comments, comment] }, 201);
  }

  const correctionMatch = route.match(/^\/api\/places\/([^/]+)\/corrections$/);
  if (correctionMatch && method === "POST") {
    const gate = requireUser();
    if (gate.response) return gate.response;
    const body = await bodyOf(init);
    const note = String(body.note || "").trim();
    if (note.length < 8) return error("Describe the correction or update in a short note.", 400);
    const correction = { id: `correction-${Date.now().toString(36)}`, placeId: decodeURIComponent(correctionMatch[1]), note };
    writeCorrections([...readCorrections(), correction]);
    return json({ correction }, 201);
  }

  if (route === "/api/moderation/reports" && method === "POST") {
    const body = await bodyOf(init);
    const reason = String(body.reason || "").trim();
    const contentId = String(body.contentId || "").trim();
    if (!contentId || !reason) return error("Choose a report reason.", 400);
    const reports = readJsonReports();
    const id = String(body.id || `report-${Date.now().toString(36)}`);
    if (reports.some((row) => row.id === id)) return json({ ok: true }, 201);
    reports.push({
      id,
      kind: String(body.kind || "place-comment"),
      contentId,
      author: String(body.author || "").trim(),
      reason,
      createdAt: String(body.createdAt || new Date().toISOString()),
    });
    localStorage.setItem("rfv-content-reports", JSON.stringify(reports));
    return json({ ok: true }, 201);
  }

  if (route === "/api/geocode") {
    const q = String(url.searchParams.get("q") || "").trim();
    if (!q) return error("Search text is required.", 400);
    return json({ results: await geocodeOffline(q) });
  }

  if (route === "/api/discover") {
    const lat = optionalNumber(url, "lat");
    const lon = optionalNumber(url, "lon");
    if (lat == null || lon == null) return error("lat and lon are required.", 400);
    return json({
      places: [],
      live: false,
      fallback: true,
      message: "Showing the bundled Real Food Verified map.",
    });
  }

  return error("That request is unavailable offline.", 404);
}
