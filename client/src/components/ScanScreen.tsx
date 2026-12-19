import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, ClipboardPaste, Keyboard, Upload } from "lucide-react";
import { fetchTrending, scanBarcode, scanIngredients, type ScanResult, type TrendingProduct } from "../api";
import { cameraErrorMessage, decodeBarcodeFromFile, startCameraBarcodeScan } from "../barcodeScanner";
import type { FoodPreferences } from "../preferences";
import { evaluateScan, recommendAlternatives } from "../scanStandards";
import { ProductPhoto, ProductPrice, productPriceLabel } from "./ProductPhoto";

type ScanMode = "camera" | "photo" | "ingredients" | "barcode";

function IngredientList({ result }: { result: ScanResult }) {
  const text = result.highlightedIngredients || result.ingredientsText;
  if (!text) return <p>No ingredient list was available for this check.</p>;
  const parts = text.split(/(\[\[[^\]]+\]\])/g);
  return (
    <p className="ingredient-list">
      {parts.map((part, index) =>
        part.startsWith("[[") && part.endsWith("]]") ? (
          <mark key={`${part}-${index}`}>{part.slice(2, -2)}</mark>
        ) : (
          <span key={`${part}-${index}`}>{part}</span>
        ),
      )}
    </p>
  );
}

export function ScanScreen({ prefs }: { prefs: FoodPreferences }) {
  const [mode, setMode] = useState<ScanMode>("camera");
  const [code, setCode] = useState("");
  const [ingredients, setIngredients] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cameraOn, setCameraOn] = useState(true);
  const [products, setProducts] = useState<TrendingProduct[]>([]);
  const [selectedAlt, setSelectedAlt] = useState<TrendingProduct | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const stopScanRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    fetchTrending("all")
      .then((data) => setProducts(data.products))
      .catch(() => undefined);
  }, []);

  async function runBarcode(value: string) {
    setBusy(true);
    setError("");
    try {
      setResult(await scanBarcode(value));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check that barcode.");
    } finally {
      setBusy(false);
    }
  }

  function stopCamera() {
    stopScanRef.current?.();
    stopScanRef.current = null;
    setCameraOn(false);
  }

  function acceptBarcode(value: string) {
    stopCamera();
    setCode(value);
    void runBarcode(value);
  }

  useEffect(() => {
    if (!cameraOn || mode !== "camera") return;
    let cancelled = false;

    async function start() {
      const video = videoRef.current;
      if (!video) return;
      try {
        const stop = await startCameraBarcodeScan(video, (detected) => {
          if (cancelled) return;
          cancelled = true;
          acceptBarcode(detected);
        });
        if (cancelled) {
          stop();
          return;
        }
        stopScanRef.current = stop;
      } catch (err) {
        if (cancelled) return;
        setError(cameraErrorMessage(err));
        setCameraOn(false);
      }
    }

    void start();
    return () => {
      cancelled = true;
      stopScanRef.current?.();
      stopScanRef.current = null;
    };
  }, [cameraOn, mode]);

  async function onBarcode(e: FormEvent) {
    e.preventDefault();
    await runBarcode(code);
  }

  async function onPhoto(e: ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    stopCamera();
    setBusy(true);
    setError("");
    try {
      const detected = await decodeBarcodeFromFile(file);
      setCode(detected);
      setResult(await scanBarcode(detected));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not read a barcode from that photo.");
    } finally {
      setBusy(false);
    }
  }

  async function onIngredients(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      setResult(await scanIngredients(ingredients));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check those ingredients.");
    } finally {
      setBusy(false);
    }
  }

  const verdict = result ? evaluateScan(result, prefs) : null;
  const alternatives = result && verdict && !verdict.meets ? recommendAlternatives(result, products, prefs) : [];

  return (
    <div className="scan-screen">
      <p className="brand-kicker">Grocery check</p>
      <h1>Scan a product</h1>
      <p className="fine-print">
        Point the camera at a barcode. Real Food Verified checks the ingredient list against your saved food standards and does not invent product data.
      </p>

      <section className="scan-hero">
        {mode === "camera" && cameraOn ? (
          <video ref={videoRef} className="scan-video" muted playsInline autoPlay />
        ) : (
          <button
            type="button"
            className="scan-hero-start"
            onClick={() => {
              setError("");
              setMode("camera");
              setCameraOn(true);
            }}
          >
            <Camera size={28} aria-hidden="true" />
            Start live camera scanner
          </button>
        )}
        <p className="fine-print scan-camera-hint">Live camera barcode scanner</p>
      </section>

      <div className="scan-mode-row" role="tablist" aria-label="Other scan methods">
        <button type="button" className={`category-chip ${mode === "photo" ? "is-active" : ""}`} onClick={() => { stopCamera(); setMode("photo"); photoInputRef.current?.click(); }}>
          <Upload size={16} aria-hidden="true" />
          Upload Photo
        </button>
        <button type="button" className={`category-chip ${mode === "ingredients" ? "is-active" : ""}`} onClick={() => { stopCamera(); setMode("ingredients"); }}>
          <ClipboardPaste size={16} aria-hidden="true" />
          Paste Ingredients
        </button>
        <button type="button" className={`category-chip ${mode === "barcode" ? "is-active" : ""}`} onClick={() => { stopCamera(); setMode("barcode"); }}>
          <Keyboard size={16} aria-hidden="true" />
          Type Barcode
        </button>
      </div>
      <input
        ref={photoInputRef}
        className="scan-photo-input"
        type="file"
        accept="image/*"
        onChange={(event) => void onPhoto(event)}
      />

      {mode === "barcode" && (
        <form className="scan-form" onSubmit={onBarcode}>
          <label>
            UPC or barcode
            <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" placeholder="012345678905" />
          </label>
          <button type="submit" className="btn btn-primary" disabled={busy || !code.trim()}>
            Look up barcode
          </button>
        </form>
      )}

      {mode === "ingredients" && (
        <form className="scan-form" onSubmit={onIngredients}>
          <label>
            Paste the ingredient list
            <textarea value={ingredients} onChange={(e) => setIngredients(e.target.value)} rows={5} placeholder="Ingredients: ..." />
          </label>
          <button type="submit" className="btn btn-primary" disabled={busy || !ingredients.trim()}>
            Check ingredients
          </button>
        </form>
      )}

      {error && <p className="form-error">{error}</p>}

      {result && verdict && (
        <section className="scan-result">
          <p className={`scan-verdict ${verdict.meets ? "is-pass" : "is-fail"}`}>{verdict.title}</p>
          {result.imageUrl && <img src={result.imageUrl} alt="" />}
          {result.productName && <h2>{result.productName}</h2>}
          {result.brand && <p>{result.brand}</p>}
          <div className="ingredient-analysis">
            <p className="eyebrow">Ingredient analysis</p>
            {result.matchedOils.length > 0 && (
              <p>
                <strong>Flagged seed oils:</strong> {result.matchedOils.join(", ")}
              </p>
            )}
            {verdict.flaggedSugars.length > 0 && (
              <p>
                <strong>Flagged refined sugars:</strong> {verdict.flaggedSugars.join(", ")}
              </p>
            )}
            {verdict.reasons.map((reason) => (
              <p key={reason}>{reason}</p>
            ))}
            <IngredientList result={result} />
          </div>
          {result.sourceUrl && (
            <a href={result.sourceUrl} target="_blank" rel="noreferrer">
              View source record
            </a>
          )}
        </section>
      )}

      {alternatives.length > 0 && (
        <section className="scan-alternatives">
          <h2>Alternatives that fit your preferences</h2>
          <div className="product-grid">
            {alternatives.map((product) => (
              <button key={product.id} type="button" className="product-tile product-tile-open" onClick={() => setSelectedAlt(product)}>
                <ProductPhoto product={product} compact />
                {productPriceLabel(product.price) && <ProductPrice price={product.price} />}
                <strong>{product.name}</strong>
                <span>{product.brand}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {selectedAlt && (
        <div className="sheet-backdrop" onClick={() => setSelectedAlt(null)}>
          <section className="filter-sheet" role="dialog" aria-labelledby="alt-title" onClick={(event) => event.stopPropagation()}>
            <ProductPhoto product={selectedAlt} large />
            <h2 id="alt-title">{selectedAlt.name}</h2>
            <p>{selectedAlt.brand}</p>
            {productPriceLabel(selectedAlt.price) && <ProductPrice price={selectedAlt.price} />}
            {selectedAlt.ingredients && <p>{selectedAlt.ingredients}</p>}
            {selectedAlt.url && (
              <a className="btn btn-primary" href={selectedAlt.url} target="_blank" rel="noreferrer">
                Visit Brand Website
              </a>
            )}
            <button type="button" className="btn btn-ghost" onClick={() => setSelectedAlt(null)}>
              Close
            </button>
          </section>
        </div>
      )}
    </div>
  );
}
