import { isContentHidden } from "./moderation";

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

const STORE_KEY = "rfv-product-reviews";

export function normalizeRating(value: unknown) {
  const tenths = Math.round(Number(value) * 10);
  if (!Number.isFinite(tenths) || tenths < 10 || tenths > 50) return null;
  return tenths / 10;
}

export function clampRating(value: number) {
  return normalizeRating(value) ?? 1;
}

export function averageRating(reviews: ProductReview[]) {
  if (!reviews.length) return null;
  const sum = reviews.reduce((total, review) => total + review.rating, 0);
  return Math.round((sum / reviews.length) * 10) / 10;
}

function readStore(): Record<string, ProductReview[]> {
  try {
    const raw = localStorage.getItem(STORE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, ProductReview[]>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function writeStore(store: Record<string, ProductReview[]>) {
  localStorage.setItem(STORE_KEY, JSON.stringify(store));
}

function cleanReview(review: ProductReview): ProductReview | null {
  const rating = normalizeRating(review.rating);
  const comment = String(review.comment || "").trim();
  const author = String(review.author || "").trim() || "RFV Member";
  if (!review.id || !review.productId || rating == null || !comment) return null;
  return {
    id: String(review.id),
    productId: String(review.productId),
    rating,
    comment,
    author: author.slice(0, 60),
    createdAt: review.createdAt || new Date().toISOString(),
  };
}

export function listLocalReviews(productId: string) {
  return (readStore()[productId] || [])
    .map(cleanReview)
    .filter((review): review is ProductReview => Boolean(review))
    .filter((review) => !isContentHidden("product-review", review.id, review.author))
    .sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));
}

export function summarizeLocalReviews(productId: string): ProductReviewSummary | null {
  const reviews = listLocalReviews(productId);
  const average = averageRating(reviews);
  if (average == null) return null;
  return { average, count: reviews.length };
}

export function summarizeAllLocalReviews() {
  const summaries: Record<string, ProductReviewSummary> = {};
  for (const productId of Object.keys(readStore())) {
    const summary = summarizeLocalReviews(productId);
    if (summary) summaries[productId] = summary;
  }
  return summaries;
}

export function mergeLocalReviews(productId: string, incoming: ProductReview[]) {
  const store = readStore();
  const byId = new Map<string, ProductReview>();
  for (const review of [...(store[productId] || []), ...incoming]) {
    const clean = cleanReview({ ...review, productId });
    if (clean) byId.set(clean.id, clean);
  }
  store[productId] = [...byId.values()];
  writeStore(store);
  return listLocalReviews(productId);
}

export function saveLocalReview(input: {
  id?: string;
  productId: string;
  rating: number;
  comment: string;
  author?: string;
}) {
  const rating = normalizeRating(input.rating);
  const comment = String(input.comment || "").trim();
  const author = String(input.author || "").trim() || "RFV Member";
  if (rating == null) throw new Error("Choose a rating from 1.0 to 5.0.");
  if (comment.length < 2) throw new Error("Add a short comment with your review.");
  if (comment.length > 800) throw new Error("That comment is too long.");
  const review: ProductReview = {
    id: input.id || `review-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
    productId: input.productId,
    rating,
    comment,
    author: author.slice(0, 60),
    createdAt: new Date().toISOString(),
  };
  mergeLocalReviews(input.productId, [review]);
  return review;
}
