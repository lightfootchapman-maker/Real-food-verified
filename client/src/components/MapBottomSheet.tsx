import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";

export type SheetSnap = "collapsed" | "half" | "full";

type Props = {
  snap: SheetSnap;
  onSnap: (snap: SheetSnap) => void;
  countLabel: string;
  children: ReactNode;
};

const SNAPS: SheetSnap[] = ["collapsed", "half", "full"];

function snapHeight(snap: SheetSnap, paneHeight: number) {
  if (snap === "collapsed") return 118;
  if (snap === "half") return Math.round(paneHeight * 0.48);
  return Math.round(paneHeight * 0.86);
}

function nearestSnap(height: number, paneHeight: number, velocity: number): SheetSnap {
  if (velocity < -0.45) return height > paneHeight * 0.55 ? "full" : "half";
  if (velocity > 0.45) return height < paneHeight * 0.4 ? "collapsed" : "half";
  let best: SheetSnap = "collapsed";
  let bestDelta = Number.POSITIVE_INFINITY;
  for (const snap of SNAPS) {
    const delta = Math.abs(snapHeight(snap, paneHeight) - height);
    if (delta < bestDelta) {
      best = snap;
      bestDelta = delta;
    }
  }
  return best;
}

export function MapBottomSheet({ snap, onSnap, countLabel, children }: Props) {
  const sheetRef = useRef<HTMLElement | null>(null);
  const dragRef = useRef<{ startY: number; startHeight: number; lastY: number; lastTime: number; velocity: number } | null>(null);
  const [dragHeight, setDragHeight] = useState<number | null>(null);
  const [paneHeight, setPaneHeight] = useState(720);

  useEffect(() => {
    const pane = sheetRef.current?.parentElement;
    if (!pane) return;
    const update = () => setPaneHeight(pane.clientHeight || 720);
    update();
    const observer = new ResizeObserver(update);
    observer.observe(pane);
    return () => observer.disconnect();
  }, []);

  function onPointerDown(event: ReactPointerEvent<HTMLButtonElement>) {
    const sheet = sheetRef.current;
    if (!sheet) return;
    event.currentTarget.setPointerCapture(event.pointerId);
    dragRef.current = {
      startY: event.clientY,
      startHeight: sheet.getBoundingClientRect().height,
      lastY: event.clientY,
      lastTime: performance.now(),
      velocity: 0,
    };
  }

  function onPointerMove(event: ReactPointerEvent<HTMLButtonElement>) {
    const drag = dragRef.current;
    if (!drag) return;
    const now = performance.now();
    const dy = event.clientY - drag.lastY;
    const dt = Math.max(1, now - drag.lastTime);
    drag.velocity = dy / dt;
    drag.lastY = event.clientY;
    drag.lastTime = now;
    const next = Math.min(paneHeight * 0.9, Math.max(96, drag.startHeight + (drag.startY - event.clientY)));
    setDragHeight(next);
  }

  function onPointerUp() {
    const drag = dragRef.current;
    dragRef.current = null;
    if (!drag) {
      onSnap(snap === "collapsed" ? "half" : snap === "half" ? "full" : "collapsed");
      setDragHeight(null);
      return;
    }
    const height = dragHeight ?? snapHeight(snap, paneHeight);
    onSnap(nearestSnap(height, paneHeight, drag.velocity));
    setDragHeight(null);
  }

  const height = dragHeight ?? snapHeight(snap, paneHeight);

  return (
    <section
      ref={sheetRef}
      className={`map-sheet is-${snap} ${dragHeight != null ? "is-dragging" : ""}`}
      style={{ height }}
      aria-label="Nearby spots"
    >
      <button
        type="button"
        className="map-sheet-handle"
        aria-label={snap === "full" ? "Collapse nearby spots" : "Expand nearby spots"}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
      >
        <span className="map-sheet-grab" aria-hidden="true" />
        <span>{countLabel}</span>
      </button>
      <div className="map-sheet-body">{children}</div>
    </section>
  );
}
