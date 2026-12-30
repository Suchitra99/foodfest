import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { RecipientClaimsPanel } from "@/components/donations/recipient-claims-panel";
import type { DonationListing, DonationPrivateDetails } from "@/types/database";

export default async function RecipientClaimsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data: claims } = await supabase
    .from("donation_listings")
    .select("*")
    .eq("claimed_by", user.id)
    .order("claimed_at", { ascending: false });

  const claimRows = (claims ?? []) as DonationListing[];
  const ids = claimRows.map((c) => c.id);

  const privateMap: Record<string, DonationPrivateDetails> = {};
  if (ids.length > 0) {
    const { data: privs } = await supabase
      .from("donation_private_details")
      .select("donation_id, exact_address, landmark, contact_phone, pickup_instructions")
      .in("donation_id", ids);
    for (const p of (privs ?? []) as DonationPrivateDetails[]) {
      privateMap[p.donation_id] = p;
    }
  }

  return (
    <RecipientClaimsPanel
      recipientId={user.id}
      initialClaims={claimRows}
      privateMap={privateMap}
    />
  );
}
