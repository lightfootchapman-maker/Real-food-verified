import { useEffect, useState, type FormEvent } from "react";
import { farmProductIcons, placeBadges, placeIconKind } from "../categories";
import { PlaceIcon } from "../icons";
import { fetchComments, formatDistance, mapsLinks, postComment } from "../api";
import { VERIFY_OPTIONS, type Comment, type Place } from "../types";

type Props = {
  place: Place;
  saved: boolean;
  onClose: () => void;
  onToggleSave: () => void;
  onShowMap: () => void;
};

function tagLabel(id: string) {
  return VERIFY_OPTIONS.find((option) => option.id === id)?.label ?? id;
}

export function PlaceDetail({ place, saved, onClose, onToggleSave, onShowMap }: Props) {
  const links = mapsLinks(place);
  const [comments, setComments] = useState<Comment[]>([]);
  const [author, setAuthor] = useState("");
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let cancelled = false;
    fetchComments(place.id)
      .then((rows) => {
        if (!cancelled) setComments(rows);
      })
      .catch(() => {
        if (!cancelled) setComments([]);
      });
    return () => {
      cancelled = true;
    };
  }, [place.id]);

  async function onComment(e: FormEvent) {
    e.preventDefault();
    setError("");
    setSaving(true);
    try {
      const next = await postComment(place.id, author, body);
      setComments(next);
      setBody("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that comment.");
    } finally {
      setSaving(false);
    }
  }

  const howWeKnow = (
    place.verificationNote ||
    "How we know: this listing is on the Real Food Verified map. Confirm oils, dairy, and hours before you go."
  );
  const leadIcon = placeIconKind(place);
  const extraIcons = farmProductIcons(place).filter((kind) => kind !== leadIcon);

  return (
    <aside className="detail-drawer" role="dialog" aria-labelledby="place-title">
      <div className="detail-head">
        <div>
          <p className="eyebrow">
            {place.source === "osm"
              ? "Live nearby find"
              : place.source === "community"
                ? "Verified Contributor"
                : "Real food spot"}
          </p>
          <h2 id="place-title">
            <PlaceIcon kind={leadIcon} size={26} />
            {place.name}
          </h2>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close details">
          ×
        </button>
      </div>
      <div className="badge-row">
        {placeBadges(place).map((badge) => (
          <span key={badge.key} className={`badge ${badge.className}`}>
            {badge.label}
          </span>
        ))}
      </div>
      {extraIcons.length > 0 && (
        <div className="product-icon-row" aria-label="More farm products">
          {extraIcons.map((kind) => (
            <PlaceIcon key={kind} kind={kind} size={20} />
          ))}
        </div>
      )}
      {place.distanceKm != null && <p className="detail-distance">{formatDistance(place.distanceKm)} away</p>}

      <section className="how-we-know">
        <p className="eyebrow">How We Know</p>
        {place.verificationTags && place.verificationTags.length > 0 && (
          <div className="badge-row">
            {place.verificationTags.map((tag) => (
              <span key={tag} className="badge badge-verify">
                {tagLabel(tag)}
              </span>
            ))}
          </div>
        )}
        <p>{howWeKnow}</p>
        {place.cookingOils && !howWeKnow.includes(place.cookingOils) && (
          <p>
            <strong>Cooking oils:</strong> {place.cookingOils}
          </p>
        )}
        {place.notes && place.notes !== place.productsDetail && !howWeKnow.includes(place.notes) && (
          <p>
            <strong>Notes:</strong> {place.notes}
          </p>
        )}
        {place.categories.includes("organic_grocery") && place.brand && !howWeKnow.includes(place.brand) && (
          <p>
            <strong>Chain or network:</strong> {place.brand}
          </p>
        )}
        {place.categories.includes("organic_grocery") && place.venueType && !howWeKnow.includes(place.venueType) && (
          <p>
            <strong>Store type:</strong> {place.venueType}
          </p>
        )}
        {place.categories.includes("organic_grocery") && place.address && !howWeKnow.includes(place.address) && (
          <p>
            <strong>Address:</strong> {place.address}
          </p>
        )}
        {place.categories.includes("organic_grocery") &&
          place.sourceLabel &&
          !howWeKnow.includes(place.sourceLabel) && (
            <p>
              <strong>Verification source:</strong>{" "}
              {place.sourceUrl ? (
                <a href={place.sourceUrl} target="_blank" rel="noreferrer">
                  {place.sourceLabel}
                </a>
              ) : (
                place.sourceLabel
              )}
            </p>
          )}
      </section>

      {place.productsDetail && (
        <p>
          <strong>Products:</strong> {place.productsDetail}
        </p>
      )}
      {place.fulfillment && (
        <p>
          <strong>Fulfillment:</strong> {place.fulfillment}
        </p>
      )}
      {place.phone && (
        <p>
          <strong>Phone:</strong> <a href={`tel:${place.phone}`}>{place.phone}</a>
        </p>
      )}

      {place.brand && place.categories.includes("organic_grocery") && (
        <p>
          <strong>Chain or network:</strong> {place.brand}
        </p>
      )}
      {place.venueType && place.categories.includes("organic_grocery") && (
        <p>
          <strong>Store type:</strong> {place.venueType}
        </p>
      )}
      {place.organicDetails && place.organicDetails !== place.venueType && (
        <p>
          <strong>Organic details:</strong> {place.organicDetails}
        </p>
      )}
      {place.sourceLabel && (
        <p>
          <strong>Verification source:</strong>{" "}
          {place.sourceUrl ? (
            <a href={place.sourceUrl} target="_blank" rel="noreferrer">
              {place.sourceLabel}
            </a>
          ) : (
            place.sourceLabel
          )}
        </p>
      )}

      {place.highlights.length > 0 && (
        <ul className="highlight-list">
          {place.highlights
            .filter(
              (item) =>
                item !== place.productsDetail &&
                item !== place.fulfillment &&
                item !== "Raw dairy, grass-fed meat, and corn- and soy-free foods" &&
                item !== "Multi-category farm" &&
                item !== place.venueType &&
                item !== place.brand,
            )
            .map((item) => (
              <li key={item}>{item}</li>
            ))}
        </ul>
      )}
      {place.marketDays && (
        <p>
          <strong>Days / hours:</strong> {place.marketDays}
        </p>
      )}
      <p className="detail-address">{place.address || [place.city, place.country].filter(Boolean).join(", ")}</p>
      <div className="detail-actions">
        <a className="btn btn-primary" href={links.google} target="_blank" rel="noreferrer">
          Google Maps
        </a>
        <a className="btn btn-secondary" href={links.apple} target="_blank" rel="noreferrer">
          Apple Maps
        </a>
        {place.website && (
          <a className="btn btn-ghost" href={place.website} target="_blank" rel="noreferrer">
            Website
          </a>
        )}
        {place.sourceUrl && (
          <a className="btn btn-ghost" href={place.sourceUrl} target="_blank" rel="noreferrer">
            Source
          </a>
        )}
        <button type="button" className="btn btn-ghost" onClick={onShowMap}>
          Show on Map
        </button>
        <button type="button" className={`btn btn-save ${saved ? "is-saved" : ""}`} onClick={onToggleSave}>
          {saved ? "Saved" : "Save"}
        </button>
      </div>

      <section className="comments">
        <p className="eyebrow">Comments</p>
        <h3>Tips and live updates</h3>
        {comments.length === 0 ? (
          <p className="fine-print">No comments yet. Share what to order, a recent oil check, or the best day for raw milk.</p>
        ) : (
          <ul className="comment-list">
            {comments.map((comment) => (
              <li key={comment.id}>
                <strong>{comment.author}</strong>
                <span>{new Date(comment.createdAt).toLocaleDateString()}</span>
                <p>{comment.body}</p>
              </li>
            ))}
          </ul>
        )}
        <form className="comment-form" onSubmit={onComment}>
          <input value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="Your name" />
          <textarea
            value={body}
            onChange={(e) => setBody(e.target.value)}
            rows={3}
            required
            placeholder="What to order, a recent oil check, or a market tip"
          />
          {error && <p className="form-error">{error}</p>}
          <button type="submit" className="btn btn-primary" disabled={saving}>
            {saving ? "Posting…" : "Post comment"}
          </button>
        </form>
      </section>

      <p className="fine-print">
        Cooking fats, raw dairy rules, and market days change. Call ahead before you rely on a listing.
      </p>
    </aside>
  );
}
