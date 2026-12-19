import { useEffect, useRef } from "react";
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
  flyTo: { lat: number; lon: number; zoom?: number; token: number } | null;
  onSelect: (place: MapPlace) => void;
  onBoundsChange: (bounds: MapBounds, zoom: number) => void;
};

const LEGEND: { kind: IconKind; label: string }[] = [
  { kind: "plate-verified", label: "RFV Verified" },
  { kind: "raw-milk", label: "Raw Milk" },
  { kind: "beef", label: "Beef" },
  { kind: "chicken", label: "Chicken" },
  { kind: "pork", label: "Pork" },
  { kind: "plate-organic", label: "Organic" },
  { kind: "plate-seed-oil", label: "Seed Oil Free" },
  { kind: "grocery", label: "Grocery" },
  { kind: "market", label: "Market" },
];

const PIN_SIZE = 44;

function markerIcon(place: MapPlace, filter: CategoryId, selected: boolean) {
  const kind = placeIconKind(place, filter);
  const verified = kind === "plate-verified";
  const width = verified ? 72 : PIN_SIZE;
  const height = verified ? 48 : PIN_SIZE;
  return L.divIcon({
    className: verified ? "verified-pin-wrap is-verified-pin" : "verified-pin-wrap",
    html: mapPinHtml(kind, selected),
    iconSize: [width, height],
    iconAnchor: [width / 2, height / 2],
  });
}

function clusterBadgeSize(count: number) {
  if (count >= 500) return 56;
  if (count >= 100) return 52;
  if (count >= 20) return 48;
  return 44;
}

function clusterIcon(count: number, size = clusterBadgeSize(count)) {
  return L.divIcon({
    className: "verified-cluster-wrap",
    html: `<span class="verified-cluster" style="width:${size}px;height:${size}px;font-size:${size >= 56 ? 16 : 14}px">${count.toLocaleString()}</span>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function zoomIntoCluster(map: L.Map | null, lat: number, lon: number) {
  if (!map) return;
  const nextZoom = Math.min(Math.max(map.getZoom() + 2, 10), 12);
  map.flyTo([lat, lon], nextZoom, { duration: 0.55 });
}

export function MapView({ places, clusters, selectedId, category, userLocation, flyTo, onSelect, onBoundsChange }: Props) {
  const rootRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const clusterRef = useRef<L.FeatureGroup | null>(null);
  const summaryRef = useRef<L.LayerGroup | null>(null);
  const userMarkerRef = useRef<L.CircleMarker | null>(null);
  const onSelectRef = useRef(onSelect);
  const onBoundsRef = useRef(onBoundsChange);
  onSelectRef.current = onSelect;
  onBoundsRef.current = onBoundsChange;

  useEffect(() => {
    if (!rootRef.current || mapRef.current) return;
    const map = L.map(rootRef.current, {
      zoomControl: false,
      worldCopyJump: true,
      minZoom: 2,
    }).fitBounds(
      [
        [24.2, -125.2],
        [49.6, -66.4],
      ],
      { padding: [18, 18] },
    );

    L.tileLayer("https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}", {
      attribution: "Tiles &copy; Esri &mdash; Esri, USGS, NOAA",
      maxZoom: 19,
    }).addTo(map);

    L.control.zoom({ position: "bottomright" }).addTo(map);

    const cluster = new MarkerClusterGroup({
      showCoverageOnHover: false,
      maxClusterRadius: 24,
      disableClusteringAtZoom: 9,
      chunkedLoading: true,
      removeOutsideVisibleBounds: true,
      spiderfyOnMaxZoom: false,
      zoomToBoundsOnClick: false,
      iconCreateFunction: (group: MarkerCluster) => clusterIcon(group.getChildCount()),
    });
    (cluster as unknown as L.Evented).on("clusterclick", (event: L.LeafletEvent & { layer: MarkerCluster }) => {
      const map = mapRef.current;
      if (!map) return;
      const bounds = event.layer.getBounds();
      map.fitBounds(bounds.pad(0.18), { maxZoom: 12, animate: true, duration: 0.55 });
      map.once("moveend", () => {
        if (map.getZoom() < 10) {
          const center = event.layer.getLatLng();
          map.flyTo(center, 10, { duration: 0.4 });
        }
      });
    });
    const clusterLayer = cluster as unknown as L.FeatureGroup;
    clusterLayer.addTo(map);
    const summaryLayer = L.layerGroup().addTo(map);
    mapRef.current = map;
    clusterRef.current = clusterLayer;
    summaryRef.current = summaryLayer;

    const emitBounds = () => {
      const bounds = map.getBounds().pad(0.18);
      onBoundsRef.current(
        {
          north: bounds.getNorth(),
          south: bounds.getSouth(),
          east: bounds.getEast(),
          west: bounds.getWest(),
        },
        map.getZoom(),
      );
    };
    map.on("moveend", emitBounds);
    map.on("zoomend", emitBounds);

    const resize = () => map.invalidateSize();
    const observer = new ResizeObserver(resize);
    observer.observe(rootRef.current);
    setTimeout(() => {
      resize();
      emitBounds();
    }, 80);

    return () => {
      observer.disconnect();
      map.off("moveend", emitBounds);
      map.off("zoomend", emitBounds);
      map.remove();
      mapRef.current = null;
      clusterRef.current = null;
      summaryRef.current = null;
    };
  }, []);

  useEffect(() => {
    const cluster = clusterRef.current as unknown as {
      clearLayers: () => void;
      addLayers: (layers: L.Marker[]) => void;
    } | null;
    const summary = summaryRef.current;
    if (!cluster || !summary) return;
    cluster.clearLayers();
    summary.clearLayers();
    const markers = places.map((place) => {
      const verified = Boolean(place.rfvVerified);
      const marker = L.marker([place.lat, place.lon], {
        icon: markerIcon(place, category, place.id === selectedId),
        title: verified ? `${place.name} · RFV Verified` : place.name,
        zIndexOffset: verified ? 900 : place.id === selectedId ? 400 : 0,
      });
      marker.on("click", () => onSelectRef.current(place));
      return marker;
    });
    cluster.addLayers(markers);
    for (const clusterPoint of clusters) {
      const marker = L.marker([clusterPoint.lat, clusterPoint.lon], {
        icon: clusterIcon(clusterPoint.count),
        title: `${clusterPoint.count.toLocaleString()} spots`,
      });
      marker.on("click", () => {
        zoomIntoCluster(mapRef.current, clusterPoint.focusLat ?? clusterPoint.lat, clusterPoint.focusLon ?? clusterPoint.lon);
      });
      summary.addLayer(marker);
    }
  }, [places, clusters, selectedId, category]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (userMarkerRef.current) {
      userMarkerRef.current.remove();
      userMarkerRef.current = null;
    }
    if (userLocation) {
      userMarkerRef.current = L.circleMarker([userLocation.lat, userLocation.lon], {
        radius: 9,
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
    map.flyTo([flyTo.lat, flyTo.lon], flyTo.zoom ?? 12, { duration: 1.15 });
  }, [flyTo]);

  return (
    <>
      <div ref={rootRef} className="map-canvas" role="application" aria-label="World map of real food places" />
      <div className="map-legend" aria-label="Map pin legend">
        {LEGEND.map((item) => (
          <span key={item.kind}>
            <PlaceIcon kind={item.kind} size={item.kind === "plate-verified" ? 22 : 20} />
            {item.label}
          </span>
        ))}
      </div>
    </>
  );
}
