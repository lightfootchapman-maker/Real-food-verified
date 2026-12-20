import { useState } from "react";
import type { TrendingProduct } from "../api";

export function productPriceLabel(price?: string | null) {
  const value = String(price || "").trim();
  if (!value) return "";
  const normalized = value.replace(/[$,\s]/g, "");
  if (!normalized || Number(normalized) === 0) return "";
  return value.startsWith("$") ? value : `$${value}`;
}

export function ProductPriceLine({
  price,
  priceNote,
  className = "",
}: {
  price?: string;
  priceNote?: string;
  className?: string;
}) {
  const label = productPriceLabel(price);
  if (!label) {
    return <span className={`product-price-missing ${className}`.trim()}>See brand website</span>;
  }
  return (
    <span className={`product-price-line ${className}`.trim()}>
      <ProductPrice price={price} />
      {priceNote ? <small className="product-price-note">· {priceNote}</small> : null}
    </span>
  );
}

export function ProductPrice({ price, className = "" }: { price?: string; className?: string }) {
  const label = productPriceLabel(price);
  if (!label) return null;
  const match = label.match(/^\$(\d+)(?:\.(\d{2}))$/);
  return (
    <span className={`product-price ${className}`.trim()}>
      {match ? (
        <>
          <span className="product-price-currency">$</span>
          <span className="product-price-dollars">{match[1]}</span>
          <sup>{match[2]}</sup>
        </>
      ) : (
        label
      )}
    </span>
  );
}

export function ProductPhoto({
  product,
  compact = false,
  large = false,
}: {
  product: TrendingProduct;
  compact?: boolean;
  large?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const showPhoto = Boolean(product.imageUrl) && !failed;

  return (
    <div className={`product-photo ${compact ? "is-compact" : ""} ${large ? "is-large" : ""}`}>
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

export function ProductIngredients({ product, full = false }: { product: TrendingProduct; full?: boolean }) {
  const ingredients = product.ingredients?.trim() || "";
  if (ingredients) {
    const long = !full && ingredients.length > 180;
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

export function ProductWebsiteLink({
  product,
  label = "Website ↗",
}: {
  product: TrendingProduct;
  label?: string;
}) {
  if (!product.url) return null;
  return (
    <a className="btn btn-primary product-link" href={product.url} target="_blank" rel="noopener noreferrer">
      {label}
    </a>
  );
}
