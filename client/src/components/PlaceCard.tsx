import { pinTone, placeBadges } from "../categories";
import { formatDistance } from "../api";
import type { Place } from "../types";

type Props = {
  place: Place;
  saved: boolean;
  onOpen: () => void;
  onShowMap: () => void;
  onToggleSave: () => void;
};

export function PlaceCard({ place, saved, onOpen, onShowMap, onToggleSave }: Props) {
  return (
    <article className="place-card">
      <button type="button" className="place-card-main" onClick={onOpen}>
        <div className="place-card-top">
          <h3>
            <i className={`legend-pin tone-${pinTone(place)}`} aria-hidden="true" />
            {place.name}
          </h3>
          {place.distanceKm != null && <span className="distance">{formatDistance(place.distanceKm)}</span>}
        </div>
        <p className="place-meta">
          {[place.city, place.region, place.country].filter(Boolean).join(", ") || place.address}
        </p>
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
