import { createClient } from "@/lib/supabase/server";
import { ComplianceExport, type Schedule2Row } from "@/components/admin/compliance-export";

export default async function AdminCompliancePage() {
  const supabase = await createClient();
  const { data } = await supabase
    .from("v_fssai_schedule2_log")
    .select("*")
    .order("donation_date", { ascending: false })
    .limit(500);

  return <ComplianceExport rows={(data ?? []) as Schedule2Row[]} />;
}
