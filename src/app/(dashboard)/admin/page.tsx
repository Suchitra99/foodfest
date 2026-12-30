import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { formatKg } from "@/lib/utils";
import type { AdminAnalytics } from "@/types/database";
import { AnalyticsCharts } from "@/components/admin/analytics-charts";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";

export default async function AdminOverviewPage() {
  const supabase = await createClient();

  const [{ data: analytics }, { data: donations }] = await Promise.all([
    supabase.from("v_admin_analytics").select("*").single(),
    supabase.from("donation_listings").select("status"),
  ]);

  const stats = (analytics as AdminAnalytics | null) ?? {
    kg_saved: 0,
    donations_completed: 0,
    active_listings: 0,
    kg_sent_to_waste: 0,
    pending_approvals: 0,
    open_reports: 0,
  };

  const countBy = (statuses: string[]) =>
    (donations ?? []).filter((d) => statuses.includes(d.status)).length;

  const statusCounts = [
    { name: "Listed", count: countBy(["listed"]), color: "#0284c7" },
    { name: "In Transit", count: countBy(["claimed", "assigned", "picked_up", "delivered"]), color: "#d97706" },
    { name: "Confirmed", count: countBy(["confirmed"]), color: "#059669" },
    { name: "Expired/Canc", count: countBy(["expired", "cancelled"]), color: "#e11d48" },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Admin Analytics</h1>
          <p className="text-sm text-muted-foreground">
            Track platform impact, approvals, safety reports, and FSSAI Schedule II logs.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/admin/approvals">
            <Button variant="outline" size="sm">
              Approvals ({stats.pending_approvals})
            </Button>
          </Link>
          <Link href="/admin/reports">
            <Button variant="outline" size="sm">
              Reports ({stats.open_reports})
            </Button>
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="border-l-4 border-l-emerald-500">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Food Saved</p>
            <p className="text-2xl font-bold text-emerald-700 mt-1">
              {formatKg(stats.kg_saved)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Donations Completed</p>
            <p className="text-2xl font-bold mt-1">{stats.donations_completed}</p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-amber-500">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Sent to Waste Processing</p>
            <p className="text-2xl font-bold text-amber-700 mt-1">
              {formatKg(stats.kg_sent_to_waste)}
            </p>
          </CardContent>
        </Card>
        <Card className="border-l-4 border-l-sky-500">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Active Listings</p>
            <p className="text-2xl font-bold text-sky-700 mt-1">{stats.active_listings}</p>
          </CardContent>
        </Card>
      </div>

      <AnalyticsCharts
        kgSaved={Number(stats.kg_saved)}
        kgWaste={Number(stats.kg_sent_to_waste)}
        statusCounts={statusCounts}
      />
    </div>
  );
}
