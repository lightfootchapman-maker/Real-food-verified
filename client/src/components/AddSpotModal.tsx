import { useState, type FormEvent } from "react";
import { PLACE_CATEGORIES, type IconKind } from "../categories";
import { PlaceIcon } from "../icons";
import { submitPlace } from "../api";
import { VERIFY_OPTIONS, type Place, type PlaceCategory } from "../types";
import { ModalPortal } from "./ModalPortal";

const PLACE_CATEGORY_ICONS: Partial<Record<PlaceCategory, IconKind>> = {
  seed_oil_free: "plate-seed-oil",
  organic: "plate-organic",
  farmers_market: "market",
  raw_dairy: "raw-milk",
  organic_grocery: "grocery",
};

type Props = {
  token?: string;
  onClose: () => void;
  onCreated: (place: Place) => void;
};

export function AddSpotModal({ token, onClose, onCreated }: Props) {
  const [name, setName] = useState("");
  const [categories, setCategories] = useState<PlaceCategory[]>([]);
  const [address, setAddress] = useState("");
  const [city, setCity] = useState("");
  const [country, setCountry] = useState("");
  const [lat, setLat] = useState("");
  const [lon, setLon] = useState("");
  const [notes, setNotes] = useState("");
  const [website, setWebsite] = useState("");
  const [marketDays, setMarketDays] = useState("");
  const [verificationTags, setVerificationTags] = useState<string[]>([]);
  const [verificationNote, setVerificationNote] = useState("");
  const [requestVerification, setRequestVerification] = useState(false);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  function toggle(cat: PlaceCategory) {
    setCategories((prev) => (prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]));
  }

  function toggleTag(tag: string) {
    setVerificationTags((prev) => (prev.includes(tag) ? prev.filter((item) => item !== tag) : [...prev, tag]));
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!verificationTags.length) {
      setError("Pick at least one way you know this spot.");
      return;
    }
    if (verificationNote.trim().length < 20) {
      setError("Explain what you verified, such as the oils used or where the raw dairy comes from.");
      return;
    }
    setSaving(true);
    try {
      const place = await submitPlace(
        {
          name,
          categories,
          address,
          city,
          country,
          lat: lat ? Number(lat) : undefined,
          lon: lon ? Number(lon) : undefined,
          notes,
          website,
          marketDays,
          verificationTags,
          verificationNote,
          requestVerification,
        },
        token || "",
      );
      onCreated(place);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that spot.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalPortal>
    <div className="modal-backdrop" onClick={onClose}>
      <form className="modal" onClick={(e) => e.stopPropagation()} onSubmit={onSubmit}>
        <div className="detail-head">
          <div>
            <p className="eyebrow">Verified Contributor</p>
            <h2>Add a Restaurant / Spot</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close form">
            ×
          </button>
        </div>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} required placeholder="Farm shop, market, or kitchen" />
        </label>
        <fieldset>
          <legend>Categories</legend>
          <div className="check-grid">
            {PLACE_CATEGORIES.map((cat) => (
              <label key={cat.id} className="check">
                <input type="checkbox" checked={categories.includes(cat.id)} onChange={() => toggle(cat.id)} />
                <PlaceIcon kind={PLACE_CATEGORY_ICONS[cat.id] ?? "plate-other"} size={22} />
                {cat.label}
              </label>
            ))}
          </div>
        </fieldset>
        <label>
          Address
          <input value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Street, city, country" />
        </label>
        <div className="form-row">
          <label>
            City
            <input value={city} onChange={(e) => setCity(e.target.value)} />
          </label>
          <label>
            Country
            <input value={country} onChange={(e) => setCountry(e.target.value)} />
          </label>
        </div>
        <div className="form-row">
          <label>
            Latitude
            <input value={lat} onChange={(e) => setLat(e.target.value)} inputMode="decimal" placeholder="Optional" />
          </label>
          <label>
            Longitude
            <input value={lon} onChange={(e) => setLon(e.target.value)} inputMode="decimal" placeholder="Optional" />
          </label>
        </div>
        <label>
          Market days or hours
          <input value={marketDays} onChange={(e) => setMarketDays(e.target.value)} placeholder="Saturday mornings" />
        </label>
        <label>
          Website
          <input value={website} onChange={(e) => setWebsite(e.target.value)} placeholder="https://" />
        </label>
        <label>
          Notes
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} placeholder="Cooking fats, raw dairy items, what to look for" />
        </label>
        <fieldset className="verify-box">
          <legend>How do you know?</legend>
          <p className="fine-print">Required. Tell other Real Food Verified members what you actually checked.</p>
          <div className="tag-grid">
            {VERIFY_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                className={`tag-chip ${verificationTags.includes(option.id) ? "is-active" : ""}`}
                onClick={() => toggleTag(option.id)}
              >
                {option.label}
              </button>
            ))}
          </div>
          <label>
            What did you verify?
            <textarea
              value={verificationNote}
              onChange={(e) => setVerificationNote(e.target.value)}
              rows={3}
              required
              placeholder="Which oils or fats are used, or where the raw dairy comes from"
            />
          </label>
        </fieldset>
        <label className="check">
          <input type="checkbox" checked={requestVerification} onChange={() => setRequestVerification((value) => !value)} />
          Request RFV Verification
        </label>
        <p className="fine-print">
          Organic and Seed Oil Free plates stay as submitted. The platinum diamond VERIFIED plate is added only after the owner reviews this request.
        </p>
        {error && <p className="form-error">{error}</p>}
        <button type="submit" className="btn btn-primary" disabled={saving}>
          {saving ? "Saving…" : "Add to the map"}
        </button>
      </form>
    </div>
    </ModalPortal>
  );
}
