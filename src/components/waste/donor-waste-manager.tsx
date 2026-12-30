"use client";

import { useState } from "react";
import { Plus, Recycle, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { wasteRequestSchema } from "@/lib/validators/schemas";
import { formatDateTime, formatKg, formatLabel } from "@/lib/utils";
import type {
  InventoryItem,
  QuantityUnit,
  WasteCategory,
  WasteRequest,
} from "@/types/database";
import { LeafletMap } from "@/components/maps/leaflet-map";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertBox } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";

function toLocalInput(date: Date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function DonorWasteManager({
  requesterId,
  defaultArea,
  defaultPhone,
  defaultAddress,
  initialRequests,
  prefillItem,
}: {
  requesterId: string;
  defaultArea: string;
  defaultPhone: string;
  defaultAddress: string;
  initialRequests: WasteRequest[];
  prefillItem: InventoryItem | null;
}) {
  const [requests, setRequests] = useState<WasteRequest[]>(initialRequests);
  const [showForm, setShowForm] = useState(Boolean(prefillItem));
  const [title, setTitle] = useState(prefillItem ? `Spoiled: ${prefillItem.name}` : "");
  const [category, setCategory] = useState<WasteCategory>("spoiled_produce");
  const [quantity, setQuantity] = useState(prefillItem ? String(prefillItem.quantity) : "5");
  const [unit, setUnit] = useState<QuantityUnit>(prefillItem?.unit ?? "kg");
  const [weightKg, setWeightKg] = useState(
    prefillItem ? String(prefillItem.estimated_weight_kg) : "5"
  );
  const [description, setDescription] = useState(prefillItem?.notes ?? "");
  const [areaLabel, setAreaLabel] = useState(defaultArea || "Koramangala");
  const [address, setAddress] = useState(defaultAddress);
  const [phone, setPhone] = useState(defaultPhone);
  const [start, setStart] = useState(toLocalInput(new Date()));
  const [end, setEnd] = useState(toLocalInput(new Date(Date.now() + 6 * 3600000)));
  const [picked, setPicked] = useState<[number, number]>([12.9352, 77.6245]);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);

    const parsed = wasteRequestSchema.safeParse({
      inventory_item_id: prefillItem?.id ?? null,
      title,
      waste_category: category,
      quantity,
      unit,
      estimated_weight_kg: weightKg,
      description: description || null,
      pickup_window_start: new Date(start).toISOString(),
      pickup_window_end: new Date(end).toISOString(),
      pickup_area_label: areaLabel,
      pickup_lat: picked[0],
      pickup_lng: picked[1],
      exact_address: address,
      contact_phone: phone,
    });

    if (!parsed.success) {
      setMsg({ type: "error", text: parsed.error.issues[0]?.message ?? "Check form fields." });
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();
      const d = parsed.data;
      const { data: created, error: insErr } = await supabase
        .from("waste_requests")
        .insert({
          inventory_item_id: d.inventory_item_id,
          requester_id: requesterId,
          title: d.title,
          waste_category: d.waste_category,
          quantity: d.quantity,
          unit: d.unit,
          estimated_weight_kg: d.estimated_weight_kg,
          description: d.description,
          pickup_window_start: d.pickup_window_start,
          pickup_window_end: d.pickup_window_end,
          pickup_area_label: d.pickup_area_label,
          pickup_location: `SRID=4326;POINT(${d.pickup_lng} ${d.pickup_lat})`,
        })
        .select("*")
        .single();
      if (insErr) throw insErr;

      await supabase.from("waste_private_details").insert({
        waste_request_id: created.id,
        exact_address: d.exact_address,
        contact_phone: d.contact_phone,
      });

      if (prefillItem) {
        await supabase
          .from("inventory_items")
          .update({ status: "sent_to_waste" })
          .eq("id", prefillItem.id);
      }

      setRequests((prev) => [created as WasteRequest, ...prev]);
      setShowForm(false);
      setTitle("");
      setMsg({ type: "success", text: "Waste pickup request submitted to approved processors." });
    } catch (err: unknown) {
      setMsg({ type: "error", text: (err as Error).message || "Failed to submit waste request." });
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Biodegradable Waste Routing</h1>
          <p className="text-sm text-muted-foreground">
            Safely divert expired or spoiled food to composting, biogas, or animal feed units.
          </p>
        </div>
        <Button onClick={() => setShowForm((s) => !s)}>
          <Plus className="h-4 w-4" />
          {showForm ? "Close form" : "New waste request"}
        </Button>
      </div>

      {msg && (
        <AlertBox variant={msg.type === "success" ? "success" : "error"}>
          {msg.text}
        </AlertBox>
      )}

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>Request Waste Pickup</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label>Title</Label>
                  <Input value={title} onChange={(e) => setTitle(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Waste Category</Label>
                  <Select value={category} onChange={(e) => setCategory(e.target.value as WasteCategory)}>
                    <option value="organic_cooked">Organic Cooked</option>
                    <option value="spoiled_produce">Spoiled Produce</option>
                    <option value="expired_packaged">Expired Packaged</option>
                    <option value="dairy_waste">Dairy Waste</option>
                    <option value="mixed_biodegradable">Mixed Biodegradable</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Quantity</Label>
                  <Input type="number" step="0.01" value={quantity} onChange={(e) => setQuantity(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Unit</Label>
                  <Select value={unit} onChange={(e) => setUnit(e.target.value as QuantityUnit)}>
                    <option value="kg">kg</option>
                    <option value="g">g</option>
                    <option value="l">l</option>
                    <option value="packs">packs</option>
                    <option value="meals">meals</option>
                    <option value="pieces">pieces</option>
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Est. Weight (kg)</Label>
                  <Input type="number" step="0.01" value={weightKg} onChange={(e) => setWeightKg(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Public Area Label</Label>
                  <Input value={areaLabel} onChange={(e) => setAreaLabel(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Pickup Start</Label>
                  <Input type="datetime-local" value={start} onChange={(e) => setStart(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Pickup End</Label>
                  <Input type="datetime-local" value={end} onChange={(e) => setEnd(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Exact Address (private)</Label>
                  <Input value={address} onChange={(e) => setAddress(e.target.value)} required />
                </div>
                <div className="space-y-1.5">
                  <Label>Contact Phone (private)</Label>
                  <Input value={phone} onChange={(e) => setPhone(e.target.value)} required />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>Notes</Label>
                <Textarea value={description} onChange={(e) => setDescription(e.target.value)} />
              </div>
              <LeafletMap
                center={picked}
                pickedLocation={picked}
                onPickLocation={(lat, lng) => setPicked([lat, lng])}
                className="h-52"
              />
              <Button type="submit" disabled={saving}>
                {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                Submit waste pickup request
              </Button>
            </form>
          </CardContent>
        </Card>
      )}

      {requests.length === 0 ? (
        <EmptyState
          icon={<Recycle className="h-6 w-6" />}
          title="No waste requests yet"
          description="Route spoiled or expired food here instead of sending it to landfill."
        />
      ) : (
        <div className="space-y-3">
          {requests.map((w) => (
            <Card key={w.id}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold">{w.title}</h3>
                    <Badge
                      variant={
                        w.status === "processed"
                          ? "success"
                          : w.status === "cancelled"
                          ? "danger"
                          : "warning"
                      }
                    >
                      {formatLabel(w.status)}
                    </Badge>
                    {w.processing_method && (
                      <Badge variant="outline">{formatLabel(w.processing_method)}</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatLabel(w.waste_category)} • {formatKg(w.estimated_weight_kg)} •{" "}
                    {w.pickup_area_label}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Window: {formatDateTime(w.pickup_window_start)} –{" "}
                    {formatDateTime(w.pickup_window_end)}
                  </p>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
