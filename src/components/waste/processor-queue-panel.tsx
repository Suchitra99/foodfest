"use client";

import { useState } from "react";
import { Recycle, CheckCircle2, MapPin, Phone } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime, formatKg, formatLabel } from "@/lib/utils";
import type { ProcessingMethod, WastePrivateDetails, WasteRequest } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Select } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertBox } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";

export function ProcessorQueuePanel({
  processorId,
  initialRequests,
  privateMap,
}: {
  processorId: string;
  initialRequests: WasteRequest[];
  privateMap: Record<string, WastePrivateDetails>;
}) {
  const [requests, setRequests] = useState<WasteRequest[]>(initialRequests);
  const [methods, setMethods] = useState<Record<string, ProcessingMethod>>({});
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function acceptRequest(id: string) {
    setMsg(null);
    const supabase = createClient();
    const { data, error } = await supabase.rpc("accept_waste_request", {
      p_waste_id: id,
    });
    if (error) {
      setMsg({ type: "error", text: error.message });
      return;
    }
    setRequests((prev) => prev.map((r) => (r.id === id ? (data as WasteRequest) : r)));
    setMsg({ type: "success", text: "Waste pickup accepted! Refresh page to see private contact details." });
  }

  async function markCollected(id: string) {
    const supabase = createClient();
    const { data, error } = await supabase
      .from("waste_requests")
      .update({ status: "collected", collected_at: new Date().toISOString() })
      .eq("id", id)
      .select("*")
      .single();
    if (error) {
      setMsg({ type: "error", text: error.message });
      return;
    }
    setRequests((prev) => prev.map((r) => (r.id === id ? (data as WasteRequest) : r)));
  }

  async function markProcessed(id: string) {
    const method = methods[id] ?? "biogas";
    const supabase = createClient();
    const { data, error } = await supabase
      .from("waste_requests")
      .update({
        status: "processed",
        processed_at: new Date().toISOString(),
        processing_method: method,
      })
      .eq("id", id)
      .select("*")
      .single();
    if (error) {
      setMsg({ type: "error", text: error.message });
      return;
    }
    setRequests((prev) => prev.map((r) => (r.id === id ? (data as WasteRequest) : r)));
    setMsg({ type: "success", text: `Marked processed via ${formatLabel(method)}!` });
  }

  const openReqs = requests.filter((r) => r.status === "requested");
  const myReqs = requests.filter((r) => r.processor_id === processorId);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Waste Processing Queue</h1>
        <p className="text-sm text-muted-foreground">
          Accept biodegradable waste requests, collect safely, and record the processing method.
        </p>
      </div>

      {msg && (
        <AlertBox variant={msg.type === "success" ? "success" : "error"}>
          {msg.text}
        </AlertBox>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Open Requests ({openReqs.length})</h2>
        {openReqs.length === 0 ? (
          <EmptyState
            icon={<Recycle className="h-6 w-6" />}
            title="No open waste requests"
            description="New biodegradable waste pickup requests from donors will show here."
          />
        ) : (
          openReqs.map((r) => (
            <Card key={r.id}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold">{r.title}</h3>
                    <Badge variant="warning">{formatLabel(r.waste_category)}</Badge>
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatKg(r.estimated_weight_kg)} • {r.pickup_area_label} • Window:{" "}
                    {formatDateTime(r.pickup_window_start)} – {formatDateTime(r.pickup_window_end)}
                  </p>
                </div>
                <Button size="sm" onClick={() => acceptRequest(r.id)}>
                  Accept Pickup
                </Button>
              </CardContent>
            </Card>
          ))
        )}
      </section>

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">My Accepted & Completed ({myReqs.length})</h2>
        {myReqs.map((r) => {
          const priv = privateMap[r.id];
          return (
            <Card key={r.id}>
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold">{r.title}</h3>
                    <Badge variant={r.status === "processed" ? "success" : "info"}>
                      {formatLabel(r.status)}
                    </Badge>
                    {r.processing_method && (
                      <Badge variant="outline">{formatLabel(r.processing_method)}</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {formatKg(r.estimated_weight_kg)} • {r.pickup_area_label}
                  </p>
                  {priv && (
                    <div className="mt-2 rounded-lg border bg-secondary/40 p-2 text-xs space-y-1">
                      <p className="flex items-start gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                        <span>{priv.exact_address}</span>
                      </p>
                      <p className="flex items-center gap-1.5">
                        <Phone className="h-3.5 w-3.5 text-primary shrink-0" />
                        <span>{priv.contact_phone}</span>
                      </p>
                    </div>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  {r.status === "accepted" && (
                    <Button size="sm" variant="outline" onClick={() => markCollected(r.id)}>
                      Mark Collected
                    </Button>
                  )}
                  {r.status === "collected" && (
                    <>
                      <Select
                        className="h-8 text-xs w-36"
                        value={methods[r.id] ?? "biogas"}
                        onChange={(e) =>
                          setMethods((prev) => ({
                            ...prev,
                            [r.id]: e.target.value as ProcessingMethod,
                          }))
                        }
                      >
                        <option value="biogas">Biogas</option>
                        <option value="composting">Composting</option>
                        <option value="animal_feed">Animal Feed</option>
                        <option value="biodiesel">Biodiesel</option>
                        <option value="other">Other</option>
                      </Select>
                      <Button size="sm" onClick={() => markProcessed(r.id)}>
                        <CheckCircle2 className="h-3.5 w-3.5" /> Mark Processed
                      </Button>
                    </>
                  )}
                </div>
              </CardContent>
            </Card>
          );
        })}
      </section>
    </div>
  );
}
