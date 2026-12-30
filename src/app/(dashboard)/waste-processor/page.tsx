import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { ProcessorQueuePanel } from "@/components/waste/processor-queue-panel";
import type { WastePrivateDetails, WasteRequest } from "@/types/database";

export default async function WasteProcessorPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) redirect("/login");

  const { data } = await supabase
    .from("waste_requests")
    .select("*")
    .or(`status.eq.requested,processor_id.eq.${user.id}`)
    .order("created_at", { ascending: false });

  const requests = (data ?? []) as WasteRequest[];
  const myIds = requests.filter((r) => r.processor_id === user.id).map((r) => r.id);
  const privateMap: Record<string, WastePrivateDetails> = {};

  if (myIds.length > 0) {
    const { data: privs } = await supabase
      .from("waste_private_details")
      .select("waste_request_id, exact_address, landmark, contact_phone, pickup_instructions")
      .in("waste_request_id", myIds);
    for (const p of (privs ?? []) as WastePrivateDetails[]) {
      privateMap[p.waste_request_id] = p;
    }
  }

  return (
    <ProcessorQueuePanel
      processorId={user.id}
      initialRequests={requests}
      privateMap={privateMap}
    />
  );
}
