import { useEffect, useMemo, useState } from "react";
import { fetchTrending, lookupPlaces, type TrendingProduct } from "../api";
import { placeIconKind } from "../categories";
import { PlaceIcon } from "../icons";
import type { SavedState } from "../savedStore";
import type { Place } from "../types";
import { markVerified } from "../verifiedStore";

type Props = {
  saved: SavedState;
  signedIn: boolean;
  onSignIn: () => void;
  onOpenPlace: (place: Place) => void;
  onToggleSave: (place: Place | string) => void;
  onAssignCollection: (placeId: string, collection: string) => void;
  verifiedIds: Set<string>;
};

export function SavedScreen({ saved, signedIn, onSignIn, onOpenPlace, onToggleSave, onAssignCollection, verifiedIds }: Props) {
  const [places, setPlaces] = useState<Place[]>([]);
  const [products, setProducts] = useState<TrendingProduct[]>([]);
  const [collection, setCollection] = useState("All saved");
  const [region, setRegion] = useState("");

  useEffect(() => {
    let cancelled = false;
    lookupPlaces(saved.ids)
      .then((rows) => {
        if (!cancelled) setPlaces(rows);
      })
      .catch(() => {
        if (!cancelled) setPlaces([]);
      });
    fetchTrending("snacks")
      .then((data) => {
        if (!cancelled) setProducts(data.products.filter((product) => saved.ids.includes(product.id)));
      })
      .catch(() => {
        if (!cancelled) setProducts([]);
      });
    return () => {
      cancelled = true;
    };
  }, [saved.ids]);

  const regions = useMemo(
    () => [...new Set(places.map((place) => place.region || place.city).filter(Boolean))].sort(),
    [places],
  );

  const markedPlaces = places.map((place) => markVerified(place, verifiedIds));
  const visible = markedPlaces.filter((place) => {
    if (collection !== "All saved" && !(saved.collections[collection] || []).includes(place.id)) return false;
    if (region && place.region !== region && place.city !== region) return false;
    return true;
  });
  const visibleProducts = products.filter((product) => {
    if (region) return false;
    if (collection !== "All saved" && !(saved.collections[collection] || []).includes(product.id)) return false;
    return true;
  });

  return (
    <div className="saved-screen">
      <p className="brand-kicker">Your lists</p>
      <h1>Saved</h1>
      {!signedIn && (
        <div className="account-banner">
          <p>Saved spots stay on this device until you sign in. Continue with Google to keep collections on your account.</p>
          <button type="button" className="btn btn-primary" onClick={onSignIn}>
            Continue with Google
          </button>
        </div>
      )}
      <div className="saved-filters">
        <label>
          Collection
          <select value={collection} onChange={(e) => setCollection(e.target.value)}>
            <option>All saved</option>
            {Object.keys(saved.collections).map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
        <label>
          City or state
          <select value={region} onChange={(e) => setRegion(e.target.value)}>
            <option value="">All places</option>
            {regions.map((name) => (
              <option key={name}>{name}</option>
            ))}
          </select>
        </label>
      </div>

      {visibleProducts.length > 0 && (
        <div className="saved-list">
          {visibleProducts.map((product) => (
            <article key={product.id} className="saved-card saved-product-card">
              <span className="saved-card-copy">
                <strong>{product.name}</strong>
                <small>
                  {product.brand} · {product.fatOil}
                </small>
              </span>
              <button type="button" className="btn btn-ghost" onClick={() => onToggleSave(product.id)}>
                Remove
              </button>
            </article>
          ))}
        </div>
      )}

      {visible.length === 0 && visibleProducts.length === 0 ? (
        <p className="fine-print">Save a restaurant, farm, grocery store, or snack to see it here.</p>
      ) : visible.length === 0 ? null : (
        <div className="saved-list">
          {visible.map((place) => (
            <article key={place.id} className="saved-card">
              <button type="button" className="saved-card-main" onClick={() => onOpenPlace(place)}>
                <PlaceIcon kind={placeIconKind(place)} size={24} />
                <span>
                  <strong>{place.name}</strong>
                  <small>{[place.city, place.region].filter(Boolean).join(", ")}</small>
                </span>
              </button>
              <label>
                Collection
                <select
                  value={Object.keys(saved.collections).find((name) => saved.collections[name].includes(place.id)) || ""}
                  onChange={(e) => onAssignCollection(place.id, e.target.value)}
                >
                  <option value="">No collection</option>
                  {Object.keys(saved.collections).map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
              </label>
              <button type="button" className="btn btn-ghost" onClick={() => onToggleSave(place)}>
                Remove
              </button>
            </article>
          ))}
        </div>
      )}
    </div>
  );
}
