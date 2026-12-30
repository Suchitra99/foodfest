"use client";

import { useEffect, useState } from "react";
import { Bell, CheckCheck, BellRing } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime, formatLabel } from "@/lib/utils";
import type { AlertItem } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { AlertBox } from "@/components/ui/alert";

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function AlertsPanel({
  userId,
  initialAlerts,
}: {
  userId: string;
  initialAlerts: AlertItem[];
}) {
  const [alerts, setAlerts] = useState<AlertItem[]>(initialAlerts);
  const [pushMsg, setPushMsg] = useState<string | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`alerts-page-${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "alerts",
          filter: `user_id=eq.${userId}`,
        },
        (payload) => {
          setAlerts((prev) => [payload.new as AlertItem, ...prev]);
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [userId]);

  async function markRead(id: string) {
    const supabase = createClient();
    await supabase
      .from("alerts")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("id", id);
    setAlerts((prev) =>
      prev.map((a) => (a.id === id ? { ...a, is_read: true } : a))
    );
  }

  async function markAllRead() {
    const supabase = createClient();
    await supabase
      .from("alerts")
      .update({ is_read: true, read_at: new Date().toISOString() })
      .eq("user_id", userId)
      .eq("is_read", false);
    setAlerts((prev) => prev.map((a) => ({ ...a, is_read: true })));
  }

  async function enablePush() {
    setPushMsg(null);
    const vapidKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
    if (!vapidKey) {
      setPushMsg("Web Push is not configured yet (add NEXT_PUBLIC_VAPID_PUBLIC_KEY in .env.local).");
      return;
    }
    if (!("serviceWorker" in navigator) || !("PushManager" in window)) {
      setPushMsg("Push notifications are not supported in this browser.");
      return;
    }

    const permission = await Notification.requestPermission();
    if (permission !== "granted") {
      setPushMsg("Notification permission was denied.");
      return;
    }

    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(vapidKey),
    });

    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(sub.toJSON()),
    });

    setPushMsg(
      res.ok ? "Web Push alerts enabled on this device!" : "Failed to save push subscription."
    );
  }

  const unreadCount = alerts.filter((a) => !a.is_read).length;

  return (
    <div className="space-y-6 max-w-3xl">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">Alerts & Notifications</h1>
          <p className="text-sm text-muted-foreground">
            Expiry reminders (3d, 1d, 2h cooked), donation claims, and delivery updates.
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={enablePush}>
            <BellRing className="h-4 w-4" /> Enable Push
          </Button>
          {unreadCount > 0 && (
            <Button size="sm" onClick={markAllRead}>
              <CheckCheck className="h-4 w-4" /> Mark all read
            </Button>
          )}
        </div>
      </div>

      {pushMsg && <AlertBox variant="info">{pushMsg}</AlertBox>}

      {alerts.length === 0 ? (
        <EmptyState
          icon={<Bell className="h-6 w-6" />}
          title="You're all caught up"
          description="Automatic expiry alerts and live donation updates will appear here."
        />
      ) : (
        <div className="space-y-2.5">
          {alerts.map((a) => {
            const variant =
              a.type === "expired"
                ? "danger"
                : a.type === "cooked_soon" || a.type === "expiry_1d" || a.type === "expiry_3d"
                ? "warning"
                : "success";
            return (
              <Card
                key={a.id}
                className={a.is_read ? "opacity-75" : "border-l-4 border-l-primary"}
              >
                <CardContent className="p-4 flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <Badge variant={variant}>{formatLabel(a.type)}</Badge>
                      <span className="font-semibold text-sm">{a.title}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">{a.message}</p>
                    <p className="text-xs text-muted-foreground">{formatDateTime(a.created_at)}</p>
                  </div>
                  {!a.is_read && (
                    <Button variant="ghost" size="sm" onClick={() => markRead(a.id)}>
                      Mark read
                    </Button>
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
