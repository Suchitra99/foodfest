"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  Leaf,
  Bell,
  Package,
  HeartHandshake,
  Recycle,
  LayoutDashboard,
  MapPin,
  ClipboardCheck,
  Truck,
  ShieldCheck,
  FileWarning,
  FileSpreadsheet,
  Settings,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { cn, formatLabel } from "@/lib/utils";
import type { Profile, UserRole } from "@/types/database";
import { SignOutButton } from "./sign-out-button";
import { Badge } from "@/components/ui/badge";

interface NavItem {
  href: string;
  label: string;
  icon: React.ReactNode;
}

function getNavItems(role: UserRole): NavItem[] {
  switch (role) {
    case "donor":
      return [
        { href: "/donor", label: "Overview", icon: <LayoutDashboard className="h-4 w-4" /> },
        { href: "/donor/inventory", label: "Inventory", icon: <Package className="h-4 w-4" /> },
        { href: "/donor/donations", label: "Donations", icon: <HeartHandshake className="h-4 w-4" /> },
        { href: "/donor/waste", label: "Waste", icon: <Recycle className="h-4 w-4" /> },
      ];
    case "recipient":
      return [
        { href: "/recipient", label: "Nearby Food", icon: <MapPin className="h-4 w-4" /> },
        { href: "/recipient/claims", label: "My Claims", icon: <ClipboardCheck className="h-4 w-4" /> },
      ];
    case "delivery_agent":
      return [
        { href: "/agent", label: "Deliveries", icon: <Truck className="h-4 w-4" /> },
      ];
    case "waste_processor":
      return [
        { href: "/waste-processor", label: "Waste Queue", icon: <Recycle className="h-4 w-4" /> },
      ];
    case "admin":
      return [
        { href: "/admin", label: "Analytics", icon: <LayoutDashboard className="h-4 w-4" /> },
        { href: "/admin/approvals", label: "Approvals", icon: <ShieldCheck className="h-4 w-4" /> },
        { href: "/admin/reports", label: "Reports", icon: <FileWarning className="h-4 w-4" /> },
        { href: "/admin/compliance", label: "FSSAI Log", icon: <FileSpreadsheet className="h-4 w-4" /> },
      ];
  }
}

export function DashboardShell({
  profile,
  initialUnreadCount,
  children,
}: {
  profile: Profile;
  initialUnreadCount: number;
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const [unread, setUnread] = useState(initialUnreadCount);
  const navItems = getNavItems(profile.role);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`alerts-${profile.id}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "alerts",
          filter: `user_id=eq.${profile.id}`,
        },
        () => {
          setUnread((prev) => prev + 1);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [profile.id]);

  return (
    <div className="min-h-screen flex flex-col md:flex-row">
      {/* Desktop Sidebar */}
      <aside className="hidden md:flex md:w-64 md:flex-col md:fixed md:inset-y-0 border-r bg-card">
        <div className="flex h-16 items-center gap-2 border-b px-5 font-bold text-lg">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary text-primary-foreground">
            <Leaf className="h-4 w-4" />
          </span>
          <span>FoodSaver</span>
        </div>

        <div className="px-4 py-3 border-b">
          <p className="text-sm font-semibold truncate">
            {profile.org_name || profile.display_name}
          </p>
          <div className="mt-1 flex items-center gap-1.5 flex-wrap">
            <Badge variant="secondary" className="text-[11px]">
              {formatLabel(profile.role)}
            </Badge>
            {profile.donor_type && (
              <Badge variant="outline" className="text-[11px]">
                {formatLabel(profile.donor_type)}
              </Badge>
            )}
            {profile.recipient_type && (
              <Badge variant="outline" className="text-[11px]">
                {formatLabel(profile.recipient_type)}
              </Badge>
            )}
          </div>
        </div>

        <nav className="flex-1 space-y-1 p-3">
          {navItems.map((item) => {
            const active =
              pathname === item.href ||
              (item.href !== `/${profile.role}` &&
                item.href !== "/agent" &&
                item.href !== "/waste-processor" &&
                pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                className={cn(
                  "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                  active
                    ? "bg-primary text-primary-foreground shadow-sm"
                    : "text-muted-foreground hover:bg-muted hover:text-foreground"
                )}
              >
                {item.icon}
                <span>{item.label}</span>
              </Link>
            );
          })}

          <div className="pt-3 mt-3 border-t space-y-1">
            <Link
              href="/alerts"
              className={cn(
                "flex items-center justify-between rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                pathname.startsWith("/alerts")
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <span className="flex items-center gap-3">
                <Bell className="h-4 w-4" />
                <span>Alerts</span>
              </span>
              {unread > 0 && (
                <span className="flex h-5 min-w-[20px] items-center justify-center rounded-full bg-rose-500 px-1.5 text-[11px] font-bold text-white">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
            <Link
              href="/settings"
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors",
                pathname.startsWith("/settings")
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:bg-muted hover:text-foreground"
              )}
            >
              <Settings className="h-4 w-4" />
              <span>Settings</span>
            </Link>
          </div>
        </nav>

        <div className="border-t p-3">
          <SignOutButton variant="outline" className="w-full justify-start" />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col md:pl-64 pb-20 md:pb-8">
        {/* Mobile Top Header */}
        <header className="sticky top-0 z-20 flex h-14 items-center justify-between border-b bg-card/95 px-4 backdrop-blur md:hidden">
          <Link href={navItems[0]?.href ?? "/"} className="flex items-center gap-2 font-bold">
            <span className="flex h-7 w-7 items-center justify-center rounded-md bg-primary text-primary-foreground">
              <Leaf className="h-4 w-4" />
            </span>
            <span>FoodSaver</span>
          </Link>
          <div className="flex items-center gap-2">
            <Link href="/alerts" className="relative p-2 text-muted-foreground">
              <Bell className="h-5 w-5" />
              {unread > 0 && (
                <span className="absolute right-1 top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-500 px-1 text-[10px] font-bold text-white">
                  {unread > 9 ? "9+" : unread}
                </span>
              )}
            </Link>
            <Link href="/settings" className="p-2 text-muted-foreground">
              <Settings className="h-5 w-5" />
            </Link>
          </div>
        </header>

        <main className="flex-1 mx-auto w-full max-w-6xl px-4 py-6">
          {children}
        </main>
      </div>

      {/* Mobile Bottom Nav */}
      <nav className="fixed bottom-0 inset-x-0 z-30 flex items-center justify-around border-t bg-card py-1.5 md:hidden">
        {navItems.slice(0, 4).map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={cn(
                "flex flex-col items-center gap-0.5 rounded-md px-3 py-1 text-[11px] font-medium",
                active ? "text-primary" : "text-muted-foreground"
              )}
            >
              {item.icon}
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
