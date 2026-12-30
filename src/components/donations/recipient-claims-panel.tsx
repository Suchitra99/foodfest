"use client";

import { useEffect, useState } from "react";
import { KeyRound, CheckCircle2, Phone, MapPin, Flag, ClipboardCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { reportSchema } from "@/lib/validators/schemas";
import { formatDateTime, formatKg, formatLabel } from "@/lib/utils";
import type {
  DonationListing,
  DonationPrivateDetails,
  ReportReason,
} from "@/types/database";
import { DonationStatusBadge, StatusTimeline } from "./status-timeline";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { Select } from "@/components/ui/select";
import { Card, CardContent } from "@/components/ui/card";
import { AlertBox } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";

export function RecipientClaimsPanel({
  recipientId,
  initialClaims,
  privateMap,
}: {
  recipientId: string;
  initialClaims: DonationListing[];
  privateMap: Record<string, DonationPrivateDetails>;
}) {
  const [claims, setClaims] = useState<DonationListing[]>(initialClaims);
  const [otpMap, setOtpMap] = useState<Record<string, string>>({});
  const [reportTarget, setReportTarget] = useState<DonationListing | null>(null);
  const [reason, setReason] = useState<ReportReason>("unsafe_food");
  const [reportDesc, setReportDesc] = useState("");
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  useEffect(() => {
    const supabase = createClient();
    const channel = supabase
      .channel(`recipient-claims-${recipientId}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "donation_listings",
          filter: `claimed_by=eq.${recipientId}`,
        },
        (payload) => {
          const updated = payload.new as DonationListing;
          setClaims((prev) =>
            prev.map((c) => (c.id === updated.id ? updated : c))
          );
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [recipientId]);

  async function generateDeliveryOtp(donationId: string) {
    setMsg(null);
    const supabase = createClient();
    const { data, error } = await supabase.rpc("generate_handover_otp", {
      p_donation_id: donationId,
      p_purpose: "delivery",
    });
    if (error) {
      setMsg({ type: "error", text: error.message });
      return;
    }
    setOtpMap((prev) => ({ ...prev, [donationId]: String(data) }));
  }

  async function confirmReceipt(donationId: string) {
    setMsg(null);
    const supabase = createClient();
    const { data, error } = await supabase.rpc("confirm_donation", {
      p_donation_id: donationId,
    });
    if (error) {
      setMsg({ type: "error", text: error.message });
      return;
    }
    setClaims((prev) =>
      prev.map((c) => (c.id === donationId ? (data as DonationListing) : c))
    );
    setMsg({ type: "success", text: "Donation confirmed! Thank you for fighting food waste." });
  }

  async function submitReport(e: React.FormEvent) {
    e.preventDefault();
    if (!reportTarget) return;
    setMsg(null);

    const parsed = reportSchema.safeParse({
      donation_id: reportTarget.id,
      reported_user_id: reportTarget.donor_id,
      reason,
      description: reportDesc,
    });
    if (!parsed.success) {
      setMsg({ type: "error", text: parsed.error.issues[0]?.message ?? "Check report fields." });
      return;
    }

    const supabase = createClient();
    const { error } = await supabase.from("reports").insert({
      reporter_id: recipientId,
      ...parsed.data,
    });
    if (error) {
      setMsg({ type: "error", text: error.message });
      return;
    }
    setReportTarget(null);
    setReportDesc("");
    setMsg({ type: "success", text: "Report submitted to Admin for review." });
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">My Claimed Donations</h1>
        <p className="text-sm text-muted-foreground">
          Private donor addresses and phones appear only here for your active claims.
        </p>
      </div>

      {msg && (
        <AlertBox variant={msg.type === "success" ? "success" : "error"}>
          {msg.text}
        </AlertBox>
      )}

      {reportTarget && (
        <Card className="border-amber-300 bg-amber-50/40">
          <CardContent className="p-4">
            <form onSubmit={submitReport} className="space-y-3">
              <p className="font-semibold text-sm">
                Report issue for: {reportTarget.title}
              </p>
              <Select
                value={reason}
                onChange={(e) => setReason(e.target.value as ReportReason)}
              >
                <option value="unsafe_food">Unsafe food / spoilage</option>
                <option value="expired_listing">Expired listing</option>
                <option value="misrepresented_item">Misrepresented item</option>
                <option value="hygiene_issue">Hygiene issue</option>
                <option value="no_show">No show</option>
                <option value="other">Other</option>
              </Select>
              <Textarea
                placeholder="Describe what happened (min 10 chars)…"
                value={reportDesc}
                onChange={(e) => setReportDesc(e.target.value)}
                required
              />
              <div className="flex gap-2">
                <Button type="submit" variant="destructive" size="sm">Submit Report</Button>
                <Button type="button" variant="outline" size="sm" onClick={() => setReportTarget(null)}>
                  Cancel
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      )}

      {claims.length === 0 ? (
        <EmptyState
          icon={<ClipboardCheck className="h-6 w-6" />}
          title="No claimed donations yet"
          description="Browse Nearby Food to claim safe surplus donations from local donors."
        />
      ) : (
        <div className="space-y-4">
          {claims.map((c) => {
            const priv = privateMap[c.id];
            return (
              <Card key={c.id}>
                <CardContent className="p-4 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3">
                    <div className="space-y-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="font-semibold">{c.title}</h3>
                        <DonationStatusBadge status={c.status} />
                      </div>
                      <p className="text-xs text-muted-foreground">
                        {c.quantity} {c.unit} ({formatKg(c.estimated_weight_kg)}) •{" "}
                        {formatLabel(c.diet_type)} • Safe until {formatDateTime(c.expiry_at)}
                      </p>
                      {priv && (
                        <div className="mt-2 rounded-lg border bg-secondary/40 p-2.5 text-xs space-y-1">
                          <p className="flex items-start gap-1.5">
                            <MapPin className="h-3.5 w-3.5 text-primary shrink-0 mt-0.5" />
                            <span>
                              <strong>Pickup Address:</strong> {priv.exact_address}
                              {priv.landmark ? ` (${priv.landmark})` : ""}
                            </span>
                          </p>
                          <p className="flex items-center gap-1.5">
                            <Phone className="h-3.5 w-3.5 text-primary shrink-0" />
                            <span>
                              <strong>Donor Phone:</strong> {priv.contact_phone}
                            </span>
                          </p>
                        </div>
                      )}
                    </div>

                    <div className="flex flex-col gap-2 shrink-0">
                      {c.status === "picked_up" && (
                        <div className="flex items-center gap-2">
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => generateDeliveryOtp(c.id)}
                          >
                            <KeyRound className="h-3.5 w-3.5" /> Delivery OTP
                          </Button>
                          {otpMap[c.id] && (
                            <span className="rounded-md border border-emerald-300 bg-emerald-50 px-2.5 py-1 font-mono text-sm font-bold text-emerald-800 tracking-widest">
                              {otpMap[c.id]}
                            </span>
                          )}
                        </div>
                      )}
                      {c.status === "delivered" && (
                        <Button size="sm" onClick={() => confirmReceipt(c.id)}>
                          <CheckCircle2 className="h-3.5 w-3.5" /> Confirm Receipt
                        </Button>
                      )}
                      <Button
                        size="sm"
                        variant="ghost"
                        onClick={() => setReportTarget(c)}
                      >
                        <Flag className="h-3.5 w-3.5" /> Report issue
                      </Button>
                    </div>
                  </div>
                  <StatusTimeline status={c.status} />
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
