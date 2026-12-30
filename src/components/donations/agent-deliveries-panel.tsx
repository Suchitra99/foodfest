"use client";

import { useEffect, useState } from "react";
import { Truck, KeyRound, MapPin, Phone, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime, formatKg } from "@/lib/utils";
import type { DonationListing, DonationPrivateDetails, OtpPurpose } from "@/types/database";
import { DonationStatusBadge, StatusTimeline } from "./status-timeline";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { AlertBox } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";

export function AgentDeliveriesPanel({
  agentId,
  initialDeliveries,
  privateMap,
}: {
  agentId: string;
  initialDeliveries: DonationListing[];
  privateMap: Record<string, DonationPrivateDetails>;
}) {
  const [deliveries, setDeliveries] = useState<DonationListing[]>(initialDeliveries);
  const [codes, setCodes] = useState<Record<string, string>>({});
  const [busyId, setBusyId] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`agent-deliveries-${agentId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "donation_listings",
          filter: `assigned_agent_id=eq.${agentId}`,
        },
        (payload) => {
          const row = payload.new as DonationListing;
          setDeliveries((prev) => {
            const exists = prev.some((d) => d.id === row.id);
            return exists ? prev.map((d) => (d.id === row.id ? row : d)) : [row, ...prev];
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [agentId]);

  async function verifyOtp(donationId: string, purpose: OtpPurpose) {
    const code = (codes[donationId] ?? "").trim();
    if (code.length !== 6) {
      setMsg({ type: "error", text: "Enter the 6-digit verification code." });
      return;
    }

    setBusyId(donationId);
    setMsg(null);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("verify_handover_otp", {
        p_donation_id: donationId,
        p_purpose: purpose,
        p_code: code,
      });
      if (error) throw error;

      setDeliveries((prev) =>
        prev.map((d) => (d.id === donationId ? (data as DonationListing) : d))
      );
      setCodes((prev) => ({ ...prev, [donationId]: "" }));
      setMsg({
        type: "success",
        text:
          purpose === "pickup"
            ? "Pickup OTP verified! Donation marked Picked Up."
            : "Delivery OTP verified! Waiting for recipient confirmation.",
      });
    } catch (err: unknown) {
      setMsg({ type: "error", text: (err as Error).message || "Verification failed." });
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Assigned Deliveries</h1>
        <p className="text-sm text-muted-foreground">
          Enter the 6-digit OTP from the donor at pickup and from the recipient at drop-off.
        </p>
      </div>

      {msg && (
        <AlertBox variant={msg.type === "success" ? "success" : "error"}>
          {msg.text}
        </AlertBox>
      )}

      {deliveries.length === 0 ? (
        <EmptyState
          icon={<Truck className="h-6 w-6" />}
          title="No deliveries assigned"
          description="When a donor or admin assigns a pickup to you, it will appear here in real time."
        />
      ) : (
        <div className="space-y-4">
          {deliveries.map((d) => {
            const priv = privateMap[d.id];
            const needsPickupOtp = d.status === "assigned";
            const needsDeliveryOtp = d.status === "picked_up";

            return (
              <Card key={d.id}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold">{d.title}</h3>
                        <DonationStatusBadge status={d.status} />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {d.quantity} {d.unit} ({formatKg(d.estimated_weight_kg)}) • Window ends{" "}
                        {formatDateTime(d.pickup_window_end)}
                      </p>
                      {priv && (
                        <div className="mt-2 rounded-lg border bg-secondary/40 p-2.5 text-xs space-y-1">
                          <p className="flex items-start gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                            <span>
                              <strong>Pickup:</strong> {priv.exact_address}
                              {priv.landmark ? ` (${priv.landmark})` : ""}
                            </span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5 text-primary shrink-0" />
                            <span>
                              <strong>Phone:</strong> {priv.contact_phone}
                            </span>
                          </p>
                          {priv.pickup_instructions && (
                            <p className="text-muted-foreground">
                              Note: {priv.pickup_instructions}
                            </p>
                          )}
                        </div>
                      )}
                    </div>

                    {(needsPickupOtp || needsDeliveryOtp) && (
                      <div className="flex items-center gap-2 shrink-0">
                        <Input
                          className="w-32 font-mono tracking-widest text-center"
                          maxLength={6}
                          placeholder="6-digit OTP"
                          value={codes[d.id] ?? ""}
                          onChange={(e) =>
                            setCodes((prev) => ({
                              ...prev,
                              [d.id]: e.target.value.replace(/\D/g, ""),
                            }))
                          }
                        />
                        <Button
                          size="sm"
                          disabled={busyId === d.id}
                          onClick={() =>
                            verifyOtp(d.id, needsPickupOtp ? "pickup" : "delivery")
                          }
                        >
                          {busyId === d.id ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <KeyRound className="h-3.5 w-3.5" />
                          )}
                          {needsPickupOtp ? "Verify Pickup" : "Verify Delivery"}
                        </Button>
                      </div>
                    )}
                  </div>

                  <StatusTimeline status={d.status} />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
