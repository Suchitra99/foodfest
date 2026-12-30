"use client";

import { useEffect, useState } from "react";
import { Plus, Loader2, KeyRound, Truck, HeartHandshake, XCircle } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { donationSchema } from "@/lib/validators/schemas";
import { isEligibleForDonation } from "@/lib/expiry";
import { formatDateTime, formatKg, formatLabel, getPhotoUrl } from "@/lib/utils";
import type {
  DonationListing,
  DonorType,
  InventoryItem,
  Profile,
} from "@/types/database";
import { LeafletMap } from "@/components/maps/leaflet-map";
import { DonationStatusBadge, StatusTimeline } from "./status-timeline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertBox } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";

function toLocalInput(date: Date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function DonorDonationsManager({
  donorId,
  donorType,
  defaultArea,
  defaultPhone,
  defaultAddress,
  eligibleInventory,
  initialDonations,
  deliveryAgents,
  preselectedItemId,
}: {
  donorId: string;
  donorType: DonorType | null;
  defaultArea: string;
  defaultPhone: string;
  defaultAddress: string;
  eligibleInventory: InventoryItem[];
  initialDonations: DonationListing[];
  deliveryAgents: Array<Pick<Profile, "id" | "display_name" | "vehicle_type" | "area_label">>;
  preselectedItemId: string | null;
}) {
  const [donations, setDonations] = useState<DonationListing[]>(initialDonations);
  const [showForm, setShowForm] = useState(Boolean(preselectedItemId));
  const [selectedItemId, setSelectedItemId] = useState(
    preselectedItemId ?? eligibleInventory[0]?.id ?? ""
  );
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [handoverTemp, setHandoverTemp] = useState("");
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [areaLabel, setAreaLabel] = useState(defaultArea || "Koramangala");
  const [exactAddress, setExactAddress] = useState(defaultAddress);
  const [landmark, setLandmark] = useState("");
  const [phone, setPhone] = useState(defaultPhone);
  const [instructions, setInstructions] = useState("");
  const [pickupStart, setPickupStart] = useState(toLocalInput(new Date()));
  const [pickupEnd, setPickupEnd] = useState(
    toLocalInput(new Date(Date.now() + 2 * 3600000))
  );
  const [picked, setPicked] = useState<[number, number]>([12.9352, 77.6245]);

  // Safety checklist
  const [noSpoilage, setNoSpoilage] = useState(false);
  const [hygienic, setHygienic] = useState(false);
  const [tempOk, setTempOk] = useState(false);
  const [timeOk, setTimeOk] = useState(false);
  const [labelOk, setLabelOk] = useState(false);

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [otpMap, setOtpMap] = useState<Record<string, string>>({});
  const [agentChoice, setAgentChoice] = useState<Record<string, string>>({});

  const selectedItem = eligibleInventory.find((i) => i.id === selectedItemId);

  useEffect(() => {
    if (selectedItem) {
      setTitle(`${selectedItem.name} (${selectedItem.quantity} ${selectedItem.unit})`);
      const maxEnd = Math.min(
        new Date(selectedItem.expiry_at).getTime() - 15 * 60000,
        Date.now() + 3 * 3600000
      );
      if (maxEnd > Date.now() + 15 * 60000) {
        setPickupEnd(toLocalInput(new Date(maxEnd)));
      }
    }
  }, [selectedItem]);

  // Realtime live updates on donor's listings
  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`donor-donations-${donorId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "donation_listings",
          filter: `donor_id=eq.${donorId}`,
        },
        (payload) => {
          const updated = payload.new as DonationListing;
          setDonations((prev) =>
            prev.map((d) => (d.id === updated.id ? updated : d))
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [donorId]);

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    if (!selectedItem) {
      setError("Select a safe inventory item to donate first.");
      return;
    }

    const eligibility = isEligibleForDonation({
      expiryAt: selectedItem.expiry_at,
      category: selectedItem.category,
      donorType,
      isSealedPackaged: selectedItem.is_sealed_packaged,
      hasOriginalLabel: selectedItem.has_original_label,
    });
    if (!eligibility.eligible) {
      setError(eligibility.reason || "Item is not eligible for donation.");
      return;
    }

    if (!photoFile) {
      setError("Please upload a clear photo of the surplus food.");
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const ext = photoFile.name.split(".").pop() || "jpg";
      const photoPath = `${donorId}/${crypto.randomUUID()}.${ext}`;

      const { error: uploadErr } = await supabase.storage
        .from("food-photos")
        .upload(photoPath, photoFile, { contentType: photoFile.type });
      if (uploadErr) throw uploadErr;

      const parsed = donationSchema.safeParse({
        inventory_item_id: selectedItem.id,
        title,
        description: description || null,
        category: selectedItem.category,
        diet_type: selectedItem.diet_type,
        quantity: selectedItem.quantity,
        unit: selectedItem.unit,
        estimated_weight_kg: selectedItem.estimated_weight_kg,
        storage_condition: selectedItem.storage_condition,
        is_sealed_packaged: selectedItem.is_sealed_packaged,
        has_original_label: selectedItem.has_original_label,
        date_type: selectedItem.date_type,
        prepared_at: selectedItem.prepared_at,
        expiry_at: selectedItem.expiry_at,
        handover_temp_c: handoverTemp ? Number(handoverTemp) : null,
        photo_path: photoPath,
        pickup_window_start: new Date(pickupStart).toISOString(),
        pickup_window_end: new Date(pickupEnd).toISOString(),
        pickup_area_label: areaLabel,
        pickup_lat: picked[0],
        pickup_lng: picked[1],
        exact_address: exactAddress,
        landmark: landmark || null,
        contact_phone: phone,
        pickup_instructions: instructions || null,
        safety_checklist: {
          no_spoilage: noSpoilage,
          hygienic_packaging: hygienic,
          temp_maintained: tempOk,
          accurate_time: timeOk,
          label_intact: labelOk,
        },
      });

      if (!parsed.success) {
        throw new Error(parsed.error.issues[0]?.message ?? "Validation failed.");
      }

      const d = parsed.data;
      const { data: created, error: insErr } = await supabase
        .from("donation_listings")
        .insert({
          inventory_item_id: d.inventory_item_id,
          donor_id: donorId,
          title: d.title,
          description: d.description,
          category: d.category,
          diet_type: d.diet_type,
          quantity: d.quantity,
          unit: d.unit,
          estimated_weight_kg: d.estimated_weight_kg,
          storage_condition: d.storage_condition,
          is_sealed_packaged: d.is_sealed_packaged,
          has_original_label: d.has_original_label,
          date_type: d.date_type,
          prepared_at: d.prepared_at,
          expiry_at: d.expiry_at,
          handover_temp_c: d.handover_temp_c,
          photo_path: d.photo_path,
          pickup_window_start: d.pickup_window_start,
          pickup_window_end: d.pickup_window_end,
          pickup_area_label: d.pickup_area_label,
          pickup_location: `SRID=4326;POINT(${d.pickup_lng} ${d.pickup_lat})`,
          safety_checklist_confirmed: true,
          safety_checklist_json: d.safety_checklist,
        })
        .select("*")
        .single();

      if (insErr) throw insErr;

      // Store private address & phone separately (party-only RLS)
      const { error: privErr } = await supabase
        .from("donation_private_details")
        .insert({
          donation_id: created.id,
          exact_address: d.exact_address,
          landmark: d.landmark,
          contact_phone: d.contact_phone,
          pickup_instructions: d.pickup_instructions,
          exact_location: `SRID=4326;POINT(${d.pickup_lng} ${d.pickup_lat})`,
        });
      if (privErr) throw privErr;

      // Mark inventory item as reserved
      await supabase
        .from("inventory_items")
        .update({ status: "reserved_for_donation" })
        .eq("id", selectedItem.id);

      setDonations((prev) => [created as DonationListing, ...prev]);
      setShowForm(false);
      setNoSpoilage(false);
      setHygienic(false);
      setTempOk(false);
      setTimeOk(false);
      setLabelOk(false);
      setPhotoFile(null);
      setSuccess("Donation listed! Nearby approved recipients can now see and claim it.");
    } catch (err: unknown) {
      setError((err as Error).message || "Could not create donation listing.");
    } finally {
      setSaving(false);
    }
  }

  async function generatePickupOtp(donationId: string) {
    setError(null);
    const supabase = createClient();
    const { data, error: rpcErr } = await supabase.rpc("generate_handover_otp", {
      p_donation_id: donationId,
      p_purpose: "pickup",
    });
    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }
    setOtpMap((prev) => ({ ...prev, [donationId]: String(data) }));
  }

  async function assignAgent(donationId: string) {
    const agentId = agentChoice[donationId];
    if (!agentId) return;
    setError(null);
    const supabase = createClient();
    const { data, error: rpcErr } = await supabase.rpc("assign_delivery_agent", {
      p_donation_id: donationId,
      p_agent_id: agentId,
    });
    if (rpcErr) {
      setError(rpcErr.message);
      return;
    }
    setDonations((prev) =>
      prev.map((d) => (d.id === donationId ? (data as DonationListing) : d))
    );
    setSuccess("Delivery agent assigned!");
  }

  async function cancelDonation(donationId: string) {
    setError(null);
    const supabase = createClient();
    const { data, error: upErr } = await supabase
      .from("donation_listings")
      .update({
        status: "cancelled",
        cancelled_by: donorId,
        cancelled_at: new Date().toISOString(),
        cancellation_reason: "Cancelled by donor",
      })
      .eq("id", donationId)
      .select("*")
      .single();
    if (upErr) {
      setError(upErr.message);
      return;
    }
    setDonations((prev) =>
      prev.map((d) => (d.id === donationId ? (data as DonationListing) : d))
    );
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">My Donations</h1>
          <p className="text-sm text-muted-foreground">
            List safe surplus food with photo, pickup window, and FSSAI safety confirmation.
          </p>
        </div>
        <Button onClick={() => setShowForm((s) => !s)}>
          <Plus className="h-4 w-4" />
          {showForm ? "Close form" : "New donation"}
        </Button>
      </div>

      {success && <AlertBox variant="success">{success}</AlertBox>}
      {error && <AlertBox variant="error">{error}</AlertBox>}

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>Create Donation Listing</CardTitle>
            <CardDescription>
              Expired items and household cooked meals are automatically blocked for safety.
            </CardDescription>
          </CardHeader>
          <CardContent>
            {eligibleInventory.length === 0 ? (
              <AlertBox variant="warning">
                No eligible food items found in your inventory. Add an unexpired item
                {donorType === "household" ? " (sealed & packaged with original label)" : ""}{" "}
                in Inventory first.
              </AlertBox>
            ) : (
              <form onSubmit={handleCreate} className="space-y-4">
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Select Eligible Inventory Item</Label>
                    <Select
                      value={selectedItemId}
                      onChange={(e) => setSelectedItemId(e.target.value)}
                    >
                      {eligibleInventory.map((it) => (
                        <option key={it.id} value={it.id}>
                          {it.name} — {it.quantity} {it.unit} (exp{" "}
                          {formatDateTime(it.expiry_at)})
                        </option>
                      ))}
                    </Select>
                  </div>
                  <div className="space-y-1.5">
                    <Label>Listing Title</Label>
                    <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Pickup Window Start</Label>
                    <Input
                      type="datetime-local"
                      value={pickupStart}
                      onChange={(e) => setPickupStart(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Pickup Window End (must be before expiry)</Label>
                    <Input
                      type="datetime-local"
                      value={pickupEnd}
                      onChange={(e) => setPickupEnd(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Food Photo (required)</Label>
                    <Input
                      type="file"
                      accept="image/jpeg,image/png,image/webp"
                      onChange={(e) => setPhotoFile(e.target.files?.[0] ?? null)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Handover Temp °C (FSSAI Schedule II, optional)</Label>
                    <Input
                      type="number"
                      step="0.1"
                      placeholder="e.g., 63 for hot, 4 for chilled"
                      value={handoverTemp}
                      onChange={(e) => setHandoverTemp(e.target.value)}
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Description / Handling Notes</Label>
                  <Textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Packaging details, allergens, serving guidance…"
                  />
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Public Area Label (visible to all NGOs)</Label>
                    <Input
                      value={areaLabel}
                      onChange={(e) => setAreaLabel(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Contact Phone (private — party-only)</Label>
                    <Input
                      value={phone}
                      onChange={(e) => setPhone(e.target.value)}
                      required
                    />
                  </div>
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <Label>Exact Pickup Address (private — party-only)</Label>
                    <Input
                      value={exactAddress}
                      onChange={(e) => setExactAddress(e.target.value)}
                      required
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label>Landmark / Gate Instructions</Label>
                    <Input
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      placeholder="Opposite park / rear gate"
                    />
                  </div>
                </div>

                <div className="space-y-1.5">
                  <Label>Pickup Instructions (private)</Label>
                  <Input
                    value={instructions}
                    onChange={(e) => setInstructions(e.target.value)}
                    placeholder="Bring insulated container"
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Pin Pickup Location on Map (click to adjust)</Label>
                  <LeafletMap
                    center={picked}
                    pickedLocation={picked}
                    onPickLocation={(lat, lng) => setPicked([lat, lng])}
                    className="h-56"
                  />
                </div>

                {/* Mandatory FSSAI-aligned Food Safety Checklist */}
                <div className="rounded-xl border border-amber-200 bg-amber-50/70 p-4 space-y-2.5">
                  <p className="text-sm font-semibold text-amber-900">
                    Mandatory Food Safety Checklist (FSSAI Surplus Food 2019)
                  </p>
                  <label className="flex items-start gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={noSpoilage}
                      onChange={(e) => setNoSpoilage(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-primary"
                    />
                    <span>Food has no off-odor, mold, discoloration, or visible spoilage.</span>
                  </label>
                  <label className="flex items-start gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={hygienic}
                      onChange={(e) => setHygienic(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-primary"
                    />
                    <span>Stored in clean, covered, food-grade containers or unbroken factory seals.</span>
                  </label>
                  <label className="flex items-start gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={tempOk}
                      onChange={(e) => setTempOk(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-primary"
                    />
                    <span>Safe temperature maintained (chilled &lt;7°C or hot-held ≥60°C for cooked food).</span>
                  </label>
                  <label className="flex items-start gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={timeOk}
                      onChange={(e) => setTimeOk(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-primary"
                    />
                    <span>All expiry, preparation, and safe-until times entered are accurate.</span>
                  </label>
                  <label className="flex items-start gap-2 text-sm cursor-pointer">
                    <input
                      type="checkbox"
                      checked={labelOk}
                      onChange={(e) => setLabelOk(e.target.checked)}
                      className="mt-0.5 h-4 w-4 accent-primary"
                    />
                    <span>For packaged items, original manufacturer label is intact and untampered.</span>
                  </label>
                </div>

                <Button type="submit" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Publish donation listing
                </Button>
              </form>
            )}
          </CardContent>
        </Card>
      )}

      {donations.length === 0 ? (
        <EmptyState
          icon={<HeartHandshake className="h-6 w-6" />}
          title="No donations yet"
          description="List safe surplus food from your inventory so nearby NGOs can claim and distribute it."
        />
      ) : (
        <div className="space-y-3">
          {donations.map((d) => {
            const img = getPhotoUrl(d.photo_path);
            return (
              <Card key={d.id}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row gap-4 justify-between">
                    <div className="flex gap-3 min-w-0">
                      {img ? (
                        <img
                          src={img}
                          alt={d.title}
                          className="h-16 w-16 rounded-lg object-cover border shrink-0"
                        />
                      ) : (
                        <div className="flex h-16 w-16 items-center justify-center rounded-lg bg-secondary text-primary shrink-0">
                          <HeartHandshake className="h-6 w-6" />
                        </div>
                      )}
                      <div className="space-y-1 min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="font-semibold truncate">{d.title}</h3>
                          <DonationStatusBadge status={d.status} />
                        </div>
                        <p className="text-xs text-muted-foreground">
                          {d.quantity} {d.unit} ({formatKg(d.estimated_weight_kg)}) •{" "}
                          {formatLabel(d.diet_type)} • {d.pickup_area_label}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Pickup: {formatDateTime(d.pickup_window_start)} –{" "}
                          {formatDateTime(d.pickup_window_end)}
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-col gap-2 shrink-0">
                      {d.status === "claimed" && deliveryAgents.length > 0 && (
                        <div className="flex items-center gap-2">
                          <Select
                            className="h-8 text-xs w-44"
                            value={agentChoice[d.id] ?? ""}
                            onChange={(e) =>
                              setAgentChoice((prev) => ({
                                ...prev,
                                [d.id]: e.target.value,
                              }))
                            }
                          >
                            <option value="">Choose agent…</option>
                            {deliveryAgents.map((a) => (
                              <option key={a.id} value={a.id}>
                                {a.display_name} ({a.vehicle_type || "Agent"})
                              </option>
                            ))}
                          </Select>
                          <Button size="sm" onClick={() => assignAgent(d.id)}>
                            <Truck className="h-3.5 w-3.5" /> Assign
                          </Button>
                        </div>
                      )}

                      {d.status === "assigned" && (
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => generatePickupOtp(d.id)}
                          >
                            <KeyRound className="h-3.5 w-3.5" /> Pickup OTP
                          </Button>
                          {otpMap[d.id] && (
                            <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-mono text-sm font-bold text-emerald-800 tracking-widest">
                              {otpMap[d.id]}
                            </span>
                          )}
                        </div>
                      )}

                      {(d.status === "listed" || d.status === "claimed") && (
                        <Button
                          size="sm"
                          variant="ghost"
                          className="text-rose-700 hover:text-rose-800 justify-start sm:justify-end"
                          onClick={() => cancelDonation(d.id)}
                        >
                          <XCircle className="h-3.5 w-3.5" /> Cancel
                        </Button>
                      )}
                    </div>
                  </div>

                  <StatusTimeline status={d.status} />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
