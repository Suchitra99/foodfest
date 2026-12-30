import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AlertsPanel } from "@/components/layout/alerts-panel";
import type { AlertItem } from "@/types/database";

export default async function AlertsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase
    .from("alerts")
    .select("*")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(100);

  return (
    <AlertsPanel
      userId={user.id}
      initialAlerts={(data ?? []) as AlertItem[]}
    />
  );
}
