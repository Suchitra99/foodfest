import { NextRequest, NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendWebPush } from "@/lib/push";

/**
 * Scheduled job endpoint (Vercel Cron or external cron service).
 * Secured by Authorization: Bearer <CRON_SECRET>.
 *
 * Runs:
 *   1. expire_stale_donations()  -> auto-expires unclaimed/unpicked listings
 *   2. generate_expiry_alerts()  -> creates 3d, 1d, 2h cooked, expired alerts
 *   3. Dispatches Web Push for recent unread alerts
 */
export async function GET(request: NextRequest) {
  const secret = process.env.CRON_SECRET;
  const authHeader = request.headers.get("authorization");

  if (!secret || authHeader !== `Bearer ${secret}`) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  }

  try {
    const supabase = createAdminClient();
    const [{ data: expiredCount, error: eErr }, { data: alertsCount, error: aErr }] =
      await Promise.all([
        supabase.rpc("expire_stale_donations"),
        supabase.rpc("generate_expiry_alerts"),
      ]);

    if (eErr) throw eErr;
    if (aErr) throw aErr;

    let pushSent = 0;
    if (Number(alertsCount ?? 0) > 0) {
      const since = new Date(Date.now() - 10 * 60 * 1000).toISOString();
      const { data: recentAlerts } = await supabase
        .from("alerts")
        .select("user_id, title, message")
        .gte("created_at", since)
        .eq("is_read", false);

      if (recentAlerts && recentAlerts.length > 0) {
        const userIds = Array.from(new Set(recentAlerts.map((a) => a.user_id)));
        const { data: subs } = await supabase
          .from("push_subscriptions")
          .select("id, user_id, endpoint, p256dh, auth")
          .in("user_id", userIds);

        for (const alert of recentAlerts) {
          const userSubs = (subs ?? []).filter((s) => s.user_id === alert.user_id);
          for (const sub of userSubs) {
            const res = await sendWebPush(sub, {
              title: alert.title,
              body: alert.message,
              url: "/alerts",
            });
            if (res.ok) pushSent++;
            if (res.gone) {
              await supabase.from("push_subscriptions").delete().eq("id", sub.id);
            }
          }
        }
      }
    }

    return NextResponse.json({
      ok: true,
      expired_donations: expiredCount ?? 0,
      new_alerts: alertsCount ?? 0,
      push_sent: pushSent,
      ran_at: new Date().toISOString(),
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { ok: false, error: (err as Error).message },
      { status: 500 }
    );
  }
}
