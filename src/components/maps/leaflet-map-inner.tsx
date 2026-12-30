"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import type { MapMarker } from "./leaflet-map";

const COLOR_HEX: Record<string, string> = {
  emerald: "#059669",
  amber: "#d97706",
  rose: "#e11d48",
  sky: "#0284c7",
};

function makePinIcon(color = "emerald") {
  const hex = COLOR_HEX[color] || COLOR_HEX.emerald;
  return L.divIcon({
    className: "",
    html: `<div style="width:18px;height:18px;border-radius:9999px;background:${hex};border:3px solid #fff;box-shadow:0 2px 6px rgba(0,0,0,0.35);"></div>`,
    iconSize: [18, 18],
    iconAnchor: [9, 9],
  });
}

export default function LeafletMapInner({
  center,
  zoom,
  markers,
  onSelectMarker,
  onPickLocation,
  pickedLocation,
  className,
}: {
  center: [number, number];
  zoom: number;
  markers: MapMarker[];
  onSelectMarker?: (id: string) => void;
  onPickLocation?: (lat: number, lng: number) => void;
  pickedLocation?: [number, number] | null;
  className: string;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current).setView(center, zoom);
    L.tileLayer("https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    layerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    if (onPickLocation) {
      map.on("click", (e: L.LeafletMouseEvent) => {
        onPickLocation(
          Number(e.latlng.lat.toFixed(6)),
          Number(e.latlng.lng.toFixed(6))
        );
      });
    }

    return () => {
      map.remove();
      mapRef.current = null;
      layerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const group = layerRef.current;
    if (!map || !group) return;

    group.clearLayers();

    if (pickedLocation) {
      L.marker(pickedLocation, { icon: makePinIcon("sky") })
        .addTo(group)
        .bindPopup("Selected location");
    }

    for (const m of markers) {
      const marker = L.marker([m.lat, m.lng], { icon: makePinIcon(m.color) }).addTo(
        group
      );
      const distText =
        m.distanceKm !== undefined ? ` • ${m.distanceKm.toFixed(1)} km` : "";
      marker.bindPopup(
        `<div style="font-size:12px;"><strong>${m.title}</strong>${
          m.subtitle ? `<br/>${m.subtitle}${distText}` : ""
        }</div>`
      );
      if (onSelectMarker) {
        marker.on("click", () => onSelectMarker(m.id));
      }
    }

    if (markers.length > 0 && !pickedLocation) {
      const bounds = L.latLngBounds(markers.map((m) => [m.lat, m.lng]));
      map.fitBounds(bounds, { padding: [36, 36], maxZoom: 14 });
    } else if (pickedLocation) {
      map.setView(pickedLocation, Math.max(map.getZoom(), 13));
    } else {
      map.setView(center, zoom);
    }
  }, [markers, pickedLocation, center, zoom, onSelectMarker]);

  return (
    <div
      ref={containerRef}
      className={`w-full overflow-hidden rounded-xl border ${className}`}
    />
  );
}
