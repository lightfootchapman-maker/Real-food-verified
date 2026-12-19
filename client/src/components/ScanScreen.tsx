import { useEffect, useRef, useState, type FormEvent } from "react";
import { scanBarcode, scanIngredients, type ScanResult } from "../api";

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
  const streamRef = useRef<MediaStream | null>(null);

  useEffect(() => {
    if (!cameraOn) return;
    let cancelled = false;
    let timer = 0;
    const Detector = (window as unknown as { BarcodeDetector?: new (options: { formats: string[] }) => { detect: (source: HTMLVideoElement) => Promise<{ rawValue: string }[]> } }).BarcodeDetector;

    async function start() {
      if (!Detector) {
        setError("This browser cannot read barcodes from the camera. Type the UPC or paste the ingredient list.");
        setCameraOn(false);
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play();
        }
        const detector = new Detector({ formats: ["ean_13", "ean_8", "upc_a", "upc_e"] });
        const tick = async () => {
          if (cancelled || !videoRef.current) return;
          try {
            const codes = await detector.detect(videoRef.current);
            if (codes[0]?.rawValue) {
              setCode(codes[0].rawValue);
              setCameraOn(false);
              void runBarcode(codes[0].rawValue);
              return;
            }
          } catch {
            // Keep scanning until a readable barcode appears.
          }
          timer = window.setTimeout(() => void tick(), 350);
        };
        void tick();
      } catch {
        setError("Camera permission is needed to scan a barcode. You can type the UPC instead.");
        setCameraOn(false);
      }
    }

    void start();
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      streamRef.current?.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    };
  }, [cameraOn]);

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

  async function onBarcode(e: FormEvent) {
    e.preventDefault();
    await runBarcode(code);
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
          <button type="button" className="btn btn-secondary" onClick={() => setCameraOn((on) => !on)}>
            {cameraOn ? "Stop camera" : "Scan with camera"}
          </button>
        </div>
      </form>

      {cameraOn && <video ref={videoRef} className="scan-video" muted playsInline />}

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
