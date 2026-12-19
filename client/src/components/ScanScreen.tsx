import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { scanBarcode, scanIngredients, type ScanResult } from "../api";
import { cameraErrorMessage, decodeBarcodeFromFile, startCameraBarcodeScan } from "../barcodeScanner";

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

export function ScanScreen() {
  const [code, setCode] = useState("");
  const [ingredients, setIngredients] = useState("");
  const [result, setResult] = useState<ScanResult | null>(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [cameraOn, setCameraOn] = useState(false);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const stopScanRef = useRef<(() => void) | null>(null);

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
    if (!cameraOn) return;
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
  }, [cameraOn]);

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

  return (
    <div className="scan-screen">
      <p className="brand-kicker">Grocery check</p>
      <h1>Scan a product</h1>
      <p className="fine-print">
        Real Food Verified checks the ingredient list for canola, soybean, sunflower, safflower, corn, cottonseed, grapeseed, rice bran, peanut, and vegetable oil blends. It does not invent product data.
      </p>

      <form className="scan-form" onSubmit={onBarcode}>
        <label>
          UPC or barcode
          <input value={code} onChange={(e) => setCode(e.target.value)} inputMode="numeric" placeholder="012345678905" />
        </label>
        <div className="scan-actions">
          <button type="submit" className="btn btn-primary" disabled={busy || !code.trim()}>
            Look up barcode
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => {
              setError("");
              setCameraOn((on) => !on);
            }}
          >
            {cameraOn ? "Stop camera" : "Scan with camera"}
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => photoInputRef.current?.click()} disabled={busy}>
            Take / Upload Barcode Photo
          </button>
        </div>
        <input
          ref={photoInputRef}
          className="scan-photo-input"
          type="file"
          accept="image/*"
          onChange={(event) => void onPhoto(event)}
        />
      </form>

      {cameraOn && (
        <>
          <video ref={videoRef} className="scan-video" muted playsInline autoPlay />
          <p className="fine-print scan-camera-hint">Point the rear camera at the UPC or EAN barcode.</p>
        </>
      )}

      <form className="scan-form" onSubmit={onIngredients}>
        <label>
          Or paste the ingredient list
          <textarea value={ingredients} onChange={(e) => setIngredients(e.target.value)} rows={5} placeholder="Ingredients: ..." />
        </label>
        <button type="submit" className="btn btn-primary" disabled={busy || !ingredients.trim()}>
          Check ingredients
        </button>
      </form>

      {error && <p className="form-error">{error}</p>}

      {result && (
        <section className="scan-result">
          {result.imageUrl && <img src={result.imageUrl} alt="" />}
          <p className={`scan-status status-${result.classification.replace(/\s+/g, "-").toLowerCase()}`}>{result.classification}</p>
          {result.productName && <h2>{result.productName}</h2>}
          {result.brand && <p>{result.brand}</p>}
          {result.matchedOils.length > 0 && (
            <p>
              <strong>Listed seed oils found:</strong> {result.matchedOils.join(", ")}
            </p>
          )}
          <IngredientList result={result} />
          <p className="fine-print">
            {result.classification === "Seed Oil-Free"
              ? "None of the listed avoided seed oils were found in this ingredient list. This is not a certification."
              : result.note}
          </p>
          {result.sourceUrl && (
            <a href={result.sourceUrl} target="_blank" rel="noreferrer">
              View source record
            </a>
          )}
        </section>
      )}
    </div>
  );
}
