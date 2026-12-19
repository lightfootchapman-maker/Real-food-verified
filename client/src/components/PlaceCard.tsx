import { categoryLabel } from "../categories";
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
          <h3>{place.name}</h3>
          {place.distanceKm != null && <span className="distance">{formatDistance(place.distanceKm)}</span>}
        </div>
        <p className="place-meta">
          {[place.city, place.region, place.country].filter(Boolean).join(", ") || place.address}
        </p>
        <div className="badge-row">
          {place.categories.map((cat) => (
            <span key={cat} className={`badge badge-${cat}`}>
              {categoryLabel(cat)}
            </span>
          ))}
          {place.featured && <span className="badge badge-featured">Featured</span>}
          {place.source === "osm" && <span className="badge badge-live">Live nearby</span>}
          {place.source === "community" && <span className="badge badge-community">Verified Contributor</span>}
        </div>
        {place.highlights[0] && <p className="place-highlight">{place.highlights[0]}</p>}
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
