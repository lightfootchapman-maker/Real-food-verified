import { useEffect, useState } from "react";
import { fetchTrending, type TrendingProduct } from "../api";
import { placeIconKind } from "../categories";
import { evidenceLevel, formatEvidenceDate } from "../evidence";
import { PlaceIcon } from "../icons";
import type { Place } from "../types";

const FILTERS = [
  { id: "all", label: "All" },
  { id: "snacks", label: "Snacks & Grocery Items" },
  { id: "restaurants", label: "Restaurants" },
  { id: "farms", label: "Farms & Raw Dairy" },
  { id: "groceries", label: "Organic Groceries" },
] as const;

type FilterId = (typeof FILTERS)[number]["id"];

type Props = {
  initialFilter?: FilterId;
  savedIds: Set<string>;
  onBack: () => void;
  onOpenPlace: (place: Place) => void;
  onShowMap: (place: Place) => void;
  onToggleSavePlace: (place: Place) => void;
  onToggleSaveProduct: (product: TrendingProduct) => void;
  onSubmit: () => void;
};

export function NewTrendingScreen({
  initialFilter = "all",
  savedIds,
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

  return (
    <div className="trending-screen">
      <button type="button" className="btn btn-ghost" onClick={onBack}>
        Back to Discover
      </button>
      <p className="brand-kicker">Fresh finds</p>
      <h1>New & Trending</h1>
      <p>Seed-oil-conscious snacks, newly added spots, and community submissions. Sample starter items are labeled and are not official certifications.</p>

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

      {filter !== "restaurants" && filter !== "farms" && filter !== "groceries" && (
        <section className="trending-section">
          <h2>Trending Seed Oil-Free Products & Snacks</h2>
          <div className="product-grid">
            {products.map((product) => (
              <article key={product.id} className="product-card">
                <p className="eyebrow">{product.category}</p>
                <h3>{product.name}</h3>
                <p>{product.brand}</p>
                <p>
                  <strong>Fat or oil:</strong> {product.fatOil}
                </p>
                <span className="badge badge-verify">{product.verificationBadge}</span>
                {(product.sample || product.notes) && <p className="fine-print">{product.notes}</p>}
                {!product.sample && product.verificationNote && <p className="fine-print">{product.verificationNote}</p>}
                <button type="button" className={`btn btn-save ${savedIds.has(product.id) ? "is-saved" : ""}`} onClick={() => onToggleSaveProduct(product)}>
                  {savedIds.has(product.id) ? "Saved" : "Save"}
                </button>
              </article>
            ))}
          </div>
        </section>
      )}

      {filter !== "snacks" && (
        <section className="trending-section">
          <h2>New & Trending Spots</h2>
          <div className="trending-spot-list">
            {spots.map((place) => (
              <article key={place.id} className="trending-spot">
                <button type="button" className="trending-spot-main" onClick={() => onOpenPlace(place)}>
                  <PlaceIcon kind={placeIconKind(place)} size={28} />
                  <span>
                    <strong>{place.name}</strong>
                    <small>
                      {[place.venueType === "Bakery" || place.categories.includes("bakery") ? "Bakery" : "", place.city, place.region, place.country]
                        .filter(Boolean)
                        .join(", ")}
                    </small>
                    <small>
                      {place.source === "community" ? "Community submitted" : place.featured ? "Featured listing" : "Directory listing"}
                      {formatEvidenceDate(place.lastVerified) ? ` · ${formatEvidenceDate(place.lastVerified)}` : ""}
                      {` · ${evidenceLevel(place)}`}
                    </small>
                  </span>
                </button>
                <div className="scan-actions">
                  <button type="button" className="btn btn-secondary" onClick={() => onShowMap(place)}>
                    Show on Map
                  </button>
                  <button type="button" className={`btn btn-save ${savedIds.has(place.id) ? "is-saved" : ""}`} onClick={() => onToggleSavePlace(place)}>
                    {savedIds.has(place.id) ? "Saved" : "Save"}
                  </button>
                </div>
              </article>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
