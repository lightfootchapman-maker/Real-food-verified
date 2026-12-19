import type { Comment, Place } from "../types";
import { isGoogleAccount } from "../owner";
import { loadVerifiedIds, pendingPlaceIds } from "../verifiedStore";

export type OfflineProduct = {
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

const USER_KEY = "rfv-offline-user";
const SUB_KEY = "rfv-offline-subscription";
const PLACES_KEY = "rfv-offline-places";
const PRODUCTS_KEY = "rfv-offline-products";
const COMMENTS_KEY = "rfv-offline-comments";
const CORRECTIONS_KEY = "rfv-offline-corrections";
const SAVED_KEY = "rfv-offline-account-saved";
const PREFS_KEY = "rfv-offline-account-prefs";

export type OfflineUser = {
  id: string;
  email: string;
  name: string;
  avatarUrl: string;
  provider: string;
  preview: boolean;
  sub: string;
};

export type OfflineSubscription = {
  token: string;
  plan: string;
  status: string;
  provider: string;
  trialEndsAt: string | null;
};

type Snapshot = {
  places: Place[];
  products: OfflineProduct[];
  comments: Comment[];
  verifiedIds: string[];
};

let snapshotPromise: Promise<Snapshot> | null = null;

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function writeJson(key: string, value: unknown) {
  localStorage.setItem(key, JSON.stringify(value));
}

function dataUrl(file: string) {
  return `${import.meta.env.BASE_URL}data/${file}`;
}

export async function loadSnapshot(): Promise<Snapshot> {
  if (!snapshotPromise) {
    snapshotPromise = Promise.all([
      fetch(dataUrl("places.json")).then((res) => res.json() as Promise<{ places: Place[] }>),
      fetch(dataUrl("products.json")).then((res) => res.json() as Promise<{ products: OfflineProduct[] }>),
      fetch(dataUrl("comments.json")).then((res) => res.json() as Promise<{ comments: Comment[] }>),
      fetch(dataUrl("verified-places.json"))
        .then((res) => (res.ok ? res.json() : { verifiedIds: [] }))
        .catch(() => ({ verifiedIds: [] })) as Promise<{ verifiedIds?: string[] }>,
    ]).then(([places, products, comments, verified]) => ({
      places: places.places || [],
      products: products.products || [],
      comments: comments.comments || [],
      verifiedIds: verified.verifiedIds || [],
    }));
  }
  return snapshotPromise;
}

export function readUser() {
  const user = readJson<OfflineUser | null>(USER_KEY, null);
  if (!user) return null;
  if (!isGoogleAccount(user)) {
    localStorage.removeItem(USER_KEY);
    return null;
  }
  return user;
}

export function writeUser(user: OfflineUser | null) {
  if (!user || !isGoogleAccount(user)) localStorage.removeItem(USER_KEY);
  else writeJson(USER_KEY, user);
}

export function readSubscription() {
  const sub = readJson<OfflineSubscription | null>(SUB_KEY, null);
  if (!sub) return null;
  if (sub.status === "trialing" && sub.trialEndsAt && Date.parse(sub.trialEndsAt) <= Date.now()) {
    const next = { ...sub, status: "active" };
    writeJson(SUB_KEY, next);
    return next;
  }
  return sub;
}

export function writeSubscription(sub: OfflineSubscription | null) {
  if (!sub) localStorage.removeItem(SUB_KEY);
  else writeJson(SUB_KEY, sub);
}

export function subscriptionActive(sub: OfflineSubscription | null) {
  if (!sub) return false;
  if (sub.status === "active") return true;
  return sub.status === "trialing" && Boolean(sub.trialEndsAt && Date.parse(sub.trialEndsAt) > Date.now());
}

export function readLocalPlaces() {
  return readJson<Place[]>(PLACES_KEY, []);
}

export function writeLocalPlaces(places: Place[]) {
  writeJson(PLACES_KEY, places);
}

export function readLocalProducts() {
  return readJson<OfflineProduct[]>(PRODUCTS_KEY, []);
}

export function writeLocalProducts(products: OfflineProduct[]) {
  writeJson(PRODUCTS_KEY, products);
}

export function readLocalComments() {
  return readJson<Comment[]>(COMMENTS_KEY, []);
}

export function writeLocalComments(comments: Comment[]) {
  writeJson(COMMENTS_KEY, comments);
}

export function readCorrections() {
  return readJson<{ id: string; placeId: string; note: string }[]>(CORRECTIONS_KEY, []);
}

export function writeCorrections(rows: { id: string; placeId: string; note: string }[]) {
  writeJson(CORRECTIONS_KEY, rows);
}

export function readAccountSaved() {
  return readJson<{ ids: string[]; collections: Record<string, string[]> } | null>(SAVED_KEY, null);
}

export function writeAccountSaved(saved: { ids: string[]; collections: Record<string, string[]> }) {
  writeJson(SAVED_KEY, saved);
}

export function readAccountPrefs() {
  return readJson<Record<string, boolean> | null>(PREFS_KEY, null);
}

export function writeAccountPrefs(prefs: Record<string, boolean>) {
  writeJson(PREFS_KEY, prefs);
}

function applyLocalVerification(place: Place, verifiedIds: Set<string>, pendingIds: Set<string>): Place {
  const rfvVerified = verifiedIds.has(place.id) || Boolean(place.rfvVerified);
  const verificationStatus = rfvVerified ? "verified" : pendingIds.has(place.id) || place.verificationStatus === "pending" ? "pending" : place.verificationStatus || "";
  if (Boolean(place.rfvVerified) === rfvVerified && (place.verificationStatus || "") === verificationStatus) return place;
  return { ...place, rfvVerified, verificationStatus };
}

export async function allPlaces() {
  const snapshot = await loadSnapshot();
  const local = readLocalPlaces();
  const byId = new Map(snapshot.places.map((place) => [place.id, place]));
  for (const place of local) byId.set(place.id, place);
  const verifiedIds = new Set([...snapshot.verifiedIds, ...loadVerifiedIds()]);
  const pendingIds = new Set(pendingPlaceIds());
  return [...byId.values()].map((place) => applyLocalVerification(place, verifiedIds, pendingIds));
}

export async function allProducts() {
  const snapshot = await loadSnapshot();
  const local = readLocalProducts();
  const products = [...local, ...snapshot.products.filter((product) => !local.some((item) => item.id === product.id))];
  return products.sort((a, b) => {
    const rankA = a.rank ?? Number.POSITIVE_INFINITY;
    const rankB = b.rank ?? Number.POSITIVE_INFINITY;
    if (rankA !== rankB) return rankA - rankB;
    return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
  });
}
