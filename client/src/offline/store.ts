import type { Comment, Place } from "../types";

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
    ]).then(([places, products, comments]) => ({
      places: places.places || [],
      products: products.products || [],
      comments: comments.comments || [],
    }));
  }
  return snapshotPromise;
}

export function readUser() {
  return readJson<OfflineUser | null>(USER_KEY, null);
}

export function writeUser(user: OfflineUser | null) {
  if (!user) localStorage.removeItem(USER_KEY);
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

export async function allPlaces() {
  const snapshot = await loadSnapshot();
  const local = readLocalPlaces();
  const byId = new Map(snapshot.places.map((place) => [place.id, place]));
  for (const place of local) byId.set(place.id, place);
  return [...byId.values()];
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
