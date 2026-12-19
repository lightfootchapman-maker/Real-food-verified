import { BarcodeFormat, DecodeHintType } from "@zxing/library";
import { BrowserMultiFormatReader } from "@zxing/browser";

const PRODUCT_FORMATS = [BarcodeFormat.UPC_A, BarcodeFormat.UPC_E, BarcodeFormat.EAN_13, BarcodeFormat.EAN_8];
const DETECTOR_FORMATS = ["upc_a", "upc_e", "ean_13", "ean_8"];

export const REAR_CAMERA_CONSTRAINTS: MediaStreamConstraints = {
  audio: false,
  video: {
    facingMode: { ideal: "environment" },
    width: { ideal: 1280 },
    height: { ideal: 720 },
  },
};

type BarcodeDetectorLike = {
  detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue: string }>>;
};

type BarcodeDetectorConstructor = new (options: { formats: string[] }) => BarcodeDetectorLike;

function nativeDetector(): BarcodeDetectorConstructor | null {
  const Detector = (window as unknown as { BarcodeDetector?: BarcodeDetectorConstructor }).BarcodeDetector;
  return typeof Detector === "function" ? Detector : null;
}

export function normalizeBarcode(value: string) {
  return String(value || "").replace(/\D/g, "");
}

function usableBarcode(value: string) {
  const code = normalizeBarcode(value);
  return code.length >= 8 && code.length <= 14 ? code : "";
}

function createReader(tryHarder = false) {
  const hints = new Map<DecodeHintType, unknown>();
  hints.set(DecodeHintType.POSSIBLE_FORMATS, PRODUCT_FORMATS);
  if (tryHarder) hints.set(DecodeHintType.TRY_HARDER, true);
  return new BrowserMultiFormatReader(hints, {
    delayBetweenScanAttempts: 120,
    delayBetweenScanSuccess: 400,
    tryPlayVideoTimeout: 8000,
  });
}

function prepareVideo(video: HTMLVideoElement) {
  video.muted = true;
  video.defaultMuted = true;
  video.playsInline = true;
  video.autoplay = true;
  video.setAttribute("muted", "");
  video.setAttribute("playsinline", "true");
  video.setAttribute("webkit-playsinline", "true");
  video.setAttribute("autoplay", "");
}

function stopStream(stream: MediaStream | null | undefined) {
  stream?.getTracks().forEach((track) => track.stop());
}

export function cameraErrorMessage(err: unknown) {
  const name = err && typeof err === "object" && "name" in err ? String((err as { name?: string }).name) : "";
  if (name === "NotAllowedError" || name === "PermissionDeniedError" || name === "SecurityError") {
    return "Camera permission is needed to scan a barcode. Take or upload a barcode photo, or type the UPC instead.";
  }
  if (name === "NotFoundError" || name === "OverconstrainedError" || name === "DevicesNotFoundError") {
    return "No camera was found. Take or upload a barcode photo, or type the UPC instead.";
  }
  if (!navigator.mediaDevices?.getUserMedia) {
    return "This browser cannot open the camera. Take or upload a barcode photo, or type the UPC instead.";
  }
  return "Could not open the camera. Take or upload a barcode photo, or type the UPC instead.";
}

export async function startCameraBarcodeScan(
  video: HTMLVideoElement,
  onDetected: (code: string) => void,
): Promise<() => void> {
  prepareVideo(video);

  const Detector = nativeDetector();
  if (Detector) {
    const stream = await navigator.mediaDevices.getUserMedia(REAR_CAMERA_CONSTRAINTS);
    video.srcObject = stream;
    await video.play();
    const detector = new Detector({ formats: DETECTOR_FORMATS });
    let stopped = false;
    let timer = 0;

    const tick = async () => {
      if (stopped) return;
      try {
        const codes = await detector.detect(video);
        const code = usableBarcode(codes[0]?.rawValue || "");
        if (code) {
          stopped = true;
          onDetected(code);
          return;
        }
      } catch {
        // Keep scanning until a readable product barcode appears.
      }
      timer = window.setTimeout(() => void tick(), 220);
    };

    void tick();
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      stopStream(stream);
      if (video.srcObject === stream) video.srcObject = null;
    };
  }

  const reader = createReader();
  let handled = false;
  let controls: { stop: () => void } | null = null;
  controls = await reader.decodeFromConstraints(REAR_CAMERA_CONSTRAINTS, video, (result) => {
    if (!result || handled) return;
    const code = usableBarcode(result.getText());
    if (!code) return;
    handled = true;
    controls?.stop();
    onDetected(code);
  });

  return () => {
    handled = true;
    controls?.stop();
    const stream = video.srcObject instanceof MediaStream ? video.srcObject : null;
    stopStream(stream);
    video.srcObject = null;
  };
}

export async function setCameraTorch(video: HTMLVideoElement, enabled: boolean) {
  const stream = video.srcObject instanceof MediaStream ? video.srcObject : null;
  const track = stream?.getVideoTracks()[0];
  if (!track) return false;
  const capabilities = track.getCapabilities?.() as { torch?: boolean } | undefined;
  if (!capabilities?.torch) return false;
  await track.applyConstraints({ advanced: [{ torch: enabled } as MediaTrackConstraintSet] });
  return true;
}

export async function decodeBarcodeFromFile(file: File) {
  const reader = createReader(true);
  const url = URL.createObjectURL(file);
  try {
    const result = await reader.decodeFromImageUrl(url);
    const code = usableBarcode(result.getText());
    if (!code) {
      throw new Error("Could not read a UPC or EAN barcode from that photo.");
    }
    return code;
  } catch (err) {
    if (err instanceof Error && err.message.startsWith("Could not read")) throw err;
    throw new Error("Could not read a barcode from that photo. Try a closer, well-lit shot, or type the UPC.");
  } finally {
    URL.revokeObjectURL(url);
  }
}
