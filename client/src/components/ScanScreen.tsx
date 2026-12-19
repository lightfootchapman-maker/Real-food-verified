import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { Camera, ClipboardPaste, Flashlight, Keyboard, Upload } from "lucide-react";
import { fetchTrending, scanBarcode, scanIngredients, type ScanResult, type TrendingProduct } from "../api";
import { cameraErrorMessage, decodeBarcodeFromFile, setCameraTorch, startCameraBarcodeScan } from "../barcodeScanner";
import { scanSuccessFeedback } from "../haptics";
import type { FoodPreferences } from "../preferences";
import { classifyProvidedIngredients, evaluateScan, recommendAlternatives } from "../scanStandards";
import { ModalPortal } from "./ModalPortal";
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

function dismissKeyboard() {
  const active = document.activeElement;
  if (active instanceof HTMLElement) active.blur();
}

export function ScanScreen({ prefs }: { prefs: FoodPreferences }) {
  const [mode, setMode] = useState<ScanMode>("camera");
  const [code, setCode] = useState("");
  const [ingredients, setIngredients] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cameraOn, setCameraOn] = useState(true);
  const [torchOn, setTorchOn] = useState(false);
  const [torchAvailable, setTorchAvailable] = useState(false);
  const [scanFlash, setScanFlash] = useState(false);
  const [products, setProducts] = useState<TrendingProduct[]>([]);
  const [selectedAlt, setSelectedAlt] = useState<TrendingProduct | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const resultRef = useRef<HTMLElement | null>(null);
  const stopScanRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    fetchTrending("all")
      .then((data) => setProducts(data.products))
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (!result) return;
    resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [result]);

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
    setTorchOn(false);
    setTorchAvailable(false);
  }

  function acceptBarcode(value: string) {
    scanSuccessFeedback();
    setScanFlash(true);
    window.setTimeout(() => setScanFlash(false), 700);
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
        const stream = video.srcObject instanceof MediaStream ? video.srcObject : null;
        const track = stream?.getVideoTracks()[0];
        const capabilities = track?.getCapabilities?.() as { torch?: boolean } | undefined;
        setTorchAvailable(Boolean(capabilities?.torch));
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

  async function toggleTorch() {
    const video = videoRef.current;
    if (!video) return;
    try {
      const next = !torchOn;
      const applied = await setCameraTorch(video, next);
      if (applied) setTorchOn(next);
      else setTorchAvailable(false);
    } catch {
      setTorchAvailable(false);
    }
  }

  function scanAgain() {
    setResult(null);
    setError("");
    setCode("");
    setMode("camera");
    setCameraOn(true);
  }

  async function onBarcode(e: FormEvent) {
    e.preventDefault();
    dismissKeyboard();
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
      scanSuccessFeedback();
      setScanFlash(true);
      window.setTimeout(() => setScanFlash(false), 700);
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
    dismissKeyboard();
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
  const ingredientChips = result ? classifyProvidedIngredients(result, prefs) : [];
  const alternatives = result && verdict && !verdict.meets ? recommendAlternatives(result, products, prefs) : [];

  return (
    <div className="scan-screen">
      <h1>Scanner</h1>
      <p className="fine-print">
        Point the camera at a barcode. Real Food Verified checks the ingredient list against your saved food standards and does not invent product data.
      </p>

      <section className={`scan-hero ${scanFlash ? "is-success" : ""}`}>
        {mode === "camera" && cameraOn ? (
          <>
            <video ref={videoRef} className="scan-video" muted playsInline autoPlay />
            <div className="scan-guide" aria-hidden="true">
              <span className="scan-guide-frame" />
              <span className="scan-guide-label">Align barcode inside the frame</span>
            </div>
            <button
              type="button"
              className={`scan-torch ${torchOn ? "is-on" : ""}`}
              onClick={() => void toggleTorch()}
              aria-pressed={torchOn}
              aria-label={torchOn ? "Turn flashlight off" : "Turn flashlight on"}
              disabled={!torchAvailable}
            >
              <Flashlight size={18} aria-hidden="true" />
            </button>
            {scanFlash && <p className="scan-success-banner">Barcode captured</p>}
          </>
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
        {!(mode === "camera" && cameraOn) && <p className="fine-print scan-camera-hint">Live camera barcode scanner</p>}
      </section>

      <div className="scan-mode-row" role="tablist" aria-label="Other scan methods">
        <button type="button" className={`scan-method-btn ${mode === "photo" ? "is-active" : ""}`} onClick={() => { stopCamera(); setMode("photo"); photoInputRef.current?.click(); }}>
          <Upload size={16} aria-hidden="true" />
          Upload Photo
        </button>
        <button type="button" className={`scan-method-btn ${mode === "ingredients" ? "is-active" : ""}`} onClick={() => { stopCamera(); setMode("ingredients"); }}>
          <ClipboardPaste size={16} aria-hidden="true" />
          Paste Ingredients
        </button>
        <button type="button" className={`scan-method-btn ${mode === "barcode" ? "is-active" : ""}`} onClick={() => { stopCamera(); setMode("barcode"); }}>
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
        <section ref={resultRef} className="scan-result">
          <p className={`scan-verdict ${verdict.meets ? "is-pass" : "is-fail"}`}>{verdict.title}</p>
          {result.imageUrl && <img src={result.imageUrl} alt="" loading="lazy" />}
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
            {ingredientChips.length > 0 && (
              <ul className="ingredient-chips">
                {ingredientChips.map((chip) => (
                  <li key={`${chip.status}-${chip.name}`} className={`ingredient-chip is-${chip.status}`}>
                    <span>{chip.name}</span>
                    <small>{chip.status === "matching" ? "Matching" : chip.status === "conflicting" ? "Conflicting" : "Unknown"}</small>
                  </li>
                ))}
              </ul>
            )}
            <IngredientList result={result} />
          </div>
          {result.sourceUrl && (
            <a href={result.sourceUrl} target="_blank" rel="noreferrer">
              View source record
            </a>
          )}
          <button type="button" className="btn btn-primary scan-again-btn" onClick={scanAgain}>
            Scan Again
          </button>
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
        <ModalPortal>
        <div className="sheet-backdrop" onClick={() => setSelectedAlt(null)}>
          <section className="location-sheet" role="dialog" aria-modal="true" aria-labelledby="alt-title" onClick={(event) => event.stopPropagation()}>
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
        </ModalPortal>
      )}
    </div>
  );
}
