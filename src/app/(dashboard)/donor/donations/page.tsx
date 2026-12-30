import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { isEligibleForDonation } from "@/lib/expiry";
import { DonorDonationsManager } from "@/components/donations/donor-donations-manager";
import type { DonationListing, DonorType, InventoryItem, Profile } from "@/types/database";

export default async function DonorDonationsPage({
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

  const [{ data: profile }, { data: contact }, { data: inventory }, { data: donations }, { data: agents }] =
    await Promise.all([
      supabase.from("profiles").select("*").eq("id", user.id).single(),
      supabase
        .from("profile_private_contacts")
        .select("phone, full_address")
        .eq("user_id", user.id)
        .maybeSingle(),
      supabase
        .from("inventory_items")
        .select("*")
        .eq("owner_id", user.id)
        .eq("status", "available")
        .order("expiry_at", { ascending: true }),
      supabase
        .from("donation_listings")
        .select("*")
        .eq("donor_id", user.id)
        .order("created_at", { ascending: false }),
      supabase
        .from("profiles")
        .select("id, display_name, vehicle_type, area_label")
        .eq("role", "delivery_agent")
        .eq("approval_status", "approved")
        .eq("is_active", true),
    ]);

  const donorType = (profile?.donor_type as DonorType | null) ?? null;
  const eligible = ((inventory ?? []) as InventoryItem[]).filter(
    (item) =>
      isEligibleForDonation({
        expiryAt: item.expiry_at,
        category: item.category,
        donorType,
        isSealedPackaged: item.is_sealed_packaged,
        hasOriginalLabel: item.has_original_label,
      }).eligible
  );

  return (
    <DonorDonationsManager
      donorId={user.id}
      donorType={donorType}
      defaultArea={profile?.area_label ?? ""}
      defaultPhone={contact?.phone ?? ""}
      defaultAddress={contact?.full_address ?? ""}
      eligibleInventory={eligible}
      initialDonations={(donations ?? []) as DonationListing[]}
      deliveryAgents={(agents ?? []) as Array<Pick<Profile, "id" | "display_name" | "vehicle_type" | "area_label">>}
      preselectedItemId={params.fromItem ?? null}
    />
  );
}
