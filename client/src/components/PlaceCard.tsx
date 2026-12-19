import { farmProductIcons, placeBadges, placeIconKind } from "../categories";
import { PlaceIcon } from "../icons";
import { formatDistance } from "../api";
import type { CategoryId, Place } from "../types";

type Props = {
  place: Place;
  category: CategoryId;
  saved: boolean;
  onOpen: () => void;
  onShowMap: () => void;
  onToggleSave: () => void;
};

export function PlaceCard({ place, category, saved, onOpen, onShowMap, onToggleSave }: Props) {
  const productIcons = farmProductIcons(place);
  const leadIcon = placeIconKind(place, category);
  const extraIcons = productIcons.filter((kind) => kind !== leadIcon);
  return (
    <article className="place-card">
      <button type="button" className="place-card-main" onClick={onOpen}>
        <div className="place-card-top">
          <h3>
            <PlaceIcon kind={leadIcon} size={place.rfvVerified ? 28 : 22} />
            {place.name}
          </h3>
          {place.distanceKm != null && <span className="distance">{formatDistance(place.distanceKm)}</span>}
        </div>
        <p className="place-meta">
          {[place.city, place.region, place.country].filter(Boolean).join(", ") || place.address}
        </p>
        {extraIcons.length > 0 && (
          <div className="product-icon-row" aria-label="More farm products">
            {extraIcons.map((kind) => (
              <PlaceIcon key={kind} kind={kind} size={18} />
            ))}
          </div>
        )}
        <div className="badge-row">
          {placeBadges(place).map((badge) => (
            <span key={badge.key} className={`badge ${badge.className}`}>
              {badge.label}
            </span>
          ))}
        </div>
        {place.highlights[0] && <p className="place-highlight">{place.highlights[0]}</p>}
        {place.seedOilFreeLevel === "Maybe" && place.cookingOils && (
          <p className="place-highlight">Cooking oils: {place.cookingOils}</p>
        )}
      </button>
      <div className="place-card-actions">
        <button type="button" className="btn btn-ghost" onClick={onShowMap}>
          Show on Map
        </button>
        <button
          type="button"
          className={`btn btn-save ${saved ? "is-saved" : ""}`}
          onClick={onToggleSave}
          aria-pressed={saved}
        >
          {saved ? "Saved" : "Save"}
        </button>
      </div>
    </article>
  );
}
