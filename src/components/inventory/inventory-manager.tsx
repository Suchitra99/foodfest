"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Trash2, HeartHandshake, Recycle, Package, Loader2, Search } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { inventorySchema } from "@/lib/validators/schemas";
import {
  estimateWeightKg,
  FRESHNESS_STYLES,
  getFreshnessState,
  isEligibleForDonation,
} from "@/lib/expiry";
import { formatDateTime, formatKg, formatLabel } from "@/lib/utils";
import type {
  DateType,
  DietType,
  DonorType,
  FoodCategory,
  FreshnessState,
  InventoryItem,
  QuantityUnit,
  StorageCondition,
} from "@/types/database";
import { ExpiryBadge } from "./expiry-badge";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertBox } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";

const CATEGORIES: FoodCategory[] = [
  "cooked_meal",
  "dairy",
  "bakery",
  "fruits_vegetables",
  "grains_pulses",
  "packaged_dry",
  "beverages",
  "frozen",
  "meat_seafood",
  "other",
];

const UNITS: QuantityUnit[] = ["kg", "g", "l", "ml", "pieces", "packs", "meals"];
const STORAGE: StorageCondition[] = ["ambient", "refrigerated", "frozen", "hot_held"];
const DIETS: DietType[] = ["veg", "non_veg", "egg", "vegan"];

function toLocalInput(date: Date) {
  const offset = date.getTimezoneOffset() * 60000;
  return new Date(date.getTime() - offset).toISOString().slice(0, 16);
}

export function InventoryManager({
  ownerId,
  donorType,
  initialItems,
}: {
  ownerId: string;
  donorType: DonorType | null;
  initialItems: InventoryItem[];
}) {
  const [items, setItems] = useState<InventoryItem[]>(initialItems);
  const [showForm, setShowForm] = useState(false);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<"all" | FreshnessState>("all");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Form state
  const [name, setName] = useState("");
  const [category, setCategory] = useState<FoodCategory>(
    donorType === "household" ? "packaged_dry" : "cooked_meal"
  );
  const [dietType, setDietType] = useState<DietType>("veg");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState<QuantityUnit>("packs");
  const [weightKg, setWeightKg] = useState("0.4");
  const [storage, setStorage] = useState<StorageCondition>("ambient");
  const [isSealed, setIsSealed] = useState(donorType === "household");
  const [hasLabel, setHasLabel] = useState(donorType === "household");
  const [dateType, setDateType] = useState<DateType>("use_by");
  const [expiryDate, setExpiryDate] = useState(
    new Date(Date.now() + 2 * 86400000).toISOString().slice(0, 10)
  );
  const [preparedAt, setPreparedAt] = useState(toLocalInput(new Date()));
  const [safeUntil, setSafeUntil] = useState(
    toLocalInput(new Date(Date.now() + 4 * 3600000))
  );
  const [batchNumber, setBatchNumber] = useState("");
  const [tempC, setTempC] = useState("");
  const [notes, setNotes] = useState("");

  function handleQtyOrUnitChange(nextQty: string, nextUnit: QuantityUnit) {
    setQuantity(nextQty);
    setUnit(nextUnit);
    const num = Number(nextQty);
    if (num > 0) setWeightKg(String(estimateWeightKg(num, nextUnit)));
  }

  function handleCategoryChange(next: FoodCategory) {
    setCategory(next);
    if (next === "cooked_meal") {
      setDateType("safe_until");
      setStorage("hot_held");
      setUnit("meals");
      setIsSealed(false);
      setHasLabel(false);
    } else if (dateType === "safe_until") {
      setDateType("use_by");
    }
  }

  async function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const parsed = inventorySchema.safeParse({
      name,
      category,
      diet_type: dietType,
      quantity,
      unit,
      estimated_weight_kg: weightKg,
      storage_condition: storage,
      is_sealed_packaged: isSealed,
      has_original_label: hasLabel,
      date_type: category === "cooked_meal" ? "safe_until" : dateType,
      expiry_date: category === "cooked_meal" ? null : expiryDate,
      prepared_at:
        category === "cooked_meal" ? new Date(preparedAt).toISOString() : null,
      safe_until:
        category === "cooked_meal" ? new Date(safeUntil).toISOString() : null,
      batch_number: batchNumber || null,
      storage_temp_c: tempC ? Number(tempC) : null,
      notes: notes || null,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Check form fields.");
      return;
    }

    const expiryAt =
      parsed.data.category === "cooked_meal"
        ? parsed.data.safe_until!
        : new Date(`${parsed.data.expiry_date}T23:59:59+05:30`).toISOString();

    setSaving(true);
    try {
      const supabase = createClient();
      const { data, error: insertErr } = await supabase
        .from("inventory_items")
        .insert({
          owner_id: ownerId,
          ...parsed.data,
          expiry_at: expiryAt,
        })
        .select("*")
        .single();

      if (insertErr) throw insertErr;

      setItems((prev) => [data as InventoryItem, ...prev]);
      setName("");
      setBatchNumber("");
      setTempC("");
      setNotes("");
      setShowForm(false);
      setSuccess("Food item added to your inventory.");
    } catch (err: unknown) {
      setError((err as Error).message || "Could not add item.");
    } finally {
      setSaving(false);
    }
  }

  async function handleStatusUpdate(id: string, status: "consumed" | "discarded") {
    const supabase = createClient();
    const { data, error: upErr } = await supabase
      .from("inventory_items")
      .update({ status })
      .eq("id", id)
      .select("*")
      .single();
    if (!upErr && data) {
      setItems((prev) => prev.map((it) => (it.id === id ? (data as InventoryItem) : it)));
    }
  }

  async function handleDelete(id: string) {
    const supabase = createClient();
    const { error: delErr } = await supabase.from("inventory_items").delete().eq("id", id);
    if (!delErr) {
      setItems((prev) => prev.filter((it) => it.id !== id));
    }
  }

  const filtered = useMemo(() => {
    return items
      .filter((it) =>
        it.name.toLowerCase().includes(search.trim().toLowerCase())
      )
      .filter((it) =>
        filter === "all" ? true : getFreshnessState(it.expiry_at, it.category) === filter
      )
      .sort(
        (a, b) => new Date(a.expiry_at).getTime() - new Date(b.expiry_at).getTime()
      );
  }, [items, search, filter]);

  const counts = useMemo(() => {
    const active = items.filter((i) => i.status === "available");
    return {
      fresh: active.filter((i) => getFreshnessState(i.expiry_at, i.category) === "fresh").length,
      soon: active.filter((i) => getFreshnessState(i.expiry_at, i.category) === "expiring_soon").length,
      expired: active.filter((i) => getFreshnessState(i.expiry_at, i.category) === "expired").length,
    };
  }, [items]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Food Inventory</h1>
          <p className="text-sm text-muted-foreground">
            Track expiry dates with color-coded freshness status and alerts (3d / 1d / 2h cooked).
          </p>
        </div>
        <Button onClick={() => setShowForm((s) => !s)}>
          <Plus className="h-4 w-4" />
          {showForm ? "Close form" : "Add food item"}
        </Button>
      </div>

      {/* Summary pills */}
      <div className="grid grid-cols-3 gap-3">
        <Card className="border-l-4 border-l-emerald-500">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Fresh</p>
            <p className="text-2xl font-bold text-emerald-700">{counts.fresh}</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-amber-500">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Expiring Soon</p>
            <p className="text-2xl font-bold text-amber-700">{counts.soon}</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-rose-500">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Expired</p>
            <p className="text-2xl font-bold text-rose-700">{counts.expired}</p>
          </CardContent>
        </Card>
      </div>

      {success && <AlertBox variant="success">{success}</AlertBox>}
      {error && <AlertBox variant="error">{error}</AlertBox>}

      {showForm && (
        <Card>
          <CardHeader>
            <CardTitle>Record Food Item</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleCreate} className="space-y-4">
              {donorType === "household" && (
                <AlertBox variant="info">
                  Household donors may only donate <strong>sealed, packaged food with its original label</strong>. You can still track cooked food personally here.
                </AlertBox>
              )}

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                <div className="space-y-1.5 sm:col-span-2 lg:col-span-1">
                  <Label>Item Name</Label>
                  <Input
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g., Toned Milk Cartons"
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Category</Label>
                  <Select
                    value={category}
                    onChange={(e) => handleCategoryChange(e.target.value as FoodCategory)}
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>{formatLabel(c)}</option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Diet Type (FSSAI)</Label>
                  <Select value={dietType} onChange={(e) => setDietType(e.target.value as DietType)}>
                    {DIETS.map((d) => (
                      <option key={d} value={d}>{formatLabel(d)}</option>
                    ))}
                  </Select>
                </div>

                <div className="space-y-1.5">
                  <Label>Quantity</Label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0.01"
                    value={quantity}
                    onChange={(e) => handleQtyOrUnitChange(e.target.value, unit)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Unit</Label>
                  <Select
                    value={unit}
                    onChange={(e) => handleQtyOrUnitChange(quantity, e.target.value as QuantityUnit)}
                  >
                    {UNITS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </Select>
                </div>
                <div className="space-y-1.5">
                  <Label>Est. Weight (kg, for analytics)</Label>
                  <Input
                    type="number"
                    step="0.001"
                    min="0.001"
                    value={weightKg}
                    onChange={(e) => setWeightKg(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <Label>Storage Condition</Label>
                  <Select value={storage} onChange={(e) => setStorage(e.target.value as StorageCondition)}>
                    {STORAGE.map((s) => (
                      <option key={s} value={s}>{formatLabel(s)}</option>
                    ))}
                  </Select>
                </div>

                {category === "cooked_meal" ? (
                  <>
                    <div className="space-y-1.5">
                      <Label>Preparation Time</Label>
                      <Input
                        type="datetime-local"
                        value={preparedAt}
                        onChange={(e) => setPreparedAt(e.target.value)}
                        required
                      />
                    </div>
                    <div className="space-y-1.5">
                      <Label>Safe-Until Time (FSSAI: ~4h hot-held)</Label>
                      <Input
                        type="datetime-local"
                        value={safeUntil}
                        onChange={(e) => setSafeUntil(e.target.value)}
                        required
                      />
                    </div>
                  </>
                ) : (
                  <>
                    <div className="space-y-1.5">
                      <Label>Date Type</Label>
                      <Select value={dateType} onChange={(e) => setDateType(e.target.value as DateType)}>
                        <option value="use_by">Use-By (safety cutoff)</option>
                        <option value="best_before">Best-Before (quality date)</option>
                      </Select>
                    </div>
                    <div className="space-y-1.5">
                      <Label>Expiry Date</Label>
                      <Input
                        type="date"
                        value={expiryDate}
                        onChange={(e) => setExpiryDate(e.target.value)}
                        required
                      />
                    </div>
                  </>
                )}

                <div className="space-y-1.5">
                  <Label>Batch No. (optional, Schedule II)</Label>
                  <Input
                    value={batchNumber}
                    onChange={(e) => setBatchNumber(e.target.value)}
                    placeholder="e.g., B-2026-01"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label>Storage Temp °C (optional)</Label>
                  <Input
                    type="number"
                    step="0.1"
                    value={tempC}
                    onChange={(e) => setTempC(e.target.value)}
                    placeholder="e.g., 4 or 63"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 pt-1">
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isSealed}
                    onChange={(e) => setIsSealed(e.target.checked)}
                    className="h-4 w-4 rounded border-input accent-primary"
                  />
                  <span>Sealed & packaged</span>
                </label>
                <label className="flex items-center gap-2 text-sm cursor-pointer">
                  <input
                    type="checkbox"
                    checked={hasLabel}
                    onChange={(e) => setHasLabel(e.target.checked)}
                    className="h-4 w-4 rounded border-input accent-primary"
                  />
                  <span>Original untampered label intact</span>
                </label>
              </div>

              <div className="space-y-1.5">
                <Label>Notes (optional)</Label>
                <Textarea
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Allergens, handling instructions, etc."
                />
              </div>

              <div className="flex gap-2">
                <Button type="submit" disabled={saving}>
                  {saving && <Loader2 className="h-4 w-4 animate-spin" />}
                  Save item
                </Button>
                <Button type="button" variant="outline" onClick={() => setShowForm(false)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {/* Search & filter bar */}
      <div className="flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-9"
            placeholder="Search inventory items…"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-2 flex-wrap">
          {(["all", "fresh", "expiring_soon", "expired"] as const).map((f) => (
            <Button
              key={f}
              type="button"
              size="sm"
              variant={filter === f ? "default" : "outline"}
              onClick={() => setFilter(f)}
            >
              {f === "all" ? "All" : formatLabel(f)}
            </Button>
          ))}
        </div>
      </div>

      {/* Item List */}
      {filtered.length === 0 ? (
        <EmptyState
          icon={<Package className="h-6 w-6" />}
          title="No inventory items found"
          description="Add your first food item to start receiving automatic expiry alerts before it goes to waste."
          action={<Button onClick={() => setShowForm(true)}>Add food item</Button>}
        />
      ) : (
        <div className="grid gap-3">
          {filtered.map((item) => {
            const state = getFreshnessState(item.expiry_at, item.category);
            const borderClass = FRESHNESS_STYLES[state].borderClass;
            const eligibility = isEligibleForDonation({
              expiryAt: item.expiry_at,
              category: item.category,
              donorType,
              isSealedPackaged: item.is_sealed_packaged,
              hasOriginalLabel: item.has_original_label,
            });

            return (
              <Card key={item.id} className={`border-l-4 ${borderClass}`}>
                <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-1.5 min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="font-semibold text-base truncate">{item.name}</h3>
                      <ExpiryBadge expiryAt={item.expiry_at} category={item.category} />
                      <Badge variant="outline">{formatLabel(item.status)}</Badge>
                    </div>
                    <p className="text-xs text-muted-foreground">
                      {formatLabel(item.category)} • {formatLabel(item.diet_type)} •{" "}
                      <strong>
                        {item.quantity} {item.unit}
                      </strong>{" "}
                      ({formatKg(item.estimated_weight_kg)}) • {formatLabel(item.storage_condition)}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {formatLabel(item.date_type)}: {formatDateTime(item.expiry_at)}
                      {item.prepared_at && ` • Prepared: ${formatDateTime(item.prepared_at)}`}
                      {item.batch_number && ` • Batch: ${item.batch_number}`}
                    </p>
                    {item.status === "available" && !eligibility.eligible && (
                      <p className="text-xs text-rose-700 font-medium">{eligibility.reason}</p>
                    )}
                  </div>

                  {item.status === "available" && (
                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      {eligibility.eligible ? (
                        <Link href={`/donor/donations?fromItem=${item.id}`}>
                          <Button size="sm">
                            <HeartHandshake className="h-3.5 w-3.5" /> Donate
                          </Button>
                        </Link>
                      ) : (
                        <Link href={`/donor/waste?fromItem=${item.id}`}>
                          <Button size="sm" variant="destructive">
                            <Recycle className="h-3.5 w-3.5" /> Send to Waste
                          </Button>
                        </Link>
                      )}
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleStatusUpdate(item.id, "consumed")}
                      >
                        Used
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        aria-label="Delete item"
                        onClick={() => handleDelete(item.id)}
                      >
                        <Trash2 className="h-4 w-4 text-muted-foreground" />
                      </Button>
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
