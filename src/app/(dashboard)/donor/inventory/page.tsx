import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { InventoryManager } from "@/components/inventory/inventory-manager";
import type { DonorType, InventoryItem } from "@/types/database";

export default async function DonorInventoryPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: items }] = await Promise.all([
    supabase.from("profiles").select("donor_type").eq("id", user.id).single(),
    supabase
      .from("inventory_items")
      .select("*")
      .eq("owner_id", user.id)
      .order("expiry_at", { ascending: true }),
  ]);

  return (
    <InventoryManager
      ownerId={user.id}
      donorType={(profile?.donor_type as DonorType | null) ?? null}
      initialItems={(items ?? []) as InventoryItem[]}
    />
  );
}
