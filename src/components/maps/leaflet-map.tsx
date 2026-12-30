"use client";

import dynamic from "next/dynamic";

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  title: string;
  subtitle?: string;
  distanceKm?: number;
  color?: "emerald" | "amber" | "rose" | "sky";
}

const LeafletMapInner = dynamic(() => import("./leaflet-map-inner"), {
  ssr: false,
  loading: () => (
    <div className="flex h-72 w-full items-center justify-center rounded-xl border bg-muted text-sm text-muted-foreground">
      Loading OpenStreetMap…
    </div>
  ),
});

export function LeafletMap({
  center,
  zoom = 12,
  markers = [],
  onSelectMarker,
  onPickLocation,
  pickedLocation,
  className = "h-72",
}: {
  center: [number, number];
  zoom?: number;
  markers?: MapMarker[];
  onSelectMarker?: (id: string) => void;
  onPickLocation?: (lat: number, lng: number) => void;
  pickedLocation?: [number, number] | null;
  className?: string;
}) {
  return (
    <LeafletMapInner
      center={center}
      zoom={zoom}
      markers={markers}
      onSelectMarker={onSelectMarker}
      onPickLocation={onPickLocation}
      pickedLocation={pickedLocation}
      className={className}
    />
  );
}
