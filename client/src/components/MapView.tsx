import { memo, useEffect, useRef, useState } from "react";
import { Info, LocateFixed } from "lucide-react";
import L from "leaflet";
import { MarkerClusterGroup, type MarkerCluster } from "leaflet.markercluster";
import { placeIconKind, type IconKind } from "../categories";
import { mapPinHtml, PlaceIcon } from "../icons";
import type { MapCluster } from "../api";
import type { CategoryId, MapBounds, MapPlace } from "../types";

type Props = {
  places: MapPlace[];
  clusters: MapCluster[];
  selectedId: string | null;
  category: CategoryId;
  userLocation: { lat: number; lon: number } | null;
  flyTo: { lat: number; lon: number; zoom?: number; token: number; offsetY?: number } | null;
  showSearchArea: boolean;
  visible?: boolean;
  onSelect: (place: MapPlace) => void;
  onBoundsChange: (bounds: MapBounds, zoom: number, meta?: { userMove: boolean }) => void;
  onSearchArea: () => void;
  onLocate: () => void;
};

const LEGEND: { kind: IconKind; label: string }[] = [
  { kind: "plate-verified", label: "RFV Verified" },
  { kind: "plate-seed-oil", label: "Seed oil-free" },
  { kind: "plate-organic", label: "Organic" },
  { kind: "plate-other", label: "Other restaurants" },
  { kind: "raw-milk", label: "Raw milk" },
  { kind: "beef", label: "Grass-fed beef" },
  { kind: "chicken", label: "Chicken & eggs" },
  { kind: "pork", label: "Pork" },
  { kind: "farm", label: "Local farms" },
  { kind: "corn-soy", label: "Corn & soy free" },
  { kind: "grocery", label: "Grocery" },
  { kind: "market", label: "Farmers market" },
];

const HIT_SIZE = 44;
const markerIconCache = new Map<string, L.DivIcon>();
const clusterIconCache = new Map<string, L.DivIcon>();
const markerIconKeys = new WeakMap<L.Marker, string>();
const clusterIconKeys = new WeakMap<L.Marker, string>();

function markerIcon(kind: IconKind, selected: boolean) {
  const key = `${kind}|${selected ? 1 : 0}`;
  const cached = markerIconCache.get(key);
  if (cached) return cached;
  const icon = L.divIcon({
    className: kind === "plate-verified" ? "verified-pin-wrap is-verified-pin" : "verified-pin-wrap",
    html: mapPinHtml(kind, selected),
    iconSize: [HIT_SIZE, HIT_SIZE],
    iconAnchor: [HIT_SIZE / 2, HIT_SIZE / 2],
  });
  markerIconCache.set(key, icon);
  return icon;
}

function applyMarkerIcon(marker: L.Marker, place: MapPlace, filter: CategoryId, selected: boolean) {
  const kind = placeIconKind(place, filter);
  const key = `${kind}|${selected ? 1 : 0}`;
  if (markerIconKeys.get(marker) === key) return;
  markerIconKeys.set(marker, key);
  marker.setIcon(markerIcon(kind, selected));
}

function clusterBadgeSize(count: number) {
  if (count >= 500) return 46;
  if (count >= 100) return 42;
  if (count >= 20) return 38;
  return 34;
}

function clusterIcon(count: number, size = clusterBadgeSize(count)) {
  const key = `${count}|${size}`;
  const cached = clusterIconCache.get(key);
  if (cached) return cached;
  const hit = Math.max(size, HIT_SIZE);
  const icon = L.divIcon({
    className: "verified-cluster-wrap",
    html: `<span class="map-pin-hit"><span class="verified-cluster" style="width:${size}px;height:${size}px;font-size:${size >= 42 ? 13 : 12}px">${count.toLocaleString()}</span></span>`,
    iconSize: [hit, hit],
    iconAnchor: [hit / 2, hit / 2],
  });
  clusterIconCache.set(key, icon);
  return icon;
}

function applyClusterIcon(marker: L.Marker, count: number) {
  const size = clusterBadgeSize(count);
  const key = `${count}|${size}`;
  if (clusterIconKeys.get(marker) === key) return;
  clusterIconKeys.set(marker, key);
  marker.setIcon(clusterIcon(count, size));
}

function zoomIntoCluster(map: L.Map | null, lat: number, lon: number) {
  if (!map) return;
  const nextZoom = Math.min(Math.max(map.getZoom() + 2, 10), 13);
  map.flyTo([lat, lon], nextZoom, { duration: 0.55 });
}

function MapViewInner({
  places,
  clusters,
  selectedId,
  category,
  userLocation,
  flyTo,
  showSearchArea,
  visible = true,
  onSelect,
  onBoundsChange,
  onSearchArea,
  onLocate,
}: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterRef = useRef<L.FeatureGroup | null>(null);
  const summaryRef = useRef<L.LayerGroup | null>(null);
  const markerCache = useRef(new Map<string, L.Marker>());
  const clusterCache = useRef(new Map<string, L.Marker>());
  const placeCache = useRef(new Map<string, MapPlace>());
  const userMarkerRef = useRef<L.CircleMarker | null>(null);
  const programmaticUntil = useRef(Date.now() + 1800);
  const programmaticPending = useRef(true);
  const lastViewRef = useRef<{ lat: number; lon: number; zoom: number } | null>(null);
  const createdHidden = useRef(false);
  const visibleRef = useRef(visible);
  const selectedIdRef = useRef(selectedId);
  const markProgrammatic = () => {
    programmaticPending.current = true;
    programmaticUntil.current = Date.now() + 1800;
  };
  const onSelectRef = useRef(onSelect);
  const onBoundsRef = useRef(onBoundsChange);
  const [legendOpen, setLegendOpen] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  onSelectRef.current = onSelect;
  onBoundsRef.current = onBoundsChange;
  visibleRef.current = visible;
  selectedIdRef.current = selectedId;

  useEffect(() => {
    if (!rootRef.current || mapRef.current) return;
    createdHidden.current = rootRef.current.clientWidth < 40 || rootRef.current.clientHeight < 40;
    const map = L.map(rootRef.current, {
      zoomControl: false,
      worldCopyJump: true,
      minZoom: 2,
      zoomSnap: 0.25,
      zoomDelta: 0.5,
      wheelPxPerZoomLevel: 80,
      inertia: true,
      inertiaDeceleration: 2800,
      easeLinearity: 0.2,
      tapTolerance: 18,
    }).fitBounds(
      [
        [24.2, -125.2],
        [49.6, -66.4],
      ],
      { padding: [18, 18] },
    );

    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}", {
      attribution: "Tiles &copy; Esri &mdash; Esri, HERE, Garmin, USGS, and the GIS user community",
      maxZoom: 19,
    }).addTo(map);

    if (window.matchMedia("(min-width: 861px)").matches) {
      L.control.zoom({ position: "bottomright" }).addTo(map);
    }

    const cluster = new MarkerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 46,
      disableClusteringAtZoom: 13,
      chunkedLoading: true,
      removeOutsideVisibleBounds: true,
      spiderfyOnMaxZoom: false,
      zoomToBoundsOnClick: false,
      animate: true,
      iconCreateFunction: (group: MarkerCluster) => clusterIcon(group.getChildCount()),
    });
    (cluster as unknown as L.Evented).on("clusterclick", (event: L.LeafletEvent & { layer: MarkerCluster }) => {
      const current = mapRef.current;
      if (!current) return;
      markProgrammatic();
      const bounds = event.layer.getBounds();
      current.fitBounds(bounds.pad(0.18), { maxZoom: 13, animate: true, duration: 0.55 });
      current.once("moveend", () => {
        if (current.getZoom() < 11) {
          const center = event.layer.getLatLng();
          current.flyTo(center, 11, { duration: 0.4 });
        }
      });
    });
    const clusterLayer = cluster as unknown as L.FeatureGroup;
    clusterLayer.addTo(map);
    const summaryLayer = L.layerGroup().addTo(map);
    mapRef.current = map;
    clusterRef.current = clusterLayer;
    summaryRef.current = summaryLayer;
    setMapReady(true);

    const emitBounds = () => {
      if (!visibleRef.current) return;
      const size = map.getSize();
      if (size.x < 40 || size.y < 40) return;
      const bounds = map.getBounds().pad(0.12);
      const center = map.getCenter();
      const zoom = map.getZoom();
      const previous = lastViewRef.current;
      const moved =
        !previous ||
        Math.abs(previous.lat - center.lat) > 0.0008 ||
        Math.abs(previous.lon - center.lng) > 0.0008 ||
        Math.abs(previous.zoom - zoom) > 0.05;
      lastViewRef.current = { lat: center.lat, lon: center.lng, zoom };
      const userMove = moved && !programmaticPending.current && Date.now() > programmaticUntil.current;
      programmaticPending.current = false;
      onBoundsRef.current(
        {
          north: bounds.getNorth(),
          south: bounds.getSouth(),
          east: bounds.getEast(),
          west: bounds.getWest(),
        },
        map.getZoom(),
        { userMove },
      );
    };
    map.on("moveend", emitBounds);

    const resize = () => {
      if (!visibleRef.current) return;
      const size = map.getSize();
      if (rootRef.current && (rootRef.current.clientWidth < 40 || rootRef.current.clientHeight < 40) && size.x < 40) return;
      markProgrammatic();
      map.invalidateSize();
      const cluster = clusterRef.current as unknown as { refreshClusters?: () => void } | null;
      cluster?.refreshClusters?.();
    };
    const observer = new ResizeObserver(resize);
    observer.observe(rootRef.current);
    setTimeout(() => {
      resize();
      markProgrammatic();
      emitBounds();
    }, 80);

    return () => {
      observer.disconnect();
      map.off("moveend", emitBounds);
      map.remove();
      mapRef.current = null;
      clusterRef.current = null;
      summaryRef.current = null;
      markerCache.current.clear();
      clusterCache.current.clear();
      placeCache.current.clear();
      setMapReady(false);
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !visible) return;
    const recover = () => {
      markProgrammatic();
      map.invalidateSize();
      const size = map.getSize();
      if (size.x < 40 || size.y < 40) return;
      if (createdHidden.current) {
        createdHidden.current = false;
        map.fitBounds(
          [
            [24.2, -125.2],
            [49.6, -66.4],
          ],
          { padding: [18, 18] },
        );
      }
      const cluster = clusterRef.current as unknown as { refreshClusters?: () => void } | null;
      cluster?.refreshClusters?.();
    };
    recover();
    const timer = window.setTimeout(recover, 120);
    return () => window.clearTimeout(timer);
  }, [visible, mapReady]);

  useEffect(() => {
    const cluster = clusterRef.current as unknown as {
      addLayer: (layer: L.Marker) => void;
      removeLayer: (layer: L.Marker) => void;
      refreshClusters?: () => void;
    } | null;
    const summary = summaryRef.current;
    const map = mapRef.current;
    if (!cluster || !summary || !map) return;

    const nextIds = new Set(places.map((place) => place.id));
    for (const [id, marker] of markerCache.current) {
      if (!nextIds.has(id)) {
        cluster.removeLayer(marker);
        markerCache.current.delete(id);
        placeCache.current.delete(id);
      }
    }
    for (const place of places) {
      placeCache.current.set(place.id, place);
      const verified = Boolean(place.rfvVerified);
      const selected = place.id === selectedIdRef.current;
      const existing = markerCache.current.get(place.id);
      if (existing) {
        const current = existing.getLatLng();
        if (current.lat !== place.lat || current.lng !== place.lon) {
          existing.setLatLng([place.lat, place.lon]);
        }
        applyMarkerIcon(existing, place, category, selected);
        existing.setZIndexOffset(verified ? 900 : selected ? 400 : 0);
        continue;
      }
      const marker = L.marker([place.lat, place.lon], {
        icon: markerIcon(placeIconKind(place, category), selected),
        title: verified ? `${place.name} · RFV Verified` : place.name,
        zIndexOffset: verified ? 900 : selected ? 400 : 0,
      });
      markerIconKeys.set(marker, `${placeIconKind(place, category)}|${selected ? 1 : 0}`);
      marker.on("click", () => {
        const current = placeCache.current.get(place.id);
        if (current) onSelectRef.current(current);
      });
      cluster.addLayer(marker);
      markerCache.current.set(place.id, marker);
    }
    cluster.refreshClusters?.();

    const nextClusterIds = new Set(clusters.map((clusterPoint) => clusterPoint.id));
    for (const [id, marker] of clusterCache.current) {
      if (!nextClusterIds.has(id)) {
        summary.removeLayer(marker);
        clusterCache.current.delete(id);
      }
    }
    for (const clusterPoint of clusters) {
      const existing = clusterCache.current.get(clusterPoint.id);
      if (existing) {
        const current = existing.getLatLng();
        if (current.lat !== clusterPoint.lat || current.lng !== clusterPoint.lon) {
          existing.setLatLng([clusterPoint.lat, clusterPoint.lon]);
        }
        applyClusterIcon(existing, clusterPoint.count);
        continue;
      }
      const marker = L.marker([clusterPoint.lat, clusterPoint.lon], {
        icon: clusterIcon(clusterPoint.count),
        title: `${clusterPoint.count.toLocaleString()} spots`,
      });
      clusterIconKeys.set(marker, `${clusterPoint.count}|${clusterBadgeSize(clusterPoint.count)}`);
      marker.on("click", () => {
        markProgrammatic();
        zoomIntoCluster(mapRef.current, clusterPoint.focusLat ?? clusterPoint.lat, clusterPoint.focusLon ?? clusterPoint.lon);
      });
      summary.addLayer(marker);
      clusterCache.current.set(clusterPoint.id, marker);
    }
  }, [places, clusters, category, mapReady]);

  useEffect(() => {
    for (const [id, marker] of markerCache.current) {
      const place = placeCache.current.get(id);
      if (!place) continue;
      const selected = id === selectedId;
      const verified = Boolean(place.rfvVerified);
      applyMarkerIcon(marker, place, category, selected);
      marker.setZIndexOffset(verified ? 900 : selected ? 400 : 0);
    }
  }, [selectedId, category, mapReady]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }
    if (userLocation) {
      userMarkerRef.current = L.circleMarker([userLocation.lat, userLocation.lon], {
        radius: 8,
        color: "#30221C",
        weight: 2,
        fillColor: "#FAF4E8",
        fillOpacity: 1,
      }).addTo(map);
    }
  }, [userLocation]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !flyTo) return;
    markProgrammatic();
    map.flyTo([flyTo.lat, flyTo.lon], flyTo.zoom ?? 12, { duration: 1.15 });
    if (flyTo.offsetY) {
      map.once("moveend", () => {
        markProgrammatic();
        map.panBy([0, flyTo.offsetY || 0], { animate: true, duration: 0.25 });
      });
    }
  }, [flyTo]);

  return (
    <>
      <div ref={rootRef} className="map-canvas" role="application" aria-label="World map of real food places" />
      {showSearchArea && (
        <button type="button" className="map-search-area" onClick={onSearchArea}>
          Search this area
        </button>
      )}
      <div className="map-float-tools">
        <button type="button" className="map-float-btn" onClick={() => setLegendOpen((open) => !open)} aria-expanded={legendOpen} aria-label="Map legend">
          <Info size={18} aria-hidden="true" />
        </button>
        <button type="button" className="map-float-btn" onClick={onLocate} aria-label="Current location">
          <LocateFixed size={18} aria-hidden="true" />
        </button>
      </div>
      {legendOpen && (
        <div className="map-legend" aria-label="Map pin legend">
          {LEGEND.map((item) => (
            <span key={item.kind}>
              <PlaceIcon kind={item.kind} size={22} />
              {item.label}
            </span>
          ))}
        </div>
      )}
    </>
  );
}

export const MapView = memo(MapViewInner);
