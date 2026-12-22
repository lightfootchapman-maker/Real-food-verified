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
import { ModalPortal } from "./ModalPortal";
import { UgcActions, useModerationTick } from "./ContentModeration";
import { ProductIngredients, ProductPhoto, ProductPriceLine, ProductWebsiteLink } from "./ProductPhoto";
import { Beef, Bookmark, Candy, CookingPot, Cookie, CupSoda, Droplets, IceCream, Milk, Pill, Wheat, type LucideIcon } from "lucide-react";
import { placeIconKind } from "../categories";
import { formatEvidenceDate, verificationPill } from "../evidence";
import { PlaceIcon } from "../icons";
import type { Place } from "../types";
import { markVerified } from "../verifiedStore";

const PRODUCT_PAGE_SIZE = 48;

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
  "Supplements & Superfoods": "Supplements",
};

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  "Beverages & Functional Drinks": CupSoda,
  "Breakfast & Granola": Wheat,
  "Chips, Crackers & Crunchy Snacks": Cookie,
  "Chocolate, Bars & Sweet Treats": Candy,
  "Condiments, Sauces & Dressings": Droplets,
  "Dairy, Yogurt & Cultured Foods": Milk,
  "Frozen & Ice Cream": IceCream,
  "Meat Sticks, Jerky & Protein Snacks": Beef,
  "Pantry, Oils & Baking": CookingPot,
  "Supplements & Superfoods": Pill,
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

function CategoryGlyph({ category }: { category: string }) {
  const Icon = CATEGORY_ICONS[category];
  if (!Icon) return null;
  return <Icon size={16} strokeWidth={2.25} aria-hidden="true" />;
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
  const moderationTick = useModerationTick();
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
  }, [productId, onSummaryChange, moderationTick]);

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
                <UgcActions
                  kind="product-review"
                  contentId={review.id}
                  author={review.author}
                  label="review"
                  ownContent={Boolean(reviewerName && review.author === reviewerName)}
                />
              </article>
            ))
          )}
        </div>
      </div>
    </details>
  );
}

const SEED_OIL = /\b(canola|soybean|soya|sunflower|safflower|cottonseed|grapeseed|grape seed|rice bran|vegetable oil|corn oil)\b/i;
const REFINED_SUGAR = /\b(cane sugar|brown sugar|high[- ]fructose|corn syrup|dextrose|sucrose|refined sugar)\b/i;

function productFlags(product: TrendingProduct) {
  const text = [product.ingredients, product.fatOil, product.sweetener]
    .filter(Boolean)
    .join(" ")
    .replace(/\bsunflower lecithin\b/gi, " ");
  const flags: string[] = [];
  if (SEED_OIL.test(text)) flags.push("Contains a listed seed oil");
  if (REFINED_SUGAR.test(text)) flags.push("Contains refined sugar");
  return flags;
}

function productPrefIndicators(product: TrendingProduct) {
  const indicators: string[] = [];
  if (isCatalogProduct(product)) indicators.push("Seed-oil-free");
  if (isCatalogProduct(product)) indicators.push("Sugar-free");
  if (product.organicStatus === "USDA Organic" || product.organicStatus === "Organic Ingredients") {
    indicators.push(product.organicStatus);
  }
  return indicators;
}

function ProductDetailSheet({
  product,
  saved,
  reviewerName,
  catalog,
  onClose,
  onToggleSave,
  onOpenAlternative,
  onSummaryChange,
}: {
  product: TrendingProduct;
  saved: boolean;
  reviewerName?: string;
  catalog: TrendingProduct[];
  onClose: () => void;
  onToggleSave: () => void;
  onOpenAlternative: (productId: string) => void;
  onSummaryChange: (productId: string, summary: ProductReviewSummary | null) => void;
}) {
  const badge = organicBadge(product.organicStatus);
  const touchStartY = useRef<number | null>(null);
  const [reportOpen, setReportOpen] = useState(false);
  const [reportNote, setReportNote] = useState("");
  const [reportStatus, setReportStatus] = useState("");
  const flags = productFlags(product);
  const alternatives = catalog
    .filter((item) => item.id !== product.id && item.category === product.category)
    .slice(0, 4);
  const updated = formatReviewDate(product.createdAt || "");

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  return (
    <ModalPortal>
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
          <section className="product-detail-block">
            <h3>Food preference compatibility</h3>
            <p>{productPrefIndicators(product).join(" · ") || "Preference match is unknown until ingredients are listed."}</p>
          </section>
          <section className="product-detail-block">
            <h3>Organic certification</h3>
            <p>{product.organicStatus || "Unknown / unavailable"}</p>
          </section>
          <section className="product-detail-block">
            <h3>Seed oil status</h3>
            <p>{isCatalogProduct(product) ? "Listed as seed-oil-free in the verified trending catalog." : "Unknown / unavailable"}</p>
          </section>
          <section className="product-detail-block">
            <h3>Flagged ingredients</h3>
            <p>{product.ingredients ? (flags.length ? flags.join(" · ") : "No listed seed oils or refined sugars were found in the available ingredient text.") : "Unknown / unavailable"}</p>
          </section>
          <ProductIngredients product={product} full />
          {!product.ingredients && <p className="fine-print">Ingredient list: Unknown / unavailable. This page does not invent ingredients.</p>}
          {product.notes && (
            <div className="product-detail-notes">
              <strong>Why it’s trending</strong>
              <p>{product.notes}</p>
            </div>
          )}
          {!product.sample && product.verificationNote && <p className="product-notes">{product.verificationNote}</p>}
          {alternatives.length > 0 && (
            <section className="product-detail-block">
              <h3>Recommended alternatives</h3>
              <div className="product-alt-list">
                {alternatives.map((item) => (
                  <button key={item.id} type="button" className="product-alt" onClick={() => onOpenAlternative(item.id)}>
                    <strong>{item.name}</strong>
                    <small>{item.brand}</small>
                  </button>
                ))}
              </div>
            </section>
          )}
          <section className="product-detail-block">
            <h3>Information source & last updated</h3>
            <p>
              {product.verificationNote || "Verified trending catalog listing."}
              {updated ? ` · Last updated ${updated}` : " · Last updated date unavailable"}
            </p>
            {product.priceSourceUrl ? (
              <a href={product.priceSourceUrl} target="_blank" rel="noreferrer">
                Price source
              </a>
            ) : null}
          </section>
          <ProductReviewsPanel productId={product.id} reviewerName={reviewerName} onSummaryChange={onSummaryChange} />
          <div className="product-detail-actions">
            <div className="product-detail-price">
              <ProductPriceLine price={product.price} priceNote={product.priceNote} />
            </div>
            <ProductWebsiteLink product={product} label="Visit Brand Website ↗" />
            <button type="button" className={`btn btn-save ${saved ? "is-saved" : ""}`} onClick={onToggleSave}>
              {saved ? "Saved" : "Save"}
            </button>
            <button type="button" className="btn btn-secondary" onClick={() => setReportOpen((open) => !open)}>
              Report incorrect information
            </button>
          </div>
          {reportOpen && (
            <form
              className="product-report-form"
              onSubmit={(event) => {
                event.preventDefault();
                const note = reportNote.trim();
                if (note.length < 8) {
                  setReportStatus("Please describe what looks incorrect.");
                  return;
                }
                const key = "rfv-product-corrections";
                const current = JSON.parse(localStorage.getItem(key) || "[]") as unknown[];
                localStorage.setItem(
                  key,
                  JSON.stringify([{ productId: product.id, note, createdAt: new Date().toISOString() }, ...current].slice(0, 80)),
                );
                setReportNote("");
                setReportOpen(false);
                setReportStatus("Thanks. Your report was saved for review.");
              }}
            >
              <textarea
                value={reportNote}
                onChange={(event) => setReportNote(event.target.value)}
                rows={3}
                placeholder="What is incorrect about this product listing?"
              />
              <button type="submit" className="btn btn-secondary">
                Send report
              </button>
            </form>
          )}
          {reportStatus && <p className="fine-print">{reportStatus}</p>}
        </div>
      </section>
    </ModalPortal>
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
  const [visibleCount, setVisibleCount] = useState(PRODUCT_PAGE_SIZE);
  const loadMoreRef = useRef<HTMLDivElement>(null);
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
  const renderedProducts = visibleProducts.slice(0, visibleCount);
  const hasMoreProducts = renderedProducts.length < visibleProducts.length;

  useEffect(() => {
    setVisibleCount(PRODUCT_PAGE_SIZE);
    screenRef.current?.scrollTo({ top: 0 });
  }, [query, category, organic, filter]);

  useEffect(() => {
    const node = loadMoreRef.current;
    const root = screenRef.current;
    if (!node || !root || !hasMoreProducts) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setVisibleCount((count) => Math.min(count + PRODUCT_PAGE_SIZE, visibleProducts.length));
        }
      },
      { root, rootMargin: "480px 0px" },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [hasMoreProducts, visibleProducts.length, visibleCount]);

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
      <h1>Products</h1>
      <p className="trending-lede">Verified foods from the trending catalog. Tap a product for ingredients, notes, and the brand site.</p>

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
                {item === "All" ? (
                  "All"
                ) : (
                  <>
                    <CategoryGlyph category={item} />
                    {categoryLabel(item)}
                  </>
                )}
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
          <p className="product-count">
            {visibleProducts.length.toLocaleString("en-US")} {visibleProducts.length === 1 ? "product" : "products"}
          </p>
          <div className="product-grid">
            {renderedProducts.map((product) => {
              const saved = savedIds.has(product.id);
              const indicators = productPrefIndicators(product);
              return (
                <article key={product.id} className="product-tile">
                  <button type="button" className="product-tile-open" onClick={() => setSelectedId(product.id)}>
                    <ProductPhoto product={product} compact />
                    <p className="product-tile-brand">{product.brand}</p>
                    <h3>{product.name}</h3>
                    <ProductPriceLine price={product.price} priceNote={product.priceNote} />
                    {indicators.length > 0 && (
                      <p className="product-pref-row">
                        {indicators.map((item) => (
                          <span key={item}>{item}</span>
                        ))}
                      </p>
                    )}
                    <ProductRatingRow summary={reviewSummaries[product.id]} />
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
                    <Bookmark size={16} aria-hidden="true" />
                  </button>
                </article>
              );
            })}
            {products.length === 0 && !error && (
              <div className="product-grid" aria-hidden="true">
                {Array.from({ length: 4 }).map((_, index) => (
                  <div key={index} className="product-tile is-skeleton" />
                ))}
              </div>
            )}
          </div>
          {hasMoreProducts && (
            <div className="product-show-more">
              <div ref={loadMoreRef} className="product-load-sentinel" aria-hidden="true" />
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setVisibleCount((count) => Math.min(count + PRODUCT_PAGE_SIZE, visibleProducts.length))}
              >
                Show more
              </button>
            </div>
          )}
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
                    <PlaceIcon kind={placeIconKind(marked)} size={30} />
                    <span>
                      <strong>{marked.name}</strong>
                      <small>
                        {[marked.venueType === "Bakery" || marked.categories.includes("bakery") ? "Bakery" : "", marked.city, marked.region, marked.country]
                          .filter(Boolean)
                          .join(", ")}
                      </small>
                      <small>
                        {verificationPill(marked)}
                        {formatEvidenceDate(marked.lastVerified) ? ` · ${formatEvidenceDate(marked.lastVerified)}` : ""}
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
          catalog={products}
          onToggleSave={() => onToggleSaveProduct(selectedProduct)}
          onOpenAlternative={setSelectedId}
          onSummaryChange={updateSummary}
        />
      )}
    </div>
  );
}
