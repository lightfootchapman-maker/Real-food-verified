import { useState, type FormEvent } from "react";
import { submitTrendingProduct } from "../api";
import { VERIFY_OPTIONS } from "../types";
import { ModalPortal } from "./ModalPortal";

type Props = {
  token?: string;
  onClose: () => void;
  onSpot: () => void;
  onProduct: () => void;
};

export function SubmitTrendingModal({ token, onClose, onSpot, onProduct }: Props) {
  const [mode, setMode] = useState<"choose" | "product">("choose");
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [fatOil, setFatOil] = useState("");
  const [category, setCategory] = useState("Snacks");
  const [verificationTags, setVerificationTags] = useState<string[]>([]);
  const [verificationNote, setVerificationNote] = useState("");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    setError("");
    if (!verificationTags.length) {
      setError("Pick at least one way you know this item.");
      return;
    }
    if (verificationNote.trim().length < 20) {
      setError("Explain what you verified, such as the fat or oil on the label.");
      return;
    }
    setSaving(true);
    try {
      await submitTrendingProduct({ name, brand, fatOil, category, verificationTags, verificationNote }, token);
      onProduct();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not save that item.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <ModalPortal>
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()} role="dialog" aria-labelledby="trending-submit-title">
        <div className="detail-head">
          <div>
            <p className="eyebrow">Real Food Verified Plus</p>
            <h2 id="trending-submit-title">Submit a Trending Item / Spot</h2>
          </div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Close submission">
            ×
          </button>
        </div>
        {mode === "choose" ? (
          <div className="scan-actions">
            <button type="button" className="btn btn-primary" onClick={() => setMode("product")}>
              Suggest a product or snack
            </button>
            <button type="button" className="btn btn-secondary" onClick={onSpot}>
              Suggest a spot
            </button>
          </div>
        ) : (
          <form className="scan-form" onSubmit={onSubmit}>
            <label>
              Product name
              <input value={name} onChange={(e) => setName(e.target.value)} required />
            </label>
            <label>
              Brand
              <input value={brand} onChange={(e) => setBrand(e.target.value)} required />
            </label>
            <label>
              Fat or oil used
              <input value={fatOil} onChange={(e) => setFatOil(e.target.value)} required placeholder="Tallow, avocado oil, butter, or olive oil" />
            </label>
            <label>
              Category
              <select value={category} onChange={(e) => setCategory(e.target.value)}>
                <option>Snacks</option>
                <option>Grocery</option>
              </select>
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
                    onClick={() =>
                      setVerificationTags((prev) => (prev.includes(option.id) ? prev.filter((tag) => tag !== option.id) : [...prev, option.id]))
                    }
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
                  placeholder="Which fat or oil is listed, and where you checked it"
                />
              </label>
            </fieldset>
            {error && <p className="form-error">{error}</p>}
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? "Saving…" : "Submit product"}
            </button>
          </form>
        )}
      </div>
    </div>
    </ModalPortal>
  );
}
