import { useEffect, useMemo, useState } from "react";
import { fetchTrending, lookupPlaces, type TrendingProduct } from "../api";
import { placeIconKind } from "../categories";
import { PlaceIcon } from "../icons";
import { DEFAULT_COLLECTIONS, isDefaultCollection, type SavedState } from "../savedStore";
import type { Place } from "../types";
import { markVerified } from "../verifiedStore";
import { ProductPhoto, ProductPriceLine } from "./ProductPhoto";

type Props = {
  saved: SavedState;
  signedIn: boolean;
  onSignIn: () => void;
  onOpenPlace: (place: Place) => void;
  onToggleSave: (place: Place | string) => void;
  onAssignCollection: (placeId: string, collection: string) => void;
  onCreateCollection: (name: string) => void;
  onRenameCollection: (from: string, to: string) => void;
  onDeleteCollection: (name: string) => void;
  onStartExploring: () => void;
  verifiedIds: Set<string>;
};

export function SavedScreen({
  saved,
  signedIn,
  onSignIn,
  onOpenPlace,
  onToggleSave,
  onAssignCollection,
  onCreateCollection,
  onRenameCollection,
  onDeleteCollection,
  onStartExploring,
  verifiedIds,
}: Props) {
  const [places, setPlaces] = useState<Place[]>([]);
  const [products, setProducts] = useState<TrendingProduct[]>([]);
  const [collection, setCollection] = useState("All saved");
  const [draftName, setDraftName] = useState("");
  const [renaming, setRenaming] = useState("");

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

  const markedPlaces = places.map((place) => markVerified(place, verifiedIds));
  const visible = markedPlaces.filter((place) => {
    if (collection !== "All saved" && !(saved.collections[collection] || []).includes(place.id)) return false;
    return true;
  });
  const visibleProducts = products.filter((product) => {
    if (collection !== "All saved" && !(saved.collections[collection] || []).includes(product.id)) return false;
    return true;
  });
  const collectionNames = useMemo(() => {
    const custom = Object.keys(saved.collections).filter((name) => !DEFAULT_COLLECTIONS.includes(name));
    return [...DEFAULT_COLLECTIONS, ...custom];
  }, [saved.collections]);
  const empty = saved.ids.length === 0;

  return (
    <div className="saved-screen">
      <h1>Your Collection</h1>
      {!signedIn && (
        <div className="account-banner">
          <p>Saved spots stay on this device until you sign in. Continue with Google to keep collections on your account.</p>
          <button type="button" className="btn btn-primary" onClick={onSignIn}>
            Continue with Google
          </button>
        </div>
      )}

      {empty ? (
        <div className="collection-empty">
          <h2>Save what you love.</h2>
          <p>Keep your favorite restaurants, farms, and products together in one place.</p>
          <button type="button" className="btn btn-primary" onClick={onStartExploring}>
            Start Exploring
          </button>
        </div>
      ) : null}

      <div className="collection-chip-row" role="tablist" aria-label="Collections">
        {!empty && (
          <button
            type="button"
            className={`filter-chip ${collection === "All saved" ? "is-active" : ""}`}
            onClick={() => setCollection("All saved")}
          >
            All saved
          </button>
        )}
        {collectionNames.map((name) => (
          <button
            key={name}
            type="button"
            className={`filter-chip ${collection === name ? "is-active" : ""}`}
            onClick={() => setCollection(name)}
          >
            {name}
            <small>{(saved.collections[name] || []).length}</small>
          </button>
        ))}
      </div>

      <form
        className="collection-create"
        onSubmit={(event) => {
          event.preventDefault();
          onCreateCollection(draftName);
          setDraftName("");
        }}
      >
        <label className="sr-only" htmlFor="new-collection">
          New custom collection
        </label>
        <input
          id="new-collection"
          value={draftName}
          onChange={(event) => setDraftName(event.target.value)}
          placeholder="New custom collection"
        />
        <button type="submit" className="btn btn-secondary">
          Create
        </button>
      </form>

      {empty ? null : (
        <>
          {collection !== "All saved" && !isDefaultCollection(collection) && (
            <div className="collection-manage">
              {renaming === collection ? (
                <form
                  onSubmit={(event) => {
                    event.preventDefault();
                    const next = String(new FormData(event.currentTarget).get("rename") || "");
                    onRenameCollection(collection, next);
                    setCollection(next.trim() || collection);
                    setRenaming("");
                  }}
                >
                  <input name="rename" defaultValue={collection} aria-label="Rename collection" />
                  <button type="submit" className="btn btn-secondary">
                    Save name
                  </button>
                </form>
              ) : (
                <>
                  <button type="button" className="btn btn-ghost" onClick={() => setRenaming(collection)}>
                    Rename
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost"
                    onClick={() => {
                      onDeleteCollection(collection);
                      setCollection("All saved");
                    }}
                  >
                    Delete
                  </button>
                </>
              )}
            </div>
          )}

          {visibleProducts.length > 0 && (
            <div className="saved-list">
              {visibleProducts.map((product) => (
                <article key={product.id} className="saved-card saved-product-card">
                  <ProductPhoto product={product} compact />
                  <span className="saved-card-copy">
                    <strong>{product.name}</strong>
                    <small>{product.brand}</small>
                    <ProductPriceLine price={product.price} priceNote={product.priceNote} />
                  </span>
                  <button type="button" className="btn btn-ghost" onClick={() => onToggleSave(product.id)}>
                    Remove
                  </button>
                </article>
              ))}
            </div>
          )}

          {visible.length === 0 && visibleProducts.length === 0 ? (
            <p className="fine-print">Nothing in this collection yet.</p>
          ) : visible.length === 0 ? null : (
            <div className="saved-list">
              {visible.map((place) => (
                <article key={place.id} className="saved-card">
                  <button type="button" className="saved-card-main" onClick={() => onOpenPlace(place)}>
                    <PlaceIcon kind={placeIconKind(place)} size={26} />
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
                      {collectionNames.map((name) => (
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
        </>
      )}
    </div>
  );
}
