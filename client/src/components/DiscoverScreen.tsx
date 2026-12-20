import { useEffect, useMemo, useState, type FormEvent } from "react";
import { ChevronRight, MapPin, Search, User } from "lucide-react";
import { fetchFeed, fetchHome, fetchTrending, type HomeSections, type TrendingProduct } from "../api";
import { cityDistanceLine, foodStandardsSummary } from "../placeFormat";
import { verificationPill } from "../evidence";
import { ProductPhoto, ProductPriceLine } from "./ProductPhoto";
import type { FoodPreferences } from "../preferences";
import type { CategoryId, Place, RadiusMiles } from "../types";
import { markVerified } from "../verifiedStore";
import { PlaceIcon } from "../icons";
import type { IconKind } from "../categories";
import { LogoSlot } from "./LogoSlot";
import { ModalPortal } from "./ModalPortal";
import { VerificationBadge } from "./VerificationBadge";

const CATEGORY_CARDS: { id: CategoryId; label: string; pref?: keyof FoodPreferences; icon: IconKind }[] = [
  { id: "seed_oil_free", label: "Seed oil-free restaurants", pref: "avoidSeedOils", icon: "plate-seed-oil" },
  { id: "organic", label: "Organic restaurants", pref: "organic", icon: "plate-organic" },
  { id: "raw_dairy", label: "Raw milk", pref: "rawMilk", icon: "raw-milk" },
  { id: "grass_fed_beef", label: "Grass-fed & grass-finished beef", pref: "grassFedBeef", icon: "beef" },
  { id: "chicken", label: "Chicken & eggs", pref: "eggs", icon: "chicken" },
  { id: "pork", label: "Pork", pref: "pork", icon: "pork" },
  { id: "farm", label: "Local farms", pref: "localFarms", icon: "farm" },
  { id: "corn_soy_free", label: "Corn & soy free", pref: "cornSoyFree", icon: "corn-soy" },
  { id: "organic_grocery", label: "Grocery stores", icon: "grocery" },
  { id: "farmers_market", label: "Farmers markets", icon: "market" },
];

const RADIUS_OPTIONS: { id: RadiusMiles; label: string }[] = [
  { id: 5, label: "5 miles" },
  { id: 10, label: "10 miles" },
  { id: 25, label: "25 miles" },
  { id: 50, label: "50 miles" },
  { id: 100, label: "100 miles" },
  { id: 250, label: "250 miles" },
  { id: "nationwide", label: "Nationwide" },
];

type Props = {
  locationLabel: string;
  origin: { lat: number; lon: number } | null;
  prefs: FoodPreferences;
  radius: RadiusMiles;
  accountName?: string;
  onSearchCity: (query: string) => void;
  onLocate: () => void;
  onRadius: (radius: RadiusMiles) => void;
  onExploreNearMe: () => void;
  onOpenCategory: (category: CategoryId) => void;
  onOpenPlace: (place: Place) => void;
  onOpenTrending: (filter?: "all" | "snacks" | "restaurants" | "farms" | "groceries") => void;
  onOpenProfile: () => void;
  onSeeAllNearby: () => void;
  savedIds: Set<string>;
  verifiedIds: Set<string>;
  onToggleSaveProduct: (product: TrendingProduct) => void;
};

export function DiscoverScreen({
  locationLabel,
  origin,
  prefs,
  radius,
  accountName,
  onSearchCity,
  onLocate,
  onRadius,
  onExploreNearMe,
  onOpenCategory,
  onOpenPlace,
  onOpenTrending,
  onOpenProfile,
  onSeeAllNearby,
  verifiedIds,
}: Props) {
  const [query, setQuery] = useState("");
  const [cityQuery, setCityQuery] = useState("");
  const [sections, setSections] = useState<HomeSections | null>(null);
  const [products, setProducts] = useState<TrendingProduct[]>([]);
  const [allProducts, setAllProducts] = useState<TrendingProduct[]>([]);
  const [placeHits, setPlaceHits] = useState<Place[]>([]);
  const [error, setError] = useState("");
  const [locationOpen, setLocationOpen] = useState(false);
  const [searching, setSearching] = useState(false);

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
        if (!cancelled) {
          setAllProducts(data.products);
          setProducts(data.products.slice(0, 6));
        }
      })
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [origin?.lat, origin?.lon]);

  const productHits = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return allProducts.filter((product) => `${product.name} ${product.brand} ${product.category}`.toLowerCase().includes(q)).slice(0, 8);
  }, [allProducts, query]);

  async function submit(e: FormEvent) {
    e.preventDefault();
    const q = query.trim();
    if (!q) return;
    setSearching(true);
    try {
      const result = await fetchFeed({
        q,
        category: "all",
        includeMaybe: true,
        sort: origin ? "nearest" : "featured",
        lat: origin?.lat,
        lon: origin?.lon,
        page: 1,
        pageSize: 12,
      });
      setPlaceHits(result.places);
    } catch {
      setPlaceHits([]);
      setError("Could not search restaurants and farms.");
    } finally {
      setSearching(false);
    }
  }

  const verifiedRecent = (sections?.recent || []).map((place) => markVerified(place, verifiedIds)).filter((place) => {
    const pill = verificationPill(place);
    return pill === "RFV Verified" || pill === "Business Confirmed";
  });

  const nearby = [
    ...(sections?.restaurants || []),
    ...(sections?.farms || []),
  ]
    .map((place) => markVerified(place, verifiedIds))
    .filter((place, index, list) => list.findIndex((item) => item.id === place.id) === index)
    .slice(0, 8);

  const cards = [...CATEGORY_CARDS].sort((a, b) => Number(Boolean(b.pref && prefs[b.pref])) - Number(Boolean(a.pref && prefs[a.pref])));
  const showResults = Boolean(query.trim()) && (placeHits.length > 0 || productHits.length > 0 || searching);

  return (
    <div className="discover-screen">
      <header className="discover-topbar">
        <LogoSlot compact />
        <div>
          <p className="brand-kicker">REAL FOOD. REAL TRANSPARENCY.</p>
          <h1>Real Food Verified</h1>
        </div>
        <button type="button" className="profile-avatar" onClick={onOpenProfile} aria-label="Open profile">
          {accountName ? accountName.slice(0, 1).toUpperCase() : <User size={18} aria-hidden="true" />}
        </button>
      </header>

      <button type="button" className="location-row" onClick={() => setLocationOpen(true)}>
        <MapPin size={18} aria-hidden="true" />
        <span>{locationLabel}</span>
        <ChevronRight size={18} aria-hidden="true" />
      </button>

      <form className="discover-search" onSubmit={(event) => void submit(event)}>
        <Search size={18} aria-hidden="true" />
        <label className="sr-only" htmlFor="discover-search">
          Find restaurants, farms or products
        </label>
        <input
          id="discover-search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Find restaurants, farms or products"
        />
      </form>

      {showResults && (
        <section className="discover-results" aria-label="Search results">
          <div className="rail-head">
            <h2>Search results</h2>
            <button type="button" className="btn btn-ghost" onClick={() => { setQuery(""); setPlaceHits([]); }}>
              Clear
            </button>
          </div>
          {searching && <p className="fine-print">Searching restaurants, farms, and products…</p>}
          {placeHits.map((place) => {
            const marked = markVerified(place, verifiedIds);
            return (
              <button key={marked.id} type="button" className="search-hit" onClick={() => onOpenPlace(marked)}>
                <strong>{marked.name}</strong>
                <span>{cityDistanceLine(marked)}</span>
                <VerificationBadge place={marked} compact />
              </button>
            );
          })}
          {productHits.map((product) => (
            <button key={product.id} type="button" className="search-hit" onClick={() => onOpenTrending("snacks")}>
              <ProductPhoto product={product} compact />
              <strong>{product.name}</strong>
              <span>{product.brand}</span>
              <ProductPriceLine price={product.price} priceNote={product.priceNote} />
            </button>
          ))}
          {!searching && placeHits.length === 0 && productHits.length === 0 && (
            <p className="fine-print">No restaurants, farms, or products matched that search.</p>
          )}
        </section>
      )}

      <section className="hero-card">
        <p className="hero-eyebrow">EAT WITH CONFIDENCE</p>
        <h2>Real food starts here.</h2>
        <p>Discover food that meets your standards.</p>
        <button type="button" className="btn hero-cta" onClick={onExploreNearMe}>
          Explore near me
        </button>
      </section>

      <section className="discover-block">
        <div className="rail-head">
          <h2>Explore by category</h2>
        </div>
        <div className="category-cards" aria-label="Food categories">
          {cards.map((card) => (
            <button key={card.label} type="button" className="category-card" onClick={() => onOpenCategory(card.id)}>
              <PlaceIcon kind={card.icon} size={32} />
              <span>{card.label}</span>
            </button>
          ))}
        </div>
        {prefs.rawMilk && (
          <p className="safety-note">
            Raw milk notice: unpasteurized milk can contain harmful pathogens, even when it comes from a careful farm. Real Food Verified listing or testing information is not a guarantee of safety. Check local rules before buying or drinking raw milk.
          </p>
        )}
      </section>

      {error && <p className="form-error">{error}</p>}

      <section className="discover-block">
        <div className="rail-head">
          <h2>Discover near you</h2>
          <button type="button" className="btn btn-ghost" onClick={onSeeAllNearby}>
            See all
          </button>
        </div>
        <div className="near-grid">
          <button type="button" className="near-feature" onClick={() => onOpenTrending("all")}>
            <p className="brand-kicker">Just in</p>
            <strong>New & Trending Products</strong>
            <small>Verified snacks, drinks, and pantry staples</small>
          </button>
          <button type="button" className="near-feature" onClick={() => onOpenCategory("farm")}>
            <p className="brand-kicker">Local</p>
            <strong>Explore local farms</strong>
            <small>Raw dairy, grass-fed meat, and pasture-raised eggs</small>
          </button>
        </div>
        <div className="near-list">
          {nearby.map((place) => (
            <button key={place.id} type="button" className="near-card" onClick={() => onOpenPlace(place)}>
              <strong>{place.name}</strong>
              <span>{cityDistanceLine(place)}</span>
              <VerificationBadge place={place} compact />
              <em>{foodStandardsSummary(place)}</em>
            </button>
          ))}
        </div>
      </section>

      {products.length > 0 && (
        <section className="discover-rail">
          <div className="rail-head">
            <h2>New & Trending Products</h2>
            <button type="button" className="btn btn-ghost" onClick={() => onOpenTrending("snacks")}>
              See all
            </button>
          </div>
          <div className="discover-rail-track">
            {products.map((product) => (
              <button key={product.id} type="button" className="discover-card product-shelf-card" onClick={() => onOpenTrending("snacks")}>
                <ProductPhoto product={product} compact />
                <strong>{product.name}</strong>
                <span>{product.brand}</span>
                <ProductPriceLine price={product.price} priceNote={product.priceNote} />
              </button>
            ))}
          </div>
        </section>
      )}

      <section className="discover-rail">
        <div className="rail-head">
          <h2>Recently Verified</h2>
        </div>
        {verifiedRecent.length === 0 ? (
          <div className="empty-verified">
            <strong>No RFV Verified or Business Confirmed spots yet</strong>
            <p>Directory listings stay marked Awaiting RFV verification until they are independently confirmed. Owners can request verification from a listing.</p>
          </div>
        ) : (
          <div className="discover-rail-track">
            {verifiedRecent.map((place) => (
              <button key={place.id} type="button" className="discover-card" onClick={() => onOpenPlace(place)}>
                <strong>{place.name}</strong>
                <span>{cityDistanceLine(place)}</span>
                <VerificationBadge place={place} compact />
              </button>
            ))}
          </div>
        )}
      </section>

      {locationOpen && (
        <ModalPortal>
          <div className="sheet-backdrop" onClick={() => setLocationOpen(false)}>
            <section
              className="location-sheet"
              role="dialog"
              aria-modal="true"
              aria-labelledby="location-title"
              onClick={(event) => event.stopPropagation()}
            >
              <div className="rail-head">
                <h2 id="location-title">Change location</h2>
                <button type="button" className="btn btn-ghost" onClick={() => setLocationOpen(false)}>
                  Close
                </button>
              </div>
              <button type="button" className="btn btn-primary" onClick={() => { onLocate(); setLocationOpen(false); }}>
                Use my location
              </button>
              <form
                className="discover-search"
                onSubmit={(event) => {
                  event.preventDefault();
                  if (cityQuery.trim()) {
                    onSearchCity(cityQuery.trim());
                    setLocationOpen(false);
                  }
                }}
              >
                <Search size={18} aria-hidden="true" />
                <input value={cityQuery} onChange={(e) => setCityQuery(e.target.value)} placeholder="Search a city" />
              </form>
              <p className="eyebrow">Radius</p>
              <div className="radius-row">
                {RADIUS_OPTIONS.map((option) => (
                  <button
                    key={String(option.id)}
                    type="button"
                    className={`category-chip ${radius === option.id ? "is-active" : ""}`}
                    onClick={() => onRadius(option.id)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </section>
          </div>
        </ModalPortal>
      )}
    </div>
  );
}
