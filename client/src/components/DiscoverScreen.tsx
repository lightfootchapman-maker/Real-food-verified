import { useEffect, useState, type FormEvent } from "react";
import { fetchHome, fetchTrending, formatDistance, type HomeSections, type TrendingProduct } from "../api";
import { placeIconKind, type IconKind } from "../categories";
import { PlaceIcon } from "../icons";
import { ProductIngredients, ProductPhoto, ProductWebsiteLink } from "./ProductPhoto";
import { evidenceLevel } from "../evidence";
import type { FoodPreferences } from "../preferences";
import type { CategoryId, Place } from "../types";
import { markVerified } from "../verifiedStore";
import { LogoSlot } from "./LogoSlot";

const CATEGORY_CARDS: { id: CategoryId; label: string; icon: IconKind; pref?: keyof FoodPreferences }[] = [
  { id: "seed_oil_free", label: "Seed Oil-Free Restaurants", icon: "plate-seed-oil", pref: "avoidSeedOils" },
  { id: "organic", label: "Organic Restaurants", icon: "plate-organic", pref: "organic" },
  { id: "raw_dairy", label: "Raw Milk", icon: "raw-milk", pref: "rawMilk" },
  { id: "grass_fed_beef", label: "Grass-Fed Beef", icon: "beef", pref: "grassFedBeef" },
  { id: "chicken", label: "Chicken & Eggs", icon: "chicken", pref: "chicken" },
  { id: "pork", label: "Pork", icon: "pork", pref: "pork" },
  { id: "corn_soy_free", label: "Corn & Soy Free", icon: "chicken" },
  { id: "farm", label: "Local Farms", icon: "beef", pref: "localFarms" },
  { id: "organic_grocery", label: "Grocery Stores", icon: "grocery" },
  { id: "farmers_market", label: "Farmers Markets", icon: "market" },
];

type Props = {
  locationLabel: string;
  origin: { lat: number; lon: number } | null;
  prefs: FoodPreferences;
  onSearch: (query: string) => void;
  onLocate: () => void;
  onOpenCategory: (category: CategoryId) => void;
  onOpenPlace: (place: Place) => void;
  onOpenTrending: (filter?: "all" | "snacks" | "restaurants" | "farms" | "groceries") => void;
  savedIds: Set<string>;
  verifiedIds: Set<string>;
  onToggleSaveProduct: (product: TrendingProduct) => void;
};

export function DiscoverScreen({
  locationLabel,
  origin,
  prefs,
  onSearch,
  onLocate,
  onOpenCategory,
  onOpenPlace,
  onOpenTrending,
  savedIds,
  verifiedIds,
  onToggleSaveProduct,
}: Props) {
  const [query, setQuery] = useState("");
  const [sections, setSections] = useState<HomeSections | null>(null);
  const [products, setProducts] = useState<TrendingProduct[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    fetchHome(origin?.lat, origin?.lon)
      .then((data) => {
        if (!cancelled) setSections(data);
      })
      .catch(() => {
        if (!cancelled) setError("Could not load nearby discoveries.");
      });
    fetchTrending("all")
      .then((data) => {
        if (!cancelled) setProducts(data.products.slice(0, 6));
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [origin?.lat, origin?.lon]);

  function submit(e: FormEvent) {
    e.preventDefault();
    if (query.trim()) onSearch(query.trim());
  }

  const rails: { title: string; places: Place[]; weight: number; seeAll?: "all" }[] = [
    { title: origin ? "Verified restaurants near you" : "Verified restaurants", places: sections?.restaurants || [], weight: prefs.avoidSeedOils || prefs.organic ? 2 : 1 },
    { title: "Local farms worth discovering", places: sections?.farms || [], weight: prefs.localFarms || prefs.regenerative ? 2 : 1 },
    { title: "Recently Verified", places: sections?.recent || [], weight: 1, seeAll: "all" },
    { title: "Featured ranches", places: sections?.ranches || [], weight: prefs.grassFedBeef ? 3 : 1 },
    { title: "Farm-to-table restaurants", places: sections?.farmToTable || [], weight: 1 },
    { title: "Real food available for delivery", places: sections?.delivery || [], weight: 1 },
  ];

  if (prefs.rawMilk) {
    rails.unshift({
      title: "Raw milk locations",
      places: (sections?.farms || []).filter((place) => place.categories.includes("raw_dairy")),
      weight: 4,
    });
  }
  rails.sort((a, b) => b.weight - a.weight);

  const cards = [...CATEGORY_CARDS].sort((a, b) => Number(Boolean(b.pref && prefs[b.pref])) - Number(Boolean(a.pref && prefs[a.pref])));

  return (
    <div className="discover-screen">
      <header className="discover-hero">
        <div className="discover-brand">
          <LogoSlot />
          <div>
            <p className="brand-kicker">Real Food. Real Transparency.</p>
            <h1>Real Food Verified</h1>
          </div>
        </div>
        <button type="button" className="location-pill" onClick={onLocate}>
          {locationLabel}
        </button>
      </header>

      <form className="discover-search" onSubmit={submit}>
        <label className="sr-only" htmlFor="discover-search">
          Find real food near you
        </label>
        <input
          id="discover-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find real food near you"
        />
        <button type="submit" className="btn btn-primary">
          Search
        </button>
      </form>

      <button type="button" className="trending-entry" onClick={() => onOpenTrending("all")}>
        <span>
          <p className="brand-kicker">Just in</p>
          <strong>New & Trending</strong>
          <small>Seed-oil-free snacks, newly added spots, and community finds</small>
        </span>
        <span className="btn btn-primary">Open</span>
      </button>

      <section className="category-cards" aria-label="Food categories">
        {cards.map((card) => (
          <button key={card.label} type="button" className="category-card" onClick={() => onOpenCategory(card.id)}>
            <PlaceIcon kind={card.icon} size={34} />
            <span>{card.label}</span>
          </button>
        ))}
      </section>

      {error && <p className="form-error">{error}</p>}
      {products.length > 0 && (
        <section className="discover-rail">
          <div className="rail-head">
            <h2>Popular Seed Oil-Free Products</h2>
            <button type="button" className="btn btn-ghost" onClick={() => onOpenTrending("snacks")}>
              See all
            </button>
          </div>
          <div className="discover-rail-track">
            {products.map((product) => (
              <article key={product.id} className="discover-card product-shelf-card">
                <ProductPhoto product={product} compact />
                <small className="product-rank">{product.rank ? `#${product.rank} Trending` : product.verificationBadge}</small>
                <strong>{product.name}</strong>
                <span>{product.brand}</span>
                <small>{product.category}</small>
                {(product.organicStatus === "USDA Organic" || product.organicStatus === "Organic Ingredients") && (
                  <small className={product.organicStatus === "USDA Organic" ? "product-organic-usda" : "product-organic-ingredients"}>
                    {product.organicStatus}
                  </small>
                )}
                <ProductIngredients product={product} />
                <button type="button" className={`btn btn-save ${savedIds.has(product.id) ? "is-saved" : ""}`} onClick={() => onToggleSaveProduct(product)}>
                  {savedIds.has(product.id) ? "Saved" : "Save"}
                </button>
                <ProductWebsiteLink product={product} />
              </article>
            ))}
          </div>
        </section>
      )}
      {rails.filter((rail) => rail.places.length > 0).map((rail) => (
        <section key={rail.title} className="discover-rail">
          <div className="rail-head">
            <h2>{rail.title}</h2>
            {rail.seeAll && (
              <button type="button" className="btn btn-ghost" onClick={() => onOpenTrending("all")}>
                See all
              </button>
            )}
          </div>
          <div className="discover-rail-track">
            {rail.places.map((place) => {
              const marked = markVerified(place, verifiedIds);
              return (
                <button key={`${rail.title}-${place.id}`} type="button" className="discover-card" onClick={() => onOpenPlace(marked)}>
                  <PlaceIcon kind={placeIconKind(marked)} size={28} />
                  <strong>{marked.name}</strong>
                  <span>{[marked.city, marked.region].filter(Boolean).join(", ") || marked.country}</span>
                  <small>
                    {marked.distanceKm != null ? `${formatDistance(marked.distanceKm)} · ` : ""}
                    {marked.rfvVerified ? "RFV Verified" : evidenceLevel(marked)}
                  </small>
                </button>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
