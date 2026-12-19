import { memo, useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import L from "leaflet";
import { tapHaptic } from "../haptics";

export type SheetSnap = "collapsed" | "half" | "full";

type Props = {
  snap: SheetSnap;
  onSnap: (snap: SheetSnap) => void;
  countLabel: string;
  children: ReactNode;
};

const SNAPS: SheetSnap[] = ["collapsed", "half", "full"];
const SNAP_RATIO: Record<SheetSnap, number> = {
  collapsed: 0.15,
  half: 0.4,
  full: 0.85,
};

function snapVisible(snap: SheetSnap, paneHeight: number) {
  return Math.round(paneHeight * SNAP_RATIO[snap]);
}

function nearestSnap(visible: number, paneHeight: number, velocity: number): SheetSnap {
  if (velocity < -0.45) return visible > paneHeight * 0.55 ? "full" : "half";
  if (velocity > 0.45) return visible < paneHeight * 0.32 ? "collapsed" : "half";
  let best: SheetSnap = "collapsed";
  let bestDelta = Number.POSITIVE_INFINITY;
  for (const snap of SNAPS) {
    const delta = Math.abs(snapVisible(snap, paneHeight) - visible);
    if (delta < bestDelta) {
      best = snap;
      bestDelta = delta;
    }
  }
  return best;
}

function nextSnap(snap: SheetSnap): SheetSnap {
  if (snap === "collapsed") return "half";
  if (snap === "half") return "full";
  return "half";
}

function MapBottomSheetInner({ snap, onSnap, countLabel, children }: Props) {
  const sheetRef = useRef<HTMLElement | null>(null);
  const bodyRef = useRef<HTMLDivElement | null>(null);
  const paneHeightRef = useRef(720);
  const snapRef = useRef(snap);
  const visibleRef = useRef(snapVisible(snap, 720));
  const dragRef = useRef<{
    startY: number;
    startVisible: number;
    lastY: number;
    lastTime: number;
    velocity: number;
    fromList: boolean;
    fromHandle: boolean;
    pointerId: number;
    active: boolean;
  } | null>(null);
  const [paneHeight, setPaneHeight] = useState(720);
  const [dragging, setDragging] = useState(false);
  const skipHandleClick = useRef(false);
  snapRef.current = snap;

  useEffect(() => {
    const pane = sheetRef.current?.parentElement;
    if (!pane) return;
    const update = () => {
      const next = pane.clientHeight || 720;
      paneHeightRef.current = next;
      setPaneHeight(next);
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(pane);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const sheet = sheetRef.current;
    if (!sheet) return;
    L.DomEvent.disableClickPropagation(sheet);
    L.DomEvent.disableScrollPropagation(sheet);
  }, []);

  const sheetHeight = Math.round(paneHeight * SNAP_RATIO.full);
  const restingVisible = snapVisible(snap, paneHeight);
  if (!dragging) visibleRef.current = restingVisible;
  const offset = Math.max(0, sheetHeight - (dragging ? visibleRef.current : restingVisible));

  function writeTransform(visible: number) {
    const height = Math.round(paneHeightRef.current * SNAP_RATIO.full);
    const nextOffset = Math.max(0, height - visible);
    if (sheetRef.current) {
      sheetRef.current.style.transform = `translate3d(0, ${nextOffset}px, 0)`;
    }
  }

  function applyVisible(next: number) {
    const min = Math.round(paneHeightRef.current * 0.12);
    const max = Math.round(paneHeightRef.current * SNAP_RATIO.full);
    const clamped = Math.min(max, Math.max(min, next));
    visibleRef.current = clamped;
    writeTransform(clamped);
  }

  function activateDrag(event: ReactPointerEvent<HTMLElement>) {
    const drag = dragRef.current;
    if (!drag || drag.active) return;
    drag.active = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    setDragging(true);
  }

  function moveDrag(clientY: number) {
    const drag = dragRef.current;
    if (!drag) return;
    const now = performance.now();
    const dy = clientY - drag.lastY;
    const dt = Math.max(1, now - drag.lastTime);
    drag.velocity = dy / dt;
    drag.lastY = clientY;
    drag.lastTime = now;
    applyVisible(drag.startVisible + (drag.startY - clientY));
  }

  function endDrag() {
    const drag = dragRef.current;
    dragRef.current = null;
    setDragging(false);
    if (!drag?.active) return;
    const moved = Math.abs(visibleRef.current - drag.startVisible) > 8 || Math.abs(drag.velocity) > 0.2;
    if (!moved && drag.fromHandle) {
      skipHandleClick.current = true;
      tapHaptic();
      onSnap(nextSnap(snapRef.current));
      return;
    }
    skipHandleClick.current = true;
    const next = nearestSnap(visibleRef.current, paneHeightRef.current, drag.velocity);
    if (next !== snapRef.current) tapHaptic();
    onSnap(next);
  }

  function onSheetPointerDown(event: ReactPointerEvent<HTMLElement>) {
    event.stopPropagation();
    if (event.pointerType === "mouse" && event.button !== 0) return;
    const body = bodyRef.current;
    const fromList = Boolean(body && body.contains(event.target as Node));
    const fromHandle = Boolean((event.target as HTMLElement).closest(".map-sheet-handle"));
    dragRef.current = {
      startY: event.clientY,
      startVisible: visibleRef.current,
      lastY: event.clientY,
      lastTime: performance.now(),
      velocity: 0,
      fromList,
      fromHandle,
      pointerId: event.pointerId,
      active: false,
    };
    if (fromHandle || (snapRef.current !== "full" && snapRef.current !== "half") || !fromList) {
      activateDrag(event);
    }
  }

  function onSheetPointerMove(event: ReactPointerEvent<HTMLElement>) {
    event.stopPropagation();
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    const body = bodyRef.current;
    const dy = event.clientY - drag.startY;
    if ((snapRef.current === "full" || snapRef.current === "half") && drag.fromList && !drag.fromHandle) {
      const atTop = (body?.scrollTop || 0) <= 0;
      const canScroll = (body?.scrollHeight || 0) > (body?.clientHeight || 0) + 4;
      if (snapRef.current === "half" && dy < -8) {
        if (!drag.active) activateDrag(event);
      } else if (canScroll && !(atTop && dy > 8) && !drag.active) {
        return;
      } else if (!drag.active && Math.abs(dy) > 8) {
        activateDrag(event);
      }
      if (drag.active) event.preventDefault();
    } else if (!drag.active && Math.abs(dy) > 6) {
      activateDrag(event);
    }
    if (!drag.active) return;
    event.preventDefault();
    moveDrag(event.clientY);
  }

  function onSheetPointerUp(event: ReactPointerEvent<HTMLElement>) {
    event.stopPropagation();
    const drag = dragRef.current;
    if (!drag || drag.pointerId !== event.pointerId) return;
    endDrag();
  }

  return (
    <section
      ref={sheetRef}
      className={`map-sheet is-${snap} ${dragging ? "is-dragging" : ""}`}
      style={{
        height: sheetHeight,
        transform: `translate3d(0, ${offset}px, 0)`,
      }}
      aria-label="Nearby spots"
      onPointerDown={onSheetPointerDown}
      onPointerMove={onSheetPointerMove}
      onPointerUp={onSheetPointerUp}
      onPointerCancel={onSheetPointerUp}
    >
      <button
        type="button"
        className="map-sheet-handle"
        aria-label={snap === "full" ? "Collapse nearby spots" : "Expand nearby spots"}
        onClick={() => {
          if (skipHandleClick.current) {
            skipHandleClick.current = false;
            return;
          }
          tapHaptic();
          onSnap(nextSnap(snap));
        }}
      >
        <span className="map-sheet-grab" aria-hidden="true" />
        <span>{countLabel}</span>
      </button>
      <div ref={bodyRef} className="map-sheet-body">
        {children}
      </div>
    </section>
  );
}

export const MapBottomSheet = memo(MapBottomSheetInner);
