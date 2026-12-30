import Link from "next/link";
import { redirect } from "next/navigation";
import { Package, HeartHandshake, Recycle, AlertTriangle, ArrowRight } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getFreshnessState } from "@/lib/expiry";
import { formatKg } from "@/lib/utils";
import type { InventoryItem, DonationListing } from "@/types/database";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { ExpiryBadge } from "@/components/inventory/expiry-badge";

export default async function DonorOverviewPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: inventory }, { data: donations }, { data: wasteCount }] =
    await Promise.all([
      supabase
        .from("inventory_items")
        .select("*")
        .eq("owner_id", user.id)
        .eq("status", "available")
        .order("expiry_at", { ascending: true }),
      supabase
        .from("donation_listings")
        .select("*")
        .eq("donor_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("waste_requests")
        .select("estimated_weight_kg")
        .eq("requester_id", user.id),
    ]);

  const items = (inventory ?? []) as InventoryItem[];
  const dons = (donations ?? []) as DonationListing[];
  const expiringSoon = items.filter(
    (i) => getFreshnessState(i.expiry_at, i.category) === "expiring_soon"
  );
  const expired = items.filter(
    (i) => getFreshnessState(i.expiry_at, i.category) === "expired"
  );
  const kgSaved = dons
    .filter((d) => d.status === "confirmed")
    .reduce((acc, d) => acc + Number(d.estimated_weight_kg), 0);
  const kgWaste = (wasteCount ?? []).reduce(
    (acc, w) => acc + Number(w.estimated_weight_kg),
    0
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Donor Dashboard</h1>
          <p className="text-sm text-muted-foreground">
            Monitor expiring food, share safe surplus, and route spoiled items responsibly.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/donor/inventory">
            <Button variant="outline" size="sm">
              <Package className="h-4 w-4" /> Inventory
            </Button>
          </Link>
          <Link href="/donor/donations">
            <Button size="sm">
              <HeartHandshake className="h-4 w-4" /> Donate food
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Active Inventory</p>
            <p className="text-2xl font-bold mt-1">{items.length}</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-amber-500">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Expiring Soon</p>
            <p className="text-2xl font-bold text-amber-700 mt-1">{expiringSoon.length}</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-emerald-500">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Food Donated</p>
            <p className="text-2xl font-bold text-emerald-700 mt-1">{formatKg(kgSaved)}</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-rose-500">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Sent to Waste Unit</p>
            <p className="text-2xl font-bold text-rose-700 mt-1">{formatKg(kgWaste)}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Needs Attention Soon
            </CardTitle>
            <Link href="/donor/inventory" className="text-xs text-primary font-medium hover:underline">
              View all
            </Link>
          </CardHeader>
          <CardContent className="space-y-2">
            {[...expired, ...expiringSoon].slice(0, 5).length === 0 ? (
              <p className="text-sm text-muted-foreground">
                Great job! No items are expiring soon or expired right now.
              </p>
            ) : (
              [...expired, ...expiringSoon].slice(0, 5).map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between rounded-lg border p-3 gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-medium truncate">{item.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {item.quantity} {item.unit}
                    </p>
                  </div>
                  <ExpiryBadge expiryAt={item.expiry_at} category={item.category} />
                </div>
              ))
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-base flex items-center gap-2">
              <Recycle className="h-4 w-4 text-primary" />
              Quick Actions
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            <Link
              href="/donor/inventory"
              className="flex items-center justify-between rounded-lg border p-3 hover:bg-muted transition-colors"
            >
              <span className="text-sm font-medium">Add food item to track expiry</span>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </Link>
            <Link
              href="/donor/donations"
              className="flex items-center justify-between rounded-lg border p-3 hover:bg-muted transition-colors"
            >
              <span className="text-sm font-medium">List safe surplus for donation</span>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </Link>
            <Link
              href="/donor/waste"
              className="flex items-center justify-between rounded-lg border p-3 hover:bg-muted transition-colors"
            >
              <span className="text-sm font-medium">Route spoiled food to waste processor</span>
              <ArrowRight className="h-4 w-4 text-muted-foreground" />
            </Link>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
