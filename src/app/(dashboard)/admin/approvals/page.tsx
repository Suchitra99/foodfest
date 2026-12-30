import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ApprovalsTable } from "@/components/admin/approvals-table";
import type { Profile } from "@/types/database";

export default async function AdminApprovalsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase
    .from("profiles")
    .select("*")
    .order("created_at", { ascending: false });

  return (
    <ApprovalsTable
      adminId={user.id}
      initialProfiles={(data ?? []) as Profile[]}
    />
  );
}
