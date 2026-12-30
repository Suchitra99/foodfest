import Link from "next/link";
import {
  Leaf,
  Bell,
  MapPin,
  ShieldCheck,
  Truck,
  Recycle,
  ArrowRight,
  Clock,
  BarChart3,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";

export default function LandingPage() {
  return (
    <div className="min-h-screen flex flex-col">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
          <Link href="/" className="flex items-center gap-2 font-bold text-lg">
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary text-primary-foreground">
              <Leaf className="h-5 w-5" />
            </span>
            <span>FoodSaver</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/login">
              <Button variant="ghost" size="sm">Log in</Button>
            </Link>
            <Link href="/signup">
              <Button size="sm">Get started</Button>
            </Link>
          </div>
        </div>
      </header>

      {/* Hero */}
      <main className="flex-1">
        <section className="mx-auto max-w-6xl px-4 py-14 md:py-20">
          <div className="grid gap-10 md:grid-cols-2 md:items-center">
            <div className="space-y-6">
              <Badge variant="success" className="py-1 px-3">
                PWA • Real-time • FSSAI-aligned safety rules
              </Badge>
              <h1 className="text-4xl font-bold tracking-tight md:text-5xl leading-[1.12]">
                Stop food waste before expiry. Share safe surplus with people who need it.
              </h1>
              <p className="text-base md:text-lg text-muted-foreground leading-relaxed">
                A unified platform for households, restaurants, NGOs, delivery
                agents, and biodegradable waste processors—with expiry alerts,
                distance-based matching, OTP-verified handovers, and live audit
                tracking.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href="/signup">
                  <Button size="lg">
                    Create free account <ArrowRight className="h-4 w-4" />
                  </Button>
                </Link>
                <Link href="/login">
                  <Button variant="outline" size="lg">
                    Demo login
                  </Button>
                </Link>
              </div>
            </div>

            {/* Freshness Preview Card */}
            <Card className="p-5 shadow-md bg-card">
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <span className="text-sm font-semibold">Live Inventory & Expiry Preview</span>
                  <Badge variant="info">Demo</Badge>
                </div>
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between rounded-lg border border-l-4 border-l-emerald-500 p-3">
                    <div>
                      <p className="text-sm font-medium">Basmati Rice (Sealed 5kg)</p>
                      <p className="text-xs text-muted-foreground">Ambient • Best before 60d</p>
                    </div>
                    <Badge variant="success">Fresh</Badge>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-l-4 border-l-amber-500 p-3">
                    <div>
                      <p className="text-sm font-medium">Veg Pulao Trays (25 meals)</p>
                      <p className="text-xs text-muted-foreground">Hot-held ≥60°C • 2h left</p>
                    </div>
                    <Badge variant="warning">Expiring Soon</Badge>
                  </div>
                  <div className="flex items-center justify-between rounded-lg border border-l-4 border-l-rose-500 p-3">
                    <div>
                      <p className="text-sm font-medium">Overripe Tomatoes (6 kg)</p>
                      <p className="text-xs text-muted-foreground">Blocked from donation → Biogas</p>
                    </div>
                    <Badge variant="danger">Expired</Badge>
                  </div>
                </div>
                <div className="grid grid-cols-3 gap-2 pt-2 border-t text-center">
                  <div>
                    <p className="text-xs text-muted-foreground">Status Flow</p>
                    <p className="text-xs font-semibold">Listed → Confirmed</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Handover</p>
                    <p className="text-xs font-semibold">6-Digit OTP</p>
                  </div>
                  <div>
                    <p className="text-xs text-muted-foreground">Privacy</p>
                    <p className="text-xs font-semibold">Party-Only RLS</p>
                  </div>
                </div>
              </div>
            </Card>
          </div>
        </section>

        {/* Feature Grid */}
        <section className="border-t bg-card/50 py-14">
          <div className="mx-auto max-w-6xl px-4">
            <h2 className="text-2xl font-bold tracking-tight mb-2">Built for every stage of surplus food</h2>
            <p className="text-muted-foreground mb-8">
              Five role-based workflows connected by PostgreSQL + PostGIS and Supabase Realtime.
            </p>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {[
                {
                  icon: <Clock className="h-5 w-5" />,
                  title: "Expiry Tracking & Alerts",
                  desc: "Track use-by, best-before, and cooked food safe-until times with 3-day, 1-day, and 2-hour alerts.",
                },
                {
                  icon: <MapPin className="h-5 w-5" />,
                  title: "PostGIS Nearby Matching",
                  desc: "Recipients browse donations sorted by distance on OpenStreetMap/Leaflet and claim atomically.",
                },
                {
                  icon: <ShieldCheck className="h-5 w-5" />,
                  title: "FSSAI Safety Guardrails",
                  desc: "Mandatory safety checklist, household sealed-food rule, expired items hard-blocked in the DB.",
                },
                {
                  icon: <Truck className="h-5 w-5" />,
                  title: "OTP-Verified Delivery",
                  desc: "Track Listed → Claimed → Assigned → Picked Up → Delivered → Confirmed with hashed 6-digit OTPs.",
                },
                {
                  icon: <Recycle className="h-5 w-5" />,
                  title: "Biodegradable Waste Routing",
                  desc: "Unsafe or expired food is routed directly to approved composting and biogas units.",
                },
                {
                  icon: <BarChart3 className="h-5 w-5" />,
                  title: "Admin, Analytics & Logs",
                  desc: "Approve organizations, resolve safety reports, monitor kg saved, and export Schedule II CSV logs.",
                },
              ].map((f) => (
                <Card key={f.title}>
                  <CardContent className="p-5 space-y-2">
                    <div className="flex h-10 w-10 items-center justify-center rounded-lg bg-secondary text-primary">
                      {f.icon}
                    </div>
                    <h3 className="font-semibold">{f.title}</h3>
                    <p className="text-sm text-muted-foreground leading-relaxed">{f.desc}</p>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>
        </section>

        {/* Quick note */}
        <section className="mx-auto max-w-6xl px-4 py-12">
          <div className="rounded-xl border bg-secondary/50 p-6 flex flex-col md:flex-row md:items-center md:justify-between gap-4">
            <div className="flex items-start gap-3">
              <Bell className="h-5 w-5 text-primary mt-0.5 shrink-0" />
              <div>
                <h3 className="font-semibold">Installable on mobile & desktop</h3>
                <p className="text-sm text-muted-foreground">
                  Add FoodSaver to your home screen for fast mobile check-ins and Web Push expiry alerts.
                </p>
              </div>
            </div>
            <Link href="/signup">
              <Button>Join FoodSaver</Button>
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t py-6 text-center text-xs text-muted-foreground">
        Food Waste Reduction and Expiry Management System • Student Project • Built with Next.js, Supabase & PostGIS
      </footer>
    </div>
  );
}
