import type { CategoryId, Comment, GeoHit, MapBounds, MapPlace, Place, PlaceCategory, PlaceCounts, SortMode } from "./types";

export type PlaceQuery = {
  q?: string;
  category?: CategoryId;
  includeMaybe?: boolean;
  sort?: SortMode;
  lat?: number;
  lon?: number;
  bounds?: MapBounds | null;
  zoom?: number;
  page?: number;
  pageSize?: number;
  radiusMiles?: number | null;
  verifiedIds?: string[];
  locationTypes?: string[];
  foodStandards?: string[];
  verificationFilter?: string;
};

function placeParams(query: PlaceQuery, mode: "feed" | "map") {
  const params = new URLSearchParams();
  params.set("mode", mode);
  if (query.q) params.set("q", query.q);
  if (query.category) params.set("category", query.category);
  params.set("includeMaybe", query.includeMaybe === false ? "0" : "1");
  if (query.locationTypes?.length) params.set("locationTypes", query.locationTypes.join(","));
  if (query.foodStandards?.length) params.set("foodStandards", query.foodStandards.join(","));
  if (query.verificationFilter && query.verificationFilter !== "all") params.set("verificationFilter", query.verificationFilter);
  if (query.sort) params.set("sort", query.sort);
  if (query.lat != null && query.lon != null) {
    params.set("lat", String(query.lat));
    params.set("lon", String(query.lon));
  }
  if (query.radiusMiles) params.set("radiusMiles", String(query.radiusMiles));
  if (query.verifiedIds?.length) params.set("verifiedIds", query.verifiedIds.join(","));
  if (query.zoom != null) params.set("zoom", String(query.zoom));
  if (query.bounds) {
    params.set("north", String(query.bounds.north));
    params.set("south", String(query.bounds.south));
    params.set("east", String(query.bounds.east));
    params.set("west", String(query.bounds.west));
  }
  if (mode === "feed") {
    params.set("page", String(query.page || 1));
    params.set("pageSize", String(query.pageSize || 24));
  }
  return params;
}

async function parse<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error((data as { error?: string }).error || "Request failed");
  }
  return data as T;
}

const withCookies: RequestInit = { credentials: "include" };

let offlineMode = false;
let backendProbe: Promise<boolean> | null = null;

export function apiUrl(path: string) {
  const base = String(import.meta.env.VITE_API_BASE_URL || "").replace(/\/$/, "");
  return `${base}${path}`;
}

function apiHostedHere() {
  if (String(import.meta.env.VITE_API_BASE_URL || "").trim()) return true;
  if (import.meta.env.DEV) return true;
  return typeof window !== "undefined" && window.__RFV_HAS_API__ === true;
}

async function backendAvailable() {
  if (offlineMode) return false;
  if (!apiHostedHere()) {
    offlineMode = true;
    return false;
  }
  if (!backendProbe) {
    backendProbe = fetch(apiUrl("/api/health"), { credentials: "include" })
      .then((res) => {
        const type = res.headers.get("content-type") || "";
        if (res.ok && type.includes("application/json")) return true;
        offlineMode = true;
        return false;
      })
      .catch(() => {
        offlineMode = true;
        return false;
      });
  }
  return backendProbe;
}

async function apiFetch(path: string, init?: RequestInit) {
  if (await backendAvailable()) {
    try {
      const res = await fetch(apiUrl(path), init);
      const type = res.headers.get("content-type") || "";
      if (type.includes("application/json")) return res;
    } catch {
      // The bundled dataset covers static hosts and the iOS WebView.
    }
    offlineMode = true;
  }
  const { handleOffline } = await import("./offline/handle");
  return handleOffline(path, init);
}

export async function fetchFeed(query: PlaceQuery) {
  return parse<{
    places: Place[];
    total: number;
    page: number;
    pageSize: number;
    hasMore: boolean;
    counts: PlaceCounts;
  }>(await apiFetch(`/api/places?${placeParams(query, "feed")}`));
}

export type MapCluster = { id: string; lat: number; lon: number; count: number; focusLat?: number; focusLon?: number };

export async function fetchMapPlaces(query: PlaceQuery) {
  return parse<{ places: MapPlace[]; clusters: MapCluster[]; total: number; counts: PlaceCounts }>(
    await apiFetch(`/api/places?${placeParams(query, "map")}`),
  );
}

export async function fetchPlace(id: string) {
  const data = await parse<{ place: Place }>(await apiFetch(`/api/places/${encodeURIComponent(id)}`));
  return data.place;
}

export async function searchPlaces(q: string) {
  const data = await parse<{ results: GeoHit[] }>(
    await apiFetch(`/api/geocode?q=${encodeURIComponent(q)}`),
  );
  return data.results;
}

export async function discoverNearby(lat: number, lon: number, radius = 18000) {
  return parse<{
    places: Place[];
    live: boolean;
    fallback: boolean;
    message: string;
  }>(await apiFetch(`/api/discover?lat=${lat}&lon=${lon}&radius=${radius}`));
}

export async function submitPlace(
  input: {
    name: string;
    categories: PlaceCategory[];
    address: string;
    city: string;
    country: string;
    lat?: number;
    lon?: number;
    notes: string;
    website: string;
    marketDays: string;
    verificationTags: string[];
    verificationNote: string;
    requestVerification?: boolean;
  },
  token?: string,
) {
  const data = await parse<{ place: Place }>(
    await apiFetch("/api/places", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(input),
    }),
  );
  return data.place;
}

export type BillingPlan = {
  id: "monthly" | "annual";
  label: string;
  priceLabel: string;
  detail: string;
  amountCents?: number;
  currency?: string;
  interval?: string;
  monthlyEquivalentLabel?: string;
  savingsLabel?: string;
};

export async function fetchBillingConfig() {
  return parse<{
    mode: "demo" | "stripe";
    stripeReady: boolean;
    plans: BillingPlan[];
    note: string;
  }>(await apiFetch("/api/billing/config"));
}

export type BillingStatus = {
  active: boolean;
  plan: string | null;
  provider: string | null;
  mode: string;
  status?: string | null;
  trialing?: boolean;
  trialEndsAt?: string | null;
};

export async function fetchBillingStatus(token: string | null) {
  return parse<BillingStatus>(
    await apiFetch("/api/billing/status", {
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  );
}

export async function startDemoSubscription(plan: "monthly" | "annual") {
  return parse<{ token: string; plan: string; status: string; provider: string; mode: string; trialEndsAt?: string | null }>(
    await apiFetch("/api/billing/demo-subscribe", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ plan }),
    }),
  );
}

export async function cancelDemoSubscription(token: string | null) {
  return parse<{ active: boolean; status: string }>(
    await apiFetch("/api/billing/demo-cancel", {
      method: "POST",
      credentials: "include",
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    }),
  );
}

export async function fetchComments(placeId: string) {
  const data = await parse<{ comments: Comment[] }>(
    await apiFetch(`/api/places/${encodeURIComponent(placeId)}/comments`),
  );
  return data.comments;
}

export async function postComment(placeId: string, body: string) {
  const data = await parse<{ comments: Comment[] }>(
    await apiFetch(`/api/places/${encodeURIComponent(placeId)}/comments`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ body }),
    }),
  );
  return data.comments;
}

export async function submitCorrection(placeId: string, input: { role: "visitor" | "owner"; note: string }) {
  return parse<{ correction: { id: string } }>(
    await apiFetch(`/api/places/${encodeURIComponent(placeId)}/corrections`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
}

export type AuthConfig = {
  googleReady: boolean;
  demoFallback: boolean;
  callbackUrl: string;
  env: string[];
};

export async function fetchAuthConfig() {
  return parse<AuthConfig>(await apiFetch("/api/auth/config", withCookies));
}

export async function fetchAccount() {
  const data = await parse<{
    user: import("./types").AccountUser | null;
    saved?: { ids: string[]; collections: Record<string, string[]> };
    preferences?: Record<string, boolean> | null;
    subscription?: BillingStatus;
  }>(await apiFetch("/api/auth/me", withCookies));
  if (data.user) {
    const { writeLocalAccount } = await import("./accountAuth");
    writeLocalAccount({
      id: data.user.id,
      email: data.user.email,
      name: data.user.name,
      avatarUrl: data.user.avatarUrl || "",
      provider: data.user.provider === "apple" ? "apple" : "google",
      preview: false,
      sub: data.user.sub || "",
      appleUserId: data.user.provider === "apple" ? data.user.sub || "" : undefined,
    });
    const { readLocalAccount } = await import("./accountAuth");
    const accepted = readLocalAccount();
    return accepted ? { ...data, user: accepted } : { ...data, user: null };
  }
  const { readLocalAccount } = await import("./accountAuth");
  const local = readLocalAccount();
  return local ? { ...data, user: local } : data;
}

export async function startLocalGoogleSignIn(user: import("./types").AccountUser) {
  return startLocalAccountSignIn(user);
}

export async function startLocalAccountSignIn(user: import("./types").AccountUser) {
  const { writeLocalAccount, readLocalAccount } = await import("./accountAuth");
  writeLocalAccount({
    id: user.id,
    email: user.email,
    name: user.name,
    avatarUrl: user.avatarUrl || "",
    provider: user.provider === "apple" ? "apple" : "google",
    preview: false,
    sub: user.sub,
    appleUserId: user.provider === "apple" ? user.sub : undefined,
  });
  const accepted = readLocalAccount();
  if (!accepted) throw new Error("Sign-in did not return a verified account.");
  return { user: accepted };
}

export async function submitContentReport(report: {
  id: string;
  kind: string;
  contentId: string;
  author: string;
  reason: string;
  createdAt: string;
}) {
  return parse<{ ok: boolean }>(
    await apiFetch("/api/moderation/reports", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(report),
    }),
  );
}

export async function deleteLocalAccount() {
  const { readLocalAccount, writeLocalAccount, clearAppleProfile, revokeGoogleSession } = await import("./accountAuth");
  const { readLocalComments, writeLocalComments, readLocalPlaces, writeLocalPlaces, readLocalProducts, writeLocalProducts } =
    await import("./offline/store");
  const user = readLocalAccount();
  if (user?.provider === "apple") clearAppleProfile(user.sub);
  if (user) {
    writeLocalComments(
      readLocalComments().filter((comment) => comment.userId !== user.id && comment.author !== user.name),
    );
    writeLocalPlaces(readLocalPlaces().filter((place) => place.source !== "community"));
    writeLocalProducts(readLocalProducts().filter((product) => product.source !== "community"));
    try {
      const raw = localStorage.getItem("rfv-product-reviews");
      const store = raw ? (JSON.parse(raw) as Record<string, { author?: string }[]>) : {};
      const next: Record<string, { author?: string }[]> = {};
      for (const [productId, reviews] of Object.entries(store || {})) {
        next[productId] = (reviews || []).filter((review) => review.author !== user.name);
      }
      localStorage.setItem("rfv-product-reviews", JSON.stringify(next));
    } catch {
      localStorage.removeItem("rfv-product-reviews");
    }
  }
  writeLocalAccount(null);
  revokeGoogleSession();
  localStorage.removeItem("rfv-offline-account-saved");
  localStorage.removeItem("rfv-offline-account-prefs");
  localStorage.removeItem("rfv-offline-subscription");
  localStorage.removeItem("rfv-offline-user");
  localStorage.removeItem("real-food-verified-token");
  localStorage.removeItem("real-food-verified-saved");
  localStorage.removeItem("real-food-verified-collections");
  localStorage.removeItem("real-food-verified-preferences");
  try {
    await parse<{ ok: boolean }>(
      await apiFetch("/api/auth/logout", { method: "POST", credentials: "include" }),
    );
  } catch {
    // Local account deletion still clears the device session.
  }
  return { ok: true };
}

export async function fetchVerifications() {
  return parse<{ verifiedIds: string[]; requests: import("./verifiedStore").VerificationRequest[] }>(
    await apiFetch("/api/verifications", withCookies),
  );
}

export async function requestPlaceVerification(placeId: string, note = "") {
  return parse<{ request: import("./verifiedStore").VerificationRequest; place: Place }>(
    await apiFetch(`/api/places/${encodeURIComponent(placeId)}/verification-request`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ note }),
    }),
  );
}

export async function setPlaceVerified(placeId: string, verified: boolean) {
  return parse<{ place: Place; verifiedIds: string[] }>(
    await apiFetch(`/api/places/${encodeURIComponent(placeId)}/verify`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ verified }),
    }),
  );
}

export async function resolveVerificationRequest(requestId: string, action: "approve" | "reject") {
  return parse<{
    request: import("./verifiedStore").VerificationRequest;
    place: Place | null;
    verifiedIds?: string[];
    requests: import("./verifiedStore").VerificationRequest[];
  }>(
    await apiFetch(`/api/verification-requests/${encodeURIComponent(requestId)}/${action}`, {
      method: "POST",
      credentials: "include",
    }),
  );
}

export async function logoutAccount() {
  const result = await parse<{ ok: boolean }>(
    await apiFetch("/api/auth/logout", { method: "POST", credentials: "include" }),
  );
  const { writeLocalAccount, revokeGoogleSession } = await import("./accountAuth");
  writeLocalAccount(null);
  revokeGoogleSession();
  return result;
}

export async function migrateAccount(saved: { ids: string[]; collections: Record<string, string[]> }, preferences: object) {
  return parse<{
    saved: { ids: string[]; collections: Record<string, string[]> };
    preferences: Record<string, boolean> | null;
    subscription: BillingStatus;
  }>(
    await apiFetch("/api/account/migrate", {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ saved, preferences }),
    }),
  );
}

export async function saveAccountSaved(saved: { ids: string[]; collections: Record<string, string[]> }) {
  return parse<{ saved: { ids: string[]; collections: Record<string, string[]> } }>(
    await apiFetch("/api/account/saved", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(saved),
    }),
  );
}

export async function saveAccountPreferences(preferences: object) {
  return parse<{ preferences: Record<string, boolean> }>(
    await apiFetch("/api/account/preferences", {
      method: "PUT",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ preferences }),
    }),
  );
}

export type HomeSections = {
  restaurants: Place[];
  farms: Place[];
  recent: Place[];
  ranches: Place[];
  farmToTable: Place[];
  delivery: Place[];
};

export type TrendingProduct = {
  id: string;
  rank?: number | null;
  name: string;
  brand: string;
  fatOil: string;
  sweetener?: string;
  category: string;
  organicStatus?: string;
  verificationBadge: string;
  notes: string;
  url?: string;
  imageUrl?: string;
  ingredients?: string;
  price?: string;
  priceNote?: string;
  priceSourceUrl?: string;
  sample: boolean;
  source: string;
  verificationNote?: string;
  createdAt?: string;
};

export async function fetchTrending(filter = "all") {
  return parse<{ filter: string; products: TrendingProduct[]; spots: Place[] }>(
    await apiFetch(`/api/trending?filter=${encodeURIComponent(filter)}`),
  );
}

export type ProductReview = {
  id: string;
  productId: string;
  rating: number;
  comment: string;
  author: string;
  createdAt: string;
};

export type ProductReviewSummary = {
  average: number;
  count: number;
};

export async function fetchProductReviewSummaries() {
  return parse<{ summaries: Record<string, ProductReviewSummary> }>(await apiFetch("/api/trending/reviews"));
}

export async function fetchProductReviews(productId: string) {
  return parse<{ reviews: ProductReview[]; summary: ProductReviewSummary | null }>(
    await apiFetch(`/api/trending/products/${encodeURIComponent(productId)}/reviews`),
  );
}

export async function postProductReview(
  productId: string,
  input: { id?: string; rating: number; comment: string; author?: string },
) {
  return parse<{ review: ProductReview; reviews: ProductReview[]; summary: ProductReviewSummary | null }>(
    await apiFetch(`/api/trending/products/${encodeURIComponent(productId)}/reviews`, {
      method: "POST",
      credentials: "include",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    }),
  );
}

export async function submitTrendingProduct(
  input: {
    name: string;
    brand: string;
    fatOil: string;
    category: string;
    verificationTags: string[];
    verificationNote: string;
  },
  token?: string,
) {
  return parse<{ product: TrendingProduct }>(
    await apiFetch("/api/trending/products", {
      method: "POST",
      credentials: "include",
      headers: {
        "Content-Type": "application/json",
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(input),
    }),
  );
}

export async function fetchHome(lat?: number, lon?: number) {
  const params = new URLSearchParams();
  if (lat != null && lon != null) {
    params.set("lat", String(lat));
    params.set("lon", String(lon));
  }
  return parse<HomeSections>(await apiFetch(`/api/home?${params}`));
}

export async function lookupPlaces(ids: string[]) {
  if (!ids.length) return [];
  const data = await parse<{ places: Place[] }>(await apiFetch(`/api/places/lookup?ids=${encodeURIComponent(ids.join(","))}`));
  return data.places;
}

export type ScanResult = {
  found: boolean;
  barcode?: string;
  productName?: string;
  brand?: string;
  imageUrl?: string;
  organic?: boolean;
  classification: "Seed Oil-Free" | "Contains Listed Seed Oils" | "Insufficient Information";
  matchedOils: string[];
  ingredientsText: string;
  highlightedIngredients?: string;
  source: string;
  sourceUrl?: string;
  note: string;
};

export async function scanBarcode(code: string) {
  return parse<ScanResult>(await apiFetch(`/api/scan/barcode?code=${encodeURIComponent(code)}`));
}

export async function scanIngredients(ingredients: string) {
  return parse<ScanResult>(
    await apiFetch("/api/scan/ingredients", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ingredients }),
    }),
  );
}

export function haversineKm(aLat: number, aLon: number, bLat: number, bLon: number) {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(bLat - aLat);
  const dLon = toRad(bLon - aLon);
  const s =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(aLat)) * Math.cos(toRad(bLat)) * Math.sin(dLon / 2) ** 2;
  return 6371 * 2 * Math.atan2(Math.sqrt(s), Math.sqrt(1 - s));
}

export function formatDistance(km?: number) {
  if (km == null || Number.isNaN(km)) return "";
  const miles = km * 0.621371;
  if (miles < 0.1) return `${Math.round(miles * 5280)} ft`;
  if (miles < 10) return `${miles.toFixed(1)} mi`;
  return `${Math.round(miles)} mi`;
}

export function mapsLinks(place: Place) {
  const q = encodeURIComponent(`${place.name} ${place.address || `${place.lat},${place.lon}`}`);
  return {
    google: `https://www.google.com/maps/dir/?api=1&destination=${place.lat},${place.lon}&destination_place_id=&travelmode=driving&query=${q}`,
    apple: `https://maps.apple.com/?daddr=${place.lat},${place.lon}&q=${q}`,
  };
}
