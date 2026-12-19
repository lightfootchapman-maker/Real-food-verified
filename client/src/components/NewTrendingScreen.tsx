import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  fetchProductReviewSummaries,
  fetchProductReviews,
  fetchTrending,
  postProductReview,
  type ProductReview,
  type ProductReviewSummary,
  type TrendingProduct,
} from "../api";
import {
  averageRating,
  clampRating,
  listLocalReviews,
  mergeLocalReviews,
  saveLocalReview,
  summarizeAllLocalReviews,
  summarizeLocalReviews,
} from "../productReviews";
import { ProductIngredients, ProductPhoto, ProductPrice, ProductWebsiteLink, productPriceLabel } from "./ProductPhoto";
import { placeIconKind } from "../categories";
import { evidenceLevel, formatEvidenceDate } from "../evidence";
import { PlaceIcon } from "../icons";
import type { Place } from "../types";
import { markVerified } from "../verifiedStore";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "snacks", label: "Snacks" },
  { id: "restaurants", label: "Restaurants" },
  { id: "farms", label: "Farms" },
  { id: "groceries", label: "Groceries" },
] as const;

const ORGANIC_FILTERS = [
  { id: "All", label: "All organic" },
  { id: "USDA Organic", label: "USDA Organic" },
  { id: "Organic Ingredients", label: "Organic Ingredients" },
] as const;

const CATEGORY_SHORT: Record<string, string> = {
  "Beverages & Functional Drinks": "Drinks",
  "Breakfast & Granola": "Breakfast",
  "Chips, Crackers & Crunchy Snacks": "Snacks",
  "Chocolate, Bars & Sweet Treats": "Chocolate",
  "Condiments, Sauces & Dressings": "Condiments",
  "Dairy, Yogurt & Cultured Foods": "Dairy",
  "Frozen & Ice Cream": "Frozen",
  "Meat Sticks, Jerky & Protein Snacks": "Protein",
  "Pantry, Oils & Baking": "Pantry",
};

type FilterId = (typeof FILTERS)[number]["id"];

type Props = {
  initialFilter?: FilterId;
  savedIds: Set<string>;
  verifiedIds: Set<string>;
  reviewerName?: string;
  onBack: () => void;
  onOpenPlace: (place: Place) => void;
  onShowMap: (place: Place) => void;
  onToggleSavePlace: (place: Place) => void;
  onToggleSaveProduct: (product: TrendingProduct) => void;
  onSubmit: () => void;
};

function productHaystack(product: TrendingProduct) {
  return [product.name, product.brand, product.category, product.fatOil, product.sweetener, product.ingredients, product.notes, product.organicStatus, product.price, product.priceNote]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function organicBadge(status?: string) {
  if (status === "USDA Organic" || status === "Organic Ingredients") return status;
  return "";
}

function isCatalogProduct(product: TrendingProduct) {
  return product.source === "catalog" || /^Trending #/.test(product.verificationBadge);
}

function categoryLabel(category: string) {
  return CATEGORY_SHORT[category] || category;
}

function formatReviewDate(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return date.toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
}

function StarRating({ value, size = "md" }: { value: number; size?: "sm" | "md" | "lg" }) {
  const pct = Math.max(0, Math.min(100, (value / 5) * 100));
  return (
    <span className={`star-rating star-rating-${size}`} aria-label={`${value.toFixed(1)} out of 5 stars`}>
      <span className="star-rating-base" aria-hidden="true">
        ★★★★★
      </span>
      <span className="star-rating-fill" style={{ width: `${pct}%` }} aria-hidden="true">
        ★★★★★
      </span>
    </span>
  );
}

function ProductRatingRow({ summary }: { summary?: ProductReviewSummary | null }) {
  if (!summary || summary.count < 1) {
    return <p className="product-rating-empty">Be first to review</p>;
  }
  return (
    <p className="product-rating-row">
      <StarRating value={summary.average} size="sm" />
      <span>
        {summary.average.toFixed(1)} ({summary.count})
      </span>
    </p>
  );
}

function ProductReviewsPanel({
  productId,
  reviewerName,
  onSummaryChange,
}: {
  productId: string;
  reviewerName?: string;
  onSummaryChange: (productId: string, summary: ProductReviewSummary | null) => void;
}) {
  const defaultName = reviewerName?.trim() || "RFV Member";
  const [open, setOpen] = useState(false);
  const [reviews, setReviews] = useState<ProductReview[]>(() => listLocalReviews(productId));
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [author, setAuthor] = useState(defaultName);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const summary = useMemo(() => {
    const average = averageRating(reviews);
    return average == null ? null : { average, count: reviews.length };
  }, [reviews]);

  useEffect(() => {
    setAuthor(defaultName);
  }, [defaultName]);

  useEffect(() => {
    let cancelled = false;
    const local = listLocalReviews(productId);
    setReviews(local);
    onSummaryChange(productId, summarizeLocalReviews(productId));
    fetchProductReviews(productId)
      .then((data) => {
        if (cancelled) return;
        const merged = mergeLocalReviews(productId, data.reviews || []);
        setReviews(merged);
        onSummaryChange(productId, summarizeLocalReviews(productId));
      })
      .catch(() => {
        if (!cancelled) setReviews(listLocalReviews(productId));
      });
    return () => {
      cancelled = true;
    };
  }, [productId, onSummaryChange]);

  async function submitReview() {
    setSaving(true);
    setError("");
    try {
      const saved = saveLocalReview({
        productId,
        rating,
        comment,
        author: author.trim() || defaultName,
      });
      const next = listLocalReviews(productId);
      setReviews(next);
      onSummaryChange(productId, summarizeLocalReviews(productId));
      setComment("");
      try {
        const remote = await postProductReview(productId, {
          id: saved.id,
          rating: saved.rating,
          comment: saved.comment,
          author: saved.author,
        });
        const merged = mergeLocalReviews(productId, remote.reviews || [remote.review]);
        setReviews(merged);
        onSummaryChange(productId, summarizeLocalReviews(productId));
      } catch {
        // Local storage already has the review when the API is unavailable.
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that review.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <details className="product-reviews" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>
        <span>Reviews & Comments</span>
        <small>{summary ? `${summary.average.toFixed(1)} ★ (${summary.count})` : "No reviews yet — be the first"}</small>
      </summary>
      <div className="product-reviews-body">
        <div className="rating-picker">
          <div className="rating-picker-readout">
            <StarRating value={rating} size="lg" />
            <strong>{rating.toFixed(1)} / 5.0</strong>
          </div>
          <div className="rating-picker-controls">
            <button type="button" className="btn btn-ghost rating-nudge" onClick={() => setRating((current) => clampRating(current - 0.1))} disabled={rating <= 1}>
              −0.1
            </button>
            <input
              type="range"
              min={1}
              max={5}
              step={0.1}
              value={rating}
              aria-label="Star rating from 1.0 to 5.0"
              onChange={(event) => setRating(clampRating(Number(event.target.value)))}
            />
            <button type="button" className="btn btn-ghost rating-nudge" onClick={() => setRating((current) => clampRating(current + 0.1))} disabled={rating >= 5}>
              +0.1
            </button>
          </div>
        </div>
        <label className="product-review-field">
          Your name
          <input value={author} onChange={(event) => setAuthor(event.target.value)} placeholder="RFV Member" maxLength={60} />
        </label>
        <label className="product-review-field">
          Comment
          <textarea
            value={comment}
            onChange={(event) => setComment(event.target.value)}
            placeholder="Share how it tasted, ingredients, where you found it..."
            rows={3}
            maxLength={800}
          />
        </label>
        {error && <p className="form-error">{error}</p>}
        <button type="button" className="btn btn-primary" onClick={() => void submitReview()} disabled={saving}>
          {saving ? "Posting…" : "Post Review"}
        </button>
        <div className="product-review-list">
          {reviews.length === 0 ? (
            <p className="fine-print">No reviews yet — be the first</p>
          ) : (
            reviews.map((review) => (
              <article key={review.id} className="product-review-card">
                <div className="product-review-meta">
                  <strong>{review.author}</strong>
                  <span>{review.rating.toFixed(1)} ★</span>
                  <small>{formatReviewDate(review.createdAt)}</small>
                </div>
                <p>{review.comment}</p>
              </article>
            ))
          )}
        </div>
      </div>
    </details>
  );
}

function ProductDetailSheet({
  product,
  saved,
  reviewerName,
  onClose,
  onToggleSave,
  onSummaryChange,
}: {
  product: TrendingProduct;
  saved: boolean;
  reviewerName?: string;
  onClose: () => void;
  onToggleSave: () => void;
  onSummaryChange: (productId: string, summary: ProductReviewSummary | null) => void;
}) {
  const badge = organicBadge(product.organicStatus);
  const price = productPriceLabel(product.price);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <>
      <button type="button" className="product-detail-backdrop" aria-label="Close product details" onClick={onClose} />
      <section
        className="product-detail-sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="product-detail-title"
        onTouchStart={(event) => {
          touchStartY.current = event.changedTouches[0]?.clientY ?? null;
        }}
        onTouchEnd={(event) => {
          const start = touchStartY.current;
          const end = event.changedTouches[0]?.clientY;
          touchStartY.current = null;
          if (start != null && end != null && end - start > 90 && (event.currentTarget.querySelector(".product-detail-scroll")?.scrollTop || 0) <= 0) {
            onClose();
          }
        }}
      >
        <div className="product-detail-handle" aria-hidden="true" />
        <button type="button" className="icon-btn product-detail-close" aria-label="Close details" onClick={onClose}>
          ×
        </button>
        <div className="product-detail-scroll">
          <ProductPhoto product={product} large />
          <p className="product-detail-brand">{product.brand}</p>
          <h2 id="product-detail-title">{product.name}</h2>
          <div className="product-detail-pills">
            <span className="badge badge-rank">{product.rank ? `#${product.rank} Trending` : product.verificationBadge}</span>
            <span className="badge">{product.category}</span>
          </div>
          <div className="product-detail-pills">
            {isCatalogProduct(product) && <span className="badge badge-status">Seed-Oil-Free</span>}
            {isCatalogProduct(product) && <span className="badge badge-status">Refined-Sugar-Free</span>}
            {badge && <span className={`badge ${badge === "USDA Organic" ? "badge-usda" : "badge-organic-ingredients"}`}>{badge}</span>}
          </div>
          <div className="product-detail-facts">
            <p>
              <strong>Fats or oils:</strong> {product.fatOil}
            </p>
            {product.sweetener && (
              <p>
                <strong>Sweetener:</strong> {product.sweetener}
              </p>
            )}
          </div>
          <ProductIngredients product={product} full />
          {product.notes && (
            <div className="product-detail-notes">
              <strong>Why it’s trending</strong>
              <p>{product.notes}</p>
            </div>
          )}
          {!product.sample && product.verificationNote && <p className="product-notes">{product.verificationNote}</p>}
          <ProductReviewsPanel productId={product.id} reviewerName={reviewerName} onSummaryChange={onSummaryChange} />
          <div className="product-detail-actions">
            {price && (
              <div className="product-detail-price">
                <ProductPrice price={product.price} />
                {product.priceNote && <small>{product.priceNote}</small>}
              </div>
            )}
            <ProductWebsiteLink product={product} label="Visit Brand Website ↗" />
            <button type="button" className={`btn btn-save ${saved ? "is-saved" : ""}`} onClick={onToggleSave}>
              {saved ? "Saved" : "Save"}
            </button>
          </div>
        </div>
      </section>
    </>
  );
}

export function NewTrendingScreen({
  initialFilter = "all",
  savedIds,
  verifiedIds,
  reviewerName,
  onBack,
  onOpenPlace,
  onShowMap,
  onToggleSavePlace,
  onToggleSaveProduct,
  onSubmit,
}: Props) {
  const screenRef = useRef<HTMLDivElement>(null);
  const [filter, setFilter] = useState<FilterId>(initialFilter);
  const [products, setProducts] = useState<TrendingProduct[]>([]);
  const [spots, setSpots] = useState<Place[]>([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [organic, setOrganic] = useState<(typeof ORGANIC_FILTERS)[number]["id"]>("All");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [reviewSummaries, setReviewSummaries] = useState<Record<string, ProductReviewSummary>>(() => summarizeAllLocalReviews());

  useEffect(() => {
    setFilter(initialFilter);
  }, [initialFilter]);

  useEffect(() => {
    let cancelled = false;
    fetchTrending(filter)
      .then((data) => {
        if (cancelled) return;
        setProducts(data.products);
        setSpots(data.spots);
        setError("");
      })
      .catch(() => {
        if (!cancelled) setError("Could not load New & Trending.");
      });
    return () => {
      cancelled = true;
    };
  }, [filter]);

  useEffect(() => {
    let cancelled = false;
    setReviewSummaries(summarizeAllLocalReviews());
    fetchProductReviewSummaries()
      .then((data) => {
        if (cancelled) return;
        const local = summarizeAllLocalReviews();
        const remote = data.summaries || {};
        const merged = { ...local };
        for (const [productId, summary] of Object.entries(remote)) {
          if (!merged[productId] || summary.count >= merged[productId].count) merged[productId] = summary;
        }
        setReviewSummaries(merged);
      })
      .catch(() => {
        if (!cancelled) setReviewSummaries(summarizeAllLocalReviews());
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const categories = useMemo(
    () => ["All", ...[...new Set(products.map((product) => product.category).filter(Boolean))].sort()],
    [products],
  );

  const visibleProducts = useMemo(() => {
    const needle = query.trim().toLowerCase();
    return products.filter((product) => {
      if (category !== "All" && product.category !== category) return false;
      if (organic !== "All" && product.organicStatus !== organic) return false;
      if (needle && !productHaystack(product).includes(needle)) return false;
      return true;
    });
  }, [products, query, category, organic]);

  const selectedProduct = visibleProducts.find((product) => product.id === selectedId) || products.find((product) => product.id === selectedId) || null;
  const showProducts = filter !== "restaurants" && filter !== "farms" && filter !== "groceries";

  useEffect(() => {
    const screen = screenRef.current;
    if (!screen) return;
    screen.style.overflow = selectedProduct ? "hidden" : "";
    return () => {
      screen.style.overflow = "";
    };
  }, [selectedProduct]);

  const updateSummary = useCallback((productId: string, summary: ProductReviewSummary | null) => {
    setReviewSummaries((current) => {
      const next = { ...current };
      if (summary && summary.count > 0) next[productId] = summary;
      else delete next[productId];
      return next;
    });
  }, []);

  return (
    <div className="trending-screen" ref={screenRef}>
      <div className="trending-head">
        <button type="button" className="btn btn-ghost trending-back" onClick={onBack}>
          Back
        </button>
        <button type="button" className="text-btn trending-submit" onClick={onSubmit}>
          Submit
        </button>
      </div>
      <p className="brand-kicker">Fresh finds</p>
      <h1>New & Trending</h1>
      <p className="trending-lede">Verified seed-oil-free foods. Tap a product for ingredients, notes, and the brand site.</p>

      {showProducts && (
        <label className="trending-search">
          <span className="sr-only">Search products</span>
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="Search products"
            autoComplete="off"
          />
        </label>
      )}

      <div className="trending-filters" role="tablist" aria-label="New and Trending filters">
        {FILTERS.map((item) => (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={filter === item.id}
            className={`category-chip ${filter === item.id ? "is-active" : ""}`}
            onClick={() => setFilter(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && <p className="form-error">{error}</p>}

      {showProducts && (
        <section className="trending-section">
          <div className="product-pill-row" role="tablist" aria-label="Product categories">
            {categories.map((item) => (
              <button
                key={item}
                type="button"
                role="tab"
                aria-selected={category === item}
                className={`category-chip ${category === item ? "is-active" : ""}`}
                onClick={() => setCategory(item)}
              >
                {item === "All" ? "All" : categoryLabel(item)}
              </button>
            ))}
          </div>
          <div className="product-pill-row" role="tablist" aria-label="Organic status">
            {ORGANIC_FILTERS.map((item) => (
              <button
                key={item.id}
                type="button"
                role="tab"
                aria-selected={organic === item.id}
                className={`category-chip ${organic === item.id ? "is-active" : ""}`}
                onClick={() => setOrganic(item.id)}
              >
                {item.label}
              </button>
            ))}
          </div>
          <p className="product-count">{visibleProducts.length} products</p>
          <div className="product-grid">
            {visibleProducts.map((product) => {
              const saved = savedIds.has(product.id);
              const price = productPriceLabel(product.price);
              return (
                <article key={product.id} className="product-tile">
                  <button type="button" className="product-tile-open" onClick={() => setSelectedId(product.id)}>
                    <ProductPhoto product={product} compact />
                    {price && <ProductPrice price={product.price} />}
                    {price && product.priceNote && <p className="product-price-note">{product.priceNote}</p>}
                    <h3>{product.name}</h3>
                    <ProductRatingRow summary={reviewSummaries[product.id]} />
                    <p className="product-tile-brand">{product.brand}</p>
                  </button>
                  <span className="product-rank-pill">{product.rank ? `#${product.rank}` : "New"}</span>
                  <button
                    type="button"
                    className={`product-heart ${saved ? "is-saved" : ""}`}
                    aria-label={saved ? `Remove ${product.name} from saved` : `Save ${product.name}`}
                    aria-pressed={saved}
                    onClick={(event) => {
                      event.stopPropagation();
                      onToggleSaveProduct(product);
                    }}
                  >
                    {saved ? "♥" : "♡"}
                  </button>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {filter !== "snacks" && (
        <section className="trending-section">
          <h2>New & Trending Spots</h2>
          <div className="trending-spot-list">
            {spots.map((place) => {
              const marked = markVerified(place, verifiedIds);
              return (
                <article key={place.id} className="trending-spot">
                  <button type="button" className="trending-spot-main" onClick={() => onOpenPlace(marked)}>
                    <PlaceIcon kind={placeIconKind(marked)} size={28} />
                    <span>
                      <strong>{marked.name}</strong>
                      <small>
                        {[marked.venueType === "Bakery" || marked.categories.includes("bakery") ? "Bakery" : "", marked.city, marked.region, marked.country]
                          .filter(Boolean)
                          .join(", ")}
                      </small>
                      <small>
                        {marked.rfvVerified ? "RFV Verified" : marked.source === "community" ? "Community submitted" : marked.featured ? "Featured listing" : "Directory listing"}
                        {formatEvidenceDate(marked.lastVerified) ? ` · ${formatEvidenceDate(marked.lastVerified)}` : ""}
                        {` · ${evidenceLevel(marked)}`}
                      </small>
                    </span>
                  </button>
                  <div className="scan-actions">
                    <button type="button" className="btn btn-secondary" onClick={() => onShowMap(marked)}>
                      Show on Map
                    </button>
                    <button type="button" className={`btn btn-save ${savedIds.has(marked.id) ? "is-saved" : ""}`} onClick={() => onToggleSavePlace(marked)}>
                      {savedIds.has(marked.id) ? "Saved" : "Save"}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </section>
      )}

      {selectedProduct && (
        <ProductDetailSheet
          product={selectedProduct}
          saved={savedIds.has(selectedProduct.id)}
          reviewerName={reviewerName}
          onClose={() => setSelectedId(null)}
          onToggleSave={() => onToggleSaveProduct(selectedProduct)}
          onSummaryChange={updateSummary}
        />
      )}
    </div>
  );
}
