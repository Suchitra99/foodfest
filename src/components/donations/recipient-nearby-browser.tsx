"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { MapPin, Navigation, Loader2, HeartHandshake } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime, formatKg, formatLabel, getPhotoUrl } from "@/lib/utils";
import type { DietType, FoodCategory, NearbyDonation } from "@/types/database";
import { LeafletMap } from "@/components/maps/leaflet-map";
import { ExpiryBadge } from "@/components/inventory/expiry-badge";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertBox } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";

export function RecipientNearbyBrowser({
  defaultLat = 12.925,
  defaultLng = 77.5838,
}: {
  defaultLat?: number;
  defaultLng?: number;
}) {
  const router = useRouter();
  const [coords, setCoords] = useState<[number, number]>([defaultLat, defaultLng]);
  const [maxKm, setMaxKm] = useState("25");
  const [category, setCategory] = useState<string>("");
  const [diet, setDiet] = useState<string>("");
  const [listings, setListings] = useState<NearbyDonation[]>([]);
  const [loading, setLoading] = useState(true);
  const [claimingId, setClaimingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadNearby = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const supabase = createClient();
      const { data, error: rpcErr } = await supabase.rpc("get_nearby_donations", {
        p_lat: coords[0],
        p_lng: coords[1],
        p_max_km: Number(maxKm),
        p_category: (category || null) as FoodCategory | null,
        p_diet: (diet || null) as DietType | null,
      });
      if (rpcErr) throw rpcErr;
      setListings((data ?? []) as NearbyDonation[]);
    } catch (err: unknown) {
      setError((err as Error).message || "Could not load nearby donations.");
    } finally {
      setLoading(false);
    }
  }, [coords, maxKm, category, diet]);

  useEffect(() => {
    loadNearby();
  }, [loadNearby]);

  function useGps() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => setCoords([pos.coords.latitude, pos.coords.longitude]),
      () => setError("GPS unavailable. Using default city center.")
    );
  }

  async function handleClaim(donationId: string) {
    setClaimingId(donationId);
    setError(null);
    setSuccess(null);
    try {
      const supabase = createClient();
      // Concurrency-safe RPC: only ONE recipient can claim even under simultaneous requests!
      const { error: rpcErr } = await supabase.rpc("claim_donation", {
        p_donation_id: donationId,
      });
      if (rpcErr) throw rpcErr;

      setListings((prev) => prev.filter((l) => l.id !== donationId));
      setSuccess("Donation claimed! Redirecting to My Claims to view private pickup contact details…");
      setTimeout(() => router.push("/recipient/claims"), 900);
    } catch (err: unknown) {
      setError((err as Error).message || "Could not claim listing.");
      loadNearby();
    } finally {
      setClaimingId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Nearby Surplus Donations</h1>
          <p className="text-sm text-muted-foreground">
            Sorted by distance using PostGIS. Exact addresses unlock only after you claim a listing.
          </p>
        </div>
        <Button variant="outline" size="sm" onClick={useGps}>
          <Navigation className="h-4 w-4" /> Use my GPS
        </Button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <Select value={maxKm} onChange={(e) => setMaxKm(e.target.value)}>
          <option value="5">Within 5 km</option>
          <option value="10">Within 10 km</option>
          <option value="25">Within 25 km</option>
          <option value="50">Within 50 km</option>
        </Select>
        <Select value={category} onChange={(e) => setCategory(e.target.value)}>
          <option value="">All Categories</option>
          <option value="cooked_meal">Cooked Meal</option>
          <option value="bakery">Bakery</option>
          <option value="dairy">Dairy</option>
          <option value="fruits_vegetables">Fruits & Vegetables</option>
          <option value="grains_pulses">Grains & Pulses</option>
          <option value="packaged_dry">Packaged Dry</option>
        </Select>
        <Select value={diet} onChange={(e) => setDiet(e.target.value)}>
          <option value="">All Diet Types</option>
          <option value="veg">Veg</option>
          <option value="vegan">Vegan</option>
          <option value="egg">Egg</option>
          <option value="non_veg">Non-Veg</option>
        </Select>
      </div>

      {error && <AlertBox variant="error">{error}</AlertBox>}
      {success && <AlertBox variant="success">{success}</AlertBox>}

      <LeafletMap
        center={coords}
        markers={listings.map((l) => ({
          id: l.id,
          lat: l.pickup_lat,
          lng: l.pickup_lng,
          title: l.title,
          subtitle: l.pickup_area_label,
          distanceKm: Number(l.distance_km),
          color: "emerald",
        }))}
        className="h-72"
      />

      {loading ? (
        <div className="flex items-center justify-center py-12 text-sm text-muted-foreground gap-2">
          <Loader2 className="h-4 w-4 animate-spin" /> Finding nearby donations…
        </div>
      ) : listings.length === 0 ? (
        <EmptyState
          icon={<MapPin className="h-6 w-6" />}
          title="No donations within range"
          description="Try widening the distance filter or check back shortly for new listings."
        />
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {listings.map((l) => {
            const img = getPhotoUrl(l.photo_path);
            return (
              <Card key={l.id} className="overflow-hidden">
                {img ? (
                  <img src={img} alt={l.title} className="h-40 w-full object-cover" />
                ) : (
                  <div className="flex h-28 items-center justify-center bg-secondary text-primary">
                    <HeartHandshake className="h-8 w-8" />
                  </div>
                )}
                <CardContent className="p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="space-y-1 min-w-0">
                      <h3 className="font-semibold text-base truncate">{l.title}</h3>
                      <p className="text-xs text-muted-foreground">
                        {l.donor_name} • {l.pickup_area_label}
                      </p>
                    </div>
                    <Badge variant="info">{Number(l.distance_km).toFixed(1)} km</Badge>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    <ExpiryBadge expiryAt={l.expiry_at} category={l.category} />
                    <Badge variant="outline">{formatLabel(l.diet_type)}</Badge>
                    <Badge variant="secondary">
                      {l.quantity} {l.unit} ({formatKg(l.estimated_weight_kg)})
                    </Badge>
                  </div>

                  <p className="text-xs text-muted-foreground">
                    Pickup window: {formatDateTime(l.pickup_window_start)} –{" "}
                    {formatDateTime(l.pickup_window_end)}
                  </p>
                  {l.description && (
                    <p className="text-sm text-muted-foreground line-clamp-2">
                      {l.description}
                    </p>
                  )}

                  <Button
                    className="w-full"
                    disabled={claimingId === l.id}
                    onClick={() => handleClaim(l.id)}
                  >
                    {claimingId === l.id && (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    )}
                    Claim donation
                  </Button>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
