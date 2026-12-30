"use client";

import { useState } from "react";
import { Loader2, MapPin } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import type { Profile, ProfilePrivateContact } from "@/types/database";
import { LeafletMap } from "@/components/maps/leaflet-map";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertBox } from "@/components/ui/alert";
import { SignOutButton } from "./sign-out-button";

export function SettingsForm({
  profile,
  privateContact,
}: {
  profile: Profile;
  privateContact: ProfilePrivateContact | null;
}) {
  const [displayName, setDisplayName] = useState(profile.display_name);
  const [orgName, setOrgName] = useState(profile.org_name ?? "");
  const [city, setCity] = useState(profile.city ?? "Bengaluru");
  const [areaLabel, setAreaLabel] = useState(profile.area_label ?? "");
  const [fssaiNo, setFssaiNo] = useState(profile.fssai_license_no ?? "");
  const [regNo, setRegNo] = useState(profile.registration_no ?? "");
  const [vehicleType, setVehicleType] = useState(profile.vehicle_type ?? "");
  const [phone, setPhone] = useState(privateContact?.phone ?? "");
  const [fullAddress, setFullAddress] = useState(privateContact?.full_address ?? "");
  const [landmark, setLandmark] = useState(privateContact?.landmark ?? "");
  const [coords, setCoords] = useState<[number, number]>([12.9352, 77.6245]);
  const [picked, setPicked] = useState<[number, number] | null>(null);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  function useCurrentLocation() {
    if (!navigator.geolocation) return;
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const next: [number, number] = [pos.coords.latitude, pos.coords.longitude];
        setCoords(next);
        setPicked(next);
      },
      () => {
        setMsg({ type: "error", text: "Location permission denied. Click directly on the map instead." });
      }
    );
  }

  async function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setSaving(true);
    setMsg(null);
    try {
      const supabase = createClient();
      const locWkt = picked ? `SRID=4326;POINT(${picked[1]} ${picked[0]})` : undefined;

      const { error: pErr } = await supabase
        .from("profiles")
        .update({
          display_name: displayName.trim(),
          org_name: orgName.trim() || null,
          city: city.trim(),
          area_label: areaLabel.trim(),
          fssai_license_no: fssaiNo.trim() || null,
          registration_no: regNo.trim() || null,
          vehicle_type: vehicleType.trim() || null,
          ...(locWkt ? { approx_location: locWkt } : {}),
        })
        .eq("id", profile.id);

      if (pErr) throw pErr;

      if (phone.trim().length >= 8 && fullAddress.trim().length >= 5) {
        const { error: cErr } = await supabase
          .from("profile_private_contacts")
          .upsert({
            user_id: profile.id,
            phone: phone.trim(),
            full_address: fullAddress.trim(),
            landmark: landmark.trim() || null,
            ...(locWkt ? { exact_location: locWkt } : {}),
          });
        if (cErr) throw cErr;
      }

      setMsg({ type: "success", text: "Profile and private contact saved." });
    } catch (err: unknown) {
      setMsg({ type: "error", text: (err as Error).message || "Failed to save settings." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Profile & Settings</h1>
        <p className="text-sm text-muted-foreground">
          Update your organization info, private contact details, and default map location.
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Account Details</CardTitle>
          <CardDescription>
            Phone number and exact street address are stored separately and shared only with parties involved in a donation or waste request.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-4">
            {msg && (
              <AlertBox variant={msg.type === "success" ? "success" : "error"}>
                {msg.text}
              </AlertBox>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label>Full Name</Label>
                <Input value={displayName} onChange={(e) => setDisplayName(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Organization Name (optional for households)</Label>
                <Input value={orgName} onChange={(e) => setOrgName(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>City</Label>
                <Input value={city} onChange={(e) => setCity(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Public Area / Neighborhood</Label>
                <Input value={areaLabel} onChange={(e) => setAreaLabel(e.target.value)} />
              </div>
              <div className="space-y-1.5">
                <Label>Private Phone</Label>
                <Input value={phone} onChange={(e) => setPhone(e.target.value)} required />
              </div>
              <div className="space-y-1.5">
                <Label>Landmark</Label>
                <Input value={landmark} onChange={(e) => setLandmark(e.target.value)} />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label>Private Full Address</Label>
              <Textarea value={fullAddress} onChange={(e) => setFullAddress(e.target.value)} required />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              {profile.role === "donor" && profile.donor_type !== "household" && (
                <div className="space-y-1.5">
                  <Label>FSSAI License No.</Label>
                  <Input value={fssaiNo} onChange={(e) => setFssaiNo(e.target.value)} />
                </div>
              )}
              {(profile.role === "recipient" || profile.role === "waste_processor") && (
                <div className="space-y-1.5">
                  <Label>Registration No.</Label>
                  <Input value={regNo} onChange={(e) => setRegNo(e.target.value)} />
                </div>
              )}
              {profile.role === "delivery_agent" && (
                <div className="space-y-1.5">
                  <Label>Vehicle Type</Label>
                  <Input value={vehicleType} onChange={(e) => setVehicleType(e.target.value)} />
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Map Pin (click map to update default location)</Label>
                <Button type="button" variant="outline" size="sm" onClick={useCurrentLocation}>
                  <MapPin className="h-3.5 w-3.5" /> Use GPS
                </Button>
              </div>
              <LeafletMap
                center={coords}
                pickedLocation={picked}
                onPickLocation={(lat, lng) => setPicked([lat, lng])}
                className="h-60"
              />
              {picked && (
                <p className="text-xs text-muted-foreground">
                  Selected coordinates: {picked[0].toFixed(5)}, {picked[1].toFixed(5)}
                </p>
              )}
            </div>

            <div className="flex items-center justify-between pt-2">
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Save changes
              </Button>
              <SignOutButton variant="outline" />
            </div>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
