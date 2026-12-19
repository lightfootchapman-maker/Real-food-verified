import { useState } from "react";
import type { TrendingProduct } from "../api";

export function ProductPhoto({ product, compact = false }: { product: TrendingProduct; compact?: boolean }) {
  const [failed, setFailed] = useState(false);
  const showPhoto = Boolean(product.imageUrl) && !failed;

  return (
    <div className={`product-photo ${compact ? "is-compact" : ""}`}>
      {showPhoto ? (
        <img
          src={product.imageUrl}
          alt={`${product.brand} ${product.name}`}
          loading="lazy"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="product-photo-fallback" aria-hidden="true">
          <span>{product.category}</span>
          <strong>{product.brand}</strong>
        </div>
      )}
    </div>
  );
}

export function ProductIngredients({ product }: { product: TrendingProduct }) {
  const ingredients = product.ingredients?.trim() || "";
  if (ingredients) {
    const long = ingredients.length > 180;
    return (
      <div className="product-ingredients">
        <strong>Ingredients</strong>
        {long ? (
          <details>
            <summary>{ingredients.slice(0, 150).trim()}…</summary>
            <p>{ingredients}</p>
          </details>
        ) : (
          <p>{ingredients}</p>
        )}
      </div>
    );
  }

  return (
    <div className="product-ingredients">
      <p>
        <strong>Fats or oils:</strong> {product.fatOil}
      </p>
      {product.sweetener && (
        <p>
          <strong>Sweetener:</strong> {product.sweetener}
        </p>
      )}
      <p className="product-unpublished">Full list not published — check brand website</p>
    </div>
  );
}

export function ProductWebsiteLink({ product }: { product: TrendingProduct }) {
  if (!product.url) return null;
  return (
    <a className="btn btn-secondary product-link" href={product.url} target="_blank" rel="noopener noreferrer">
      Website ↗
    </a>
  );
}
