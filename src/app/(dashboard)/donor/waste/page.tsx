import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { DonorWasteManager } from "@/components/waste/donor-waste-manager";
import type { InventoryItem, WasteRequest } from "@/types/database";

export default async function DonorWastePage({
  searchParams,
}: {
  searchParams: Promise<{ fromItem?: string }>;
}) {
  const params = await searchParams;
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const [{ data: profile }, { data: contact }, { data: requests }, { data: prefill }] =
    await Promise.all([
      supabase.from("profiles").select("area_label").eq("id", user.id).single(),
      supabase
        .from("profile_private_contacts")
        .select("phone, full_address")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("waste_requests")
        .select("*")
        .eq("requester_id", user.id)
        .order("created_at", { ascending: false }),
      params.fromItem
        ? supabase
            .from("inventory_items")
            .select("*")
            .eq("id", params.fromItem)
            .eq("owner_id", user.id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

  return (
    <DonorWasteManager
      requesterId={user.id}
      defaultArea={profile?.area_label ?? ""}
      defaultPhone={contact?.phone ?? ""}
      defaultAddress={contact?.full_address ?? ""}
      initialRequests={(requests ?? []) as WasteRequest[]}
      prefillItem={(prefill as InventoryItem | null) ?? null}
    />
  );
}
