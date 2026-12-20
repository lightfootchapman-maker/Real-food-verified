import { useEffect, useState, type FormEvent } from "react";
import { farmProductIcons, placeBadges, placeIconKind } from "../categories";
import { PlaceIcon } from "../icons";
import { fetchComments, postComment, submitCorrection } from "../api";
import { isContentHidden, placeNoteAuthor } from "../moderation";
import { UgcActions, useModerationTick } from "./ContentModeration";
import { confirmedClaims, evidenceLevel, evidenceSource, isGenuinelyVerified, lastCheckedDate, verificationMethod, verificationPill } from "../evidence";
import { ModalPortal } from "./ModalPortal";
import { VerificationBadge } from "./VerificationBadge";
import { cityDistanceLine, directionsHref } from "../placeFormat";
import { displayDirectoryText } from "../placeMatch";
import { VERIFY_OPTIONS, type Comment, type Place } from "../types";

type Props = {
  place: Place;
  saved: boolean;
  signedIn: boolean;
  accountName?: string;
  onSignIn: () => void;
  onClose: () => void;
  onToggleSave: () => void;
  onShowMap: () => void;
  isOwner: boolean;
  verificationBusy?: boolean;
  onToggleVerified: () => void;
  onRequestVerification: () => void;
};

function tagLabel(id: string) {
  return VERIFY_OPTIONS.find((option) => option.id === id)?.label ?? id;
}

function placeCategories(place: Place) {
  return Array.isArray(place.categories) ? place.categories : [];
}

function isRestaurant(place: Place) {
  const categories = placeCategories(place);
  return (
    place.source === "us-verified" ||
    categories.includes("seed_oil_free") ||
    categories.includes("organic") ||
    categories.includes("maybe") ||
    categories.includes("bakery") ||
    place.venueType === "Restaurant" ||
    place.venueType === "Bakery"
  );
}

function isFarmProfile(place: Place) {
  const categories = placeCategories(place);
  return (
    place.source === "us-farm" ||
    place.venueType === "Farm" ||
    categories.includes("raw_dairy") ||
    categories.includes("grass_fed_beef") ||
    categories.includes("chicken") ||
    categories.includes("pork")
  );
}

export function PlaceDetail({
  place,
  saved,
  signedIn,
  accountName,
  isOwner,
  verificationBusy,
  onSignIn,
  onClose,
  onToggleSave,
  onShowMap,
  onToggleVerified,
  onRequestVerification,
}: Props) {
  const [comments, setComments] = useState<Comment[]>([]);
  const [body, setBody] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const [correcting, setCorrecting] = useState(false);
  const [correctionRole, setCorrectionRole] = useState<"visitor" | "owner">("visitor");
  const [correctionNote, setCorrectionNote] = useState("");
  const [correctionStatus, setCorrectionStatus] = useState("");
  const moderationTick = useModerationTick();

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
    if (!signedIn) {
      onSignIn();
      return;
    }
    setError("");
    setSaving(true);
    try {
      const next = await postComment(place.id, body);
      setComments(next);
      setBody("");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that comment.");
    } finally {
      setSaving(false);
    }
  }

  async function onCorrection(e: FormEvent) {
    e.preventDefault();
    if (!signedIn) {
      onSignIn();
      return;
    }
    setError("");
    try {
      await submitCorrection(place.id, { role: correctionRole, note: correctionNote });
      setCorrectionNote("");
      setCorrecting(false);
      setCorrectionStatus("Thanks. Your correction was sent for review.");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not send that correction.");
    }
  }

  const communitySubmission = place.source === "community" || Boolean(place.communityReported);
  const communityNoteHidden = communitySubmission && isContentHidden("place-note", place.id, placeNoteAuthor(place.name));
  const howWeKnow = displayDirectoryText(
    place.verificationNote ||
      "How we know: this listing is on the Real Food Verified map. Confirm oils, dairy, and hours before you go.",
  );
  const leadIcon = placeIconKind(place);
  const extraIcons = farmProductIcons(place).filter((kind) => kind !== leadIcon);
  const evidence = evidenceLevel(place);
  const pill = verificationPill(place);
  const source = evidenceSource(place);
  const claims = confirmedClaims(place);
  const verified = isGenuinelyVerified(place);

  return (
    <ModalPortal>
    <aside className="detail-drawer" role="dialog" aria-modal="true" aria-labelledby="place-title">
      <div className="detail-head">
        <div>
          <p className="eyebrow">{pill}</p>
          <h2 id="place-title">
            <PlaceIcon kind={leadIcon} size={place.rfvVerified ? 34 : 30} />
            {place.name}
          </h2>
        </div>
        <button type="button" className="icon-btn" onClick={onClose} aria-label="Close details">
          ×
        </button>
      </div>
      {place.rfvVerified && (
        <div className="verified-plate-badge" aria-label="RFV Verified">
          <PlaceIcon kind="plate-verified" size={34} title="RFV Verified" />
          <span>Verified by RFV</span>
        </div>
      )}
      <VerificationBadge place={place} />
      {!isOwner && !place.rfvVerified && place.verificationStatus !== "pending" && (
        <button type="button" className="btn btn-primary request-verify-btn" onClick={onRequestVerification} disabled={verificationBusy}>
          Request Verification
        </button>
      )}
      <div className="badge-row">
        {placeBadges(place).map((badge) => (
          <span key={badge.key} className={`badge ${badge.className}`}>
            {badge.label}
          </span>
        ))}
      </div>
      {communitySubmission && !communityNoteHidden && (
        <div className="community-note">
          <p className="fine-print">Community-submitted note</p>
          {(place.notes || place.verificationNote) && (
            <p>{displayDirectoryText(place.notes || place.verificationNote || "")}</p>
          )}
          <UgcActions
            kind="place-note"
            contentId={place.id}
            author={placeNoteAuthor(place.name)}
            label="community note"
          />
        </div>
      )}
      {communityNoteHidden && <p className="fine-print">This community note is hidden.</p>}
      {extraIcons.length > 0 && (
        <div className="product-icon-row" aria-label="More farm products">
          {extraIcons.map((kind) => (
            <PlaceIcon key={kind} kind={kind} size={22} />
          ))}
        </div>
      )}
      <p className="detail-distance">{cityDistanceLine(place)}</p>
      <p className="detail-address">{place.address || [place.city, place.region, place.country].filter(Boolean).join(", ")}</p>
      {place.marketDays && (
        <p>
          <strong>Hours:</strong> {place.marketDays}
        </p>
      )}
      {place.website && (
        <p>
          <strong>Website:</strong>{" "}
          <a href={place.website} target="_blank" rel="noreferrer">
            {place.website}
          </a>
        </p>
      )}
      {place.phone && (
        <p>
          <strong>Phone:</strong> <a href={`tel:${place.phone}`}>{place.phone}</a>
        </p>
      )}
      {isRestaurant(place) && (
        <section className="kitchen-section">
          <p className="eyebrow">What&apos;s in Their Kitchen?</p>
          <p>
            <strong>Cooking fats and oils:</strong> {place.cookingOils || "Not listed for this restaurant."}
          </p>
          {place.seedOilFreeLevel && (
            <p>
              <strong>{verified ? "Seed oil classification:" : "Listed seed oil claim:"}</strong>{" "}
              {displayDirectoryText(
                place.communityReported
                  ? "Community Reported · Unverified"
                  : verified
                    ? place.seedOilFreeLevel
                    : `${place.seedOilFreeLevel} · awaiting RFV verification`,
              )}
            </p>
          )}
          {place.organicStatus && place.organicStatus !== "Not Specified" && (
            <p>
              <strong>Organic:</strong> {place.organicStatus}
            </p>
          )}
          {!communityNoteHidden && (
            <p>
              <strong>Organic details:</strong> {place.organicDetails || place.organicStatus || "Organic sourcing is not itemized for this listing."}
            </p>
          )}
          {place.refinedSugarFree && (
            <p>
              <strong>Refined sugar:</strong> {place.refinedSugarFree}
            </p>
          )}
          <p className="fine-print">
            Menu items are shown only when the listing includes them. This profile does not invent dishes or kitchen practices.
          </p>
        </section>
      )}

      {isFarmProfile(place) && (
        <section className="farm-section">
          <p className="eyebrow">Farm and dairy details</p>
          {placeCategories(place).includes("raw_dairy") && (
            <p className="safety-note">
              Raw milk notice: unpasteurized milk can contain harmful pathogens, even when it comes from a careful farm. Real Food Verified listing or testing information is not a guarantee of safety. Check local rules before buying or drinking raw milk.
            </p>
          )}
          {place.productsDetail && (
            <p>
              <strong>Products and animal foods:</strong> {place.productsDetail}
            </p>
          )}
          {place.cornSoyFreeEggs && (
            <p>
              <strong>Pasture-raised eggs:</strong> Corn- and soy-free eggs
            </p>
          )}
          {place.gameMeatStandards && (
            <p>
              <strong>Wild/Pasture Game Meat:</strong> {place.gameMeatStandards}
            </p>
          )}
          {place.fulfillment && (
            <p>
              <strong>Pickup, delivery, and fulfillment:</strong> {place.fulfillment}
            </p>
          )}
          {place.phone && (
            <p>
              <strong>Farm contact:</strong> <a href={`tel:${place.phone}`}>{place.phone}</a>
            </p>
          )}
        </section>
      )}

      <section className="how-we-know">
        <p className="eyebrow">How We Know</p>
        <p>
          <strong>Verification level:</strong> {evidence}
        </p>
        <p>
          <strong>Verification method:</strong> {verificationMethod(place)}
        </p>
        <p>
          <strong>Last checked date:</strong> {lastCheckedDate(place)}
        </p>
        <p>
          <strong>Confirmed claims:</strong> {verified ? (claims.length ? claims.join(" · ") : "No itemized claims recorded yet.") : "None yet. This listing is awaiting RFV verification."}
        </p>
        <ul className="claim-list">
          {(verified ? claims : ["Cooking oils", "Organic ingredients", "Raw dairy", "Grass-fed beef"]).map((claim) => (
            <li key={claim}>
              <strong>{claim}</strong>
              <span>{verified ? "Confirmed" : "Unknown / awaiting RFV verification"}</span>
              <small>
                {source} · {lastCheckedDate(place)}
              </small>
            </li>
          ))}
        </ul>
        <p className="fine-print">
          A restaurant can be listed with seed oil-free options without the whole kitchen being 100% seed oil-free. Incomplete evidence never marks the entire restaurant seed oil-free.
        </p>
        <p>
          <strong>Source:</strong>{" "}
          {place.sourceUrl ? (
            <a href={place.sourceUrl} target="_blank" rel="noreferrer">
              {source}
            </a>
          ) : (
            source
          )}
        </p>
        {place.verificationTags && place.verificationTags.length > 0 && (
          <div className="badge-row">
            {place.verificationTags.map((tag) => (
              <span key={tag} className="badge badge-verify">
                {tagLabel(tag)}
              </span>
            ))}
          </div>
        )}
        <p>{communityNoteHidden ? "This community note is hidden." : howWeKnow}</p>
        {place.cookingOils && !howWeKnow.includes(place.cookingOils) && !isRestaurant(place) && (
          <p>
            <strong>Cooking oils:</strong> {place.cookingOils}
          </p>
        )}
        {place.notes &&
          place.notes !== place.productsDetail &&
          !howWeKnow.includes(place.notes) &&
          !communityNoteHidden && (
          <div className="community-note">
            <p>
              <strong>Notes:</strong> {displayDirectoryText(place.notes)}
            </p>
          </div>
        )}
        {placeCategories(place).includes("organic_grocery") && place.brand && (
          <p>
            <strong>Chain or network:</strong> {place.brand}
          </p>
        )}
        {placeCategories(place).includes("organic_grocery") && place.venueType && (
          <p>
            <strong>Store type:</strong> {place.venueType}
          </p>
        )}
      </section>

      {(place.highlights || []).length > 0 && (
        <ul className="highlight-list">
          {(place.highlights || [])
            .filter(
              (item) =>
                item !== place.productsDetail &&
                item !== place.fulfillment &&
                item !== "Raw dairy, grass-fed meat, and corn- and soy-free foods" &&
                item !== "Multi-category farm" &&
                item !== place.venueType &&
                item !== place.brand &&
                !(
                  item === place.notes &&
                  isContentHidden("place-note", place.id, placeNoteAuthor(place.name))
                ),
            )
            .map((item) => (
              <li key={item}>{displayDirectoryText(item)}</li>
            ))}
        </ul>
      )}

      <div className="detail-actions">
        <a className="btn btn-primary" href={directionsHref(place)} target="_blank" rel="noreferrer">
          Directions
        </a>
        {place.phone && (
          <a className="btn btn-secondary" href={`tel:${place.phone}`}>
            Call
          </a>
        )}
        {place.website && (
          <a className="btn btn-ghost" href={place.website} target="_blank" rel="noreferrer">
            Website
          </a>
        )}
        <button type="button" className="btn btn-ghost" onClick={onShowMap}>
          Show on Map
        </button>
        <button type="button" className={`btn btn-save ${saved ? "is-saved" : ""}`} onClick={onToggleSave}>
          {saved ? "Saved" : "Save"}
        </button>
        {isOwner ? (
          <button
            type="button"
            className={`btn ${place.rfvVerified ? "btn-verified" : "btn-secondary"}`}
            onClick={onToggleVerified}
            aria-pressed={Boolean(place.rfvVerified)}
            disabled={verificationBusy}
          >
            {place.rfvVerified ? "Remove Verification" : "Verify Place (Platinum Plate)"}
          </button>
        ) : place.rfvVerified ? (
          <span className="btn btn-verified" aria-label="Verified by RFV">
            Verified by RFV
          </span>
        ) : place.verificationStatus === "pending" ? (
          <span className="btn btn-ghost" aria-label="Pending Review">
            Pending Review
          </span>
        ) : null}
        <button
          type="button"
          className="btn btn-secondary"
          onClick={() => {
            if (!signedIn) onSignIn();
            else setCorrecting((open) => !open);
          }}
        >
          Report Incorrect Information
        </button>
      </div>

      {correctionStatus && <p className="fine-print">{correctionStatus}</p>}

      {correcting && signedIn && (
        <form className="comment-form correction-form" onSubmit={onCorrection}>
          <p className="fine-print">Visitors and restaurant or farm owners can flag inaccurate info.</p>
          <label className="check">
            <input
              type="radio"
              name="correction-role"
              checked={correctionRole === "visitor"}
              onChange={() => setCorrectionRole("visitor")}
            />
            I am a visitor or member
          </label>
          <label className="check">
            <input
              type="radio"
              name="correction-role"
              checked={correctionRole === "owner"}
              onChange={() => setCorrectionRole("owner")}
            />
            I am the restaurant or business owner
          </label>
          <textarea
            value={correctionNote}
            onChange={(e) => setCorrectionNote(e.target.value)}
            rows={3}
            required
            minLength={8}
            placeholder="What is inaccurate, or what should be updated?"
          />
          {error && <p className="form-error">{error}</p>}
          <button type="submit" className="btn btn-secondary">
            Send correction
          </button>
        </form>
      )}

      <section className="comments" data-moderation={moderationTick}>
        <p className="eyebrow">Reviews & comments</p>
        <h3>Community reviews and comments</h3>
        {comments.filter((comment) => !isContentHidden("place-comment", comment.id, comment.author)).length === 0 ? (
          <p className="fine-print">No comments yet. Share what to order, a recent oil check, or the best day for raw milk.</p>
        ) : (
          <ul className="comment-list">
            {comments
              .filter((comment) => !isContentHidden("place-comment", comment.id, comment.author))
              .map((comment) => (
              <li key={comment.id}>
                <strong>{comment.author}</strong>
                <span>{new Date(comment.createdAt).toLocaleDateString()}</span>
                <p>{comment.body}</p>
                <UgcActions
                  kind="place-comment"
                  contentId={comment.id}
                  author={comment.author}
                  label="review"
                  ownContent={Boolean(accountName && comment.author === accountName)}
                />
              </li>
            ))}
          </ul>
        )}
        {signedIn ? (
          <form className="comment-form" onSubmit={onComment}>
            <p className="fine-print">Commenting as {accountName}</p>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={3}
              required
              placeholder="What to order, a recent oil check, or a market tip"
            />
            {error && !correcting && <p className="form-error">{error}</p>}
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Posting…" : "Post comment"}
            </button>
          </form>
        ) : (
          <div className="account-banner">
            <p>Sign in to comment or submit a correction. Your name comes from your account.</p>
            <button type="button" className="btn btn-primary" onClick={onSignIn}>
              Sign in
            </button>
          </div>
        )}
      </section>

      <p className="fine-print">
        Cooking fats, raw dairy rules, and market days change. Call ahead before you rely on a listing.
      </p>
    </aside>
    </ModalPortal>
  );
}
