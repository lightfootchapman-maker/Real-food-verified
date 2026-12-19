import { Globe, Navigation, Phone } from "lucide-react";
import { farmProductIcons, placeIconKind } from "../categories";
import { PlaceIcon } from "../icons";
import { cityDistanceLine, directionsHref, foodStandardsSummary } from "../placeFormat";
import { verificationPill } from "../evidence";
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
  const pill = verificationPill(place);
  return (
    <article className="place-card">
      <button type="button" className="place-card-main" onClick={onOpen}>
        <div className="place-card-top">
          <h3>
            <PlaceIcon kind={leadIcon} size={place.rfvVerified ? 28 : 22} />
            {place.name}
          </h3>
        </div>
        <p className="place-meta">{cityDistanceLine(place)}</p>
        <span className={`verify-pill verify-${pill.toLowerCase().replace(/[^a-z]+/g, "-")}`}>{pill}</span>
        <p className="place-standards">
          <strong>Food standards:</strong> {foodStandardsSummary(place)}
        </p>
        {extraIcons.length > 0 && (
          <div className="product-icon-row" aria-label="More farm products">
            {extraIcons.map((kind) => (
              <PlaceIcon key={kind} kind={kind} size={18} />
            ))}
          </div>
        )}
      </button>
      <div className="place-card-actions">
        <a className="btn btn-primary" href={directionsHref(place)} target="_blank" rel="noreferrer">
          <Navigation size={16} aria-hidden="true" />
          Directions
        </a>
        {place.website && (
          <a className="btn btn-secondary" href={place.website} target="_blank" rel="noreferrer">
            <Globe size={16} aria-hidden="true" />
            Website
          </a>
        )}
        {place.phone && (
          <a className="btn btn-secondary" href={`tel:${place.phone}`}>
            <Phone size={16} aria-hidden="true" />
            Call
          </a>
        )}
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
