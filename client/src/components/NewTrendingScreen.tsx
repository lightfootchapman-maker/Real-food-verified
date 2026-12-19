import { useEffect, useMemo, useState } from "react";
import { fetchTrending, type TrendingProduct } from "../api";
import { ProductIngredients, ProductPhoto, ProductWebsiteLink } from "./ProductPhoto";
import { placeIconKind } from "../categories";
import { evidenceLevel, formatEvidenceDate } from "../evidence";
import { PlaceIcon } from "../icons";
import type { Place } from "../types";
import { markVerified } from "../verifiedStore";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "snacks", label: "Snacks & Grocery Items" },
  { id: "restaurants", label: "Restaurants" },
  { id: "farms", label: "Farms & Raw Dairy" },
  { id: "groceries", label: "Organic Groceries" },
] as const;

const ORGANIC_FILTERS = ["All", "USDA Organic", "Organic Ingredients"] as const;

type FilterId = (typeof FILTERS)[number]["id"];

type Props = {
  initialFilter?: FilterId;
  savedIds: Set<string>;
  verifiedIds: Set<string>;
  onBack: () => void;
  onOpenPlace: (place: Place) => void;
  onShowMap: (place: Place) => void;
  onToggleSavePlace: (place: Place) => void;
  onToggleSaveProduct: (product: TrendingProduct) => void;
  onSubmit: () => void;
};

function productHaystack(product: TrendingProduct) {
  return [product.name, product.brand, product.category, product.fatOil, product.sweetener, product.ingredients, product.notes, product.organicStatus]
    .filter(Boolean)
    .join(" ")
    .toLowerCase();
}

export function organicBadge(status?: string) {
  if (status === "USDA Organic" || status === "Organic Ingredients") return status;
  return "";
}

export function NewTrendingScreen({
  initialFilter = "all",
  savedIds,
  verifiedIds,
  onBack,
  onOpenPlace,
  onShowMap,
  onToggleSavePlace,
  onToggleSaveProduct,
  onSubmit,
}: Props) {
  const [filter, setFilter] = useState<FilterId>(initialFilter);
  const [products, setProducts] = useState<TrendingProduct[]>([]);
  const [spots, setSpots] = useState<Place[]>([]);
  const [error, setError] = useState("");
  const [query, setQuery] = useState("");
  const [category, setCategory] = useState("All");
  const [organic, setOrganic] = useState<(typeof ORGANIC_FILTERS)[number]>("All");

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

  const showProducts = filter !== "restaurants" && filter !== "farms" && filter !== "groceries";

  return (
    <div className="trending-screen">
      <button type="button" className="btn btn-ghost" onClick={onBack}>
        Back to Discover
      </button>
      <p className="brand-kicker">Fresh finds</p>
      <h1>New & Trending</h1>
      <p>Verified seed-oil-free and refined-sugar-free foods, newly added spots, and community submissions. Organic badges appear only when the listing states USDA Organic or organic ingredients.</p>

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

      <button type="button" className="btn btn-primary trending-submit" onClick={onSubmit}>
        Submit a Trending Item / Spot
      </button>

      {error && <p className="form-error">{error}</p>}

      {showProducts && (
        <section className="trending-section">
          <h2>Trending Seed Oil-Free Products & Snacks</h2>
          <div className="product-toolbar">
            <label>
              Search
              <input
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search name, brand, or ingredient"
                autoComplete="off"
              />
            </label>
            <label>
              Category
              <select value={category} onChange={(event) => setCategory(event.target.value)}>
                {categories.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
            <label>
              Organic status
              <select value={organic} onChange={(event) => setOrganic(event.target.value as (typeof ORGANIC_FILTERS)[number])}>
                {ORGANIC_FILTERS.map((item) => (
                  <option key={item}>{item}</option>
                ))}
              </select>
            </label>
          </div>
          <p className="product-count">{visibleProducts.length} products</p>
          <div className="product-grid">
            {visibleProducts.map((product) => {
              const badge = organicBadge(product.organicStatus);
              return (
                <article key={product.id} className="product-card">
                  <ProductPhoto product={product} />
                  <div className="product-card-badges">
                    <span className="badge badge-rank">{product.rank ? `#${product.rank} Trending` : product.verificationBadge}</span>
                    {badge && <span className={`badge ${badge === "USDA Organic" ? "badge-usda" : "badge-organic-ingredients"}`}>{badge}</span>}
                  </div>
                  <h3>{product.name}</h3>
                  <p className="product-brand">{product.brand}</p>
                  <p className="product-category">{product.category}</p>
                  <ProductIngredients product={product} />
                  {product.notes && <p className="product-notes">{product.notes}</p>}
                  {!product.sample && product.verificationNote && <p className="product-notes">{product.verificationNote}</p>}
                  <div className="product-card-actions">
                    <button type="button" className={`btn btn-save ${savedIds.has(product.id) ? "is-saved" : ""}`} onClick={() => onToggleSaveProduct(product)}>
                      {savedIds.has(product.id) ? "Saved" : "Save"}
                    </button>
                    <ProductWebsiteLink product={product} />
                  </div>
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
    </div>
  );
}
