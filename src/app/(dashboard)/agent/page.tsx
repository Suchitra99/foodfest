import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AgentDeliveriesPanel } from "@/components/donations/agent-deliveries-panel";
import type { DonationListing, DonationPrivateDetails } from "@/types/database";

export default async function AgentPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase
    .from("donation_listings")
    .select("*")
    .eq("assigned_agent_id", user.id)
    .order("assigned_at", { ascending: false });

  const deliveries = (data ?? []) as DonationListing[];
  const ids = deliveries.map((d) => d.id);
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
    <AgentDeliveriesPanel
      agentId={user.id}
      initialDeliveries={deliveries}
      privateMap={privateMap}
    />
  );
}
