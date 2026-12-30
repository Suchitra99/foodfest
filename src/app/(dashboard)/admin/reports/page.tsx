import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ReportsPanel } from "@/components/admin/reports-panel";
import type { ReportItem } from "@/types/database";

export default async function AdminReportsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase
    .from("reports")
    .select("*")
    .order("created_at", { ascending: false });

  return (
    <ReportsPanel
      adminId={user.id}
      initialReports={(data ?? []) as ReportItem[]}
    />
  );
}
