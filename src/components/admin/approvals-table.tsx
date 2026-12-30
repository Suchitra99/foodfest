"use client";

import { useState } from "react";
import { Check, X, ShieldCheck } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime, formatLabel } from "@/lib/utils";
import type { ApprovalStatus, Profile } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertBox } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";

export function ApprovalsTable({
  adminId,
  initialProfiles,
}: {
  adminId: string;
  initialProfiles: Profile[];
}) {
  const [profiles, setProfiles] = useState<Profile[]>(initialProfiles);
  const [msg, setMsg] = useState<{ type: "success" | "error"; text: string } | null>(null);

  async function decide(target: Profile, status: ApprovalStatus) {
    setMsg(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("profiles")
      .update({
        approval_status: status,
        approved_by: adminId,
        approved_at: new Date().toISOString(),
        is_active: status === "approved",
      })
      .eq("id", target.id)
      .select("*")
      .single();

    if (error) {
      setMsg({ type: "error", text: error.message });
      return;
    }

    await supabase.from("admin_audit_logs").insert({
      admin_id: adminId,
      action: `account_${status}`,
      target_type: "profile",
      target_id: target.id,
      details: { role: target.role, org_name: target.org_name },
    });

    setProfiles((prev) => prev.map((p) => (p.id === target.id ? (data as Profile) : p)));
    setMsg({
      type: "success",
      text: `${target.org_name || target.display_name} marked as ${status}.`,
    });
  }

  const pending = profiles.filter((p) => p.approval_status === "pending");
  const others = profiles.filter((p) => p.approval_status !== "pending");

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Account Approvals</h1>
        <p className="text-sm text-muted-foreground">
          Verify NGOs, restaurants, retail outlets, delivery agents, and waste processors before granting access.
        </p>
      </div>

      {msg && (
        <AlertBox variant={msg.type === "success" ? "success" : "error"}>
          {msg.text}
        </AlertBox>
      )}

      <section className="space-y-3">
        <h2 className="text-lg font-semibold">Pending Review ({pending.length})</h2>
        {pending.length === 0 ? (
          <EmptyState
            icon={<ShieldCheck className="h-6 w-6" />}
            title="No pending accounts"
            description="All submitted organizations and delivery agents have been reviewed."
          />
        ) : (
          pending.map((p) => (
            <Card key={p.id} className="border-l-4 border-l-amber-500">
              <CardContent className="p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <h3 className="font-semibold">{p.org_name || p.display_name}</h3>
                    <Badge variant="secondary">{formatLabel(p.role)}</Badge>
                    {(p.donor_type || p.recipient_type) && (
                      <Badge variant="outline">{formatLabel(p.donor_type || p.recipient_type)}</Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    Contact: {p.display_name} • {p.area_label || p.city || "—"} • Applied{" "}
                    {formatDateTime(p.created_at)}
                  </p>
                  {(p.fssai_license_no || p.registration_no || p.vehicle_type) && (
                    <p className="text-xs text-muted-foreground">
                      {p.fssai_license_no && `FSSAI: ${p.fssai_license_no} `}
                      {p.registration_no && `Reg: ${p.registration_no} `}
                      {p.vehicle_type && `Vehicle: ${p.vehicle_type}`}
                    </p>
                  )}
                </div>
                <div className="flex gap-2 shrink-0">
                  <Button size="sm" onClick={() => decide(p, "approved")}>
                    <Check className="h-4 w-4" /> Approve
                  </Button>
                  <Button size="sm" variant="destructive" onClick={() => decide(p, "rejected")}>
                    <X className="h-4 w-4" /> Reject
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))
        )}
      </section>

      <section className="space-y-2">
        <h2 className="text-lg font-semibold">All Accounts ({others.length})</h2>
        <div className="space-y-2">
          {others.map((p) => (
            <Card key={p.id}>
              <CardContent className="p-3.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-medium text-sm truncate">{p.org_name || p.display_name}</p>
                  <p className="text-xs text-muted-foreground">
                    {formatLabel(p.role)} • {p.area_label || "—"}
                  </p>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <Badge
                    variant={
                      p.approval_status === "approved"
                        ? "success"
                        : p.approval_status === "rejected" || p.approval_status === "suspended"
                        ? "danger"
                        : "warning"
                    }
                  >
                    {formatLabel(p.approval_status)}
                  </Badge>
                  {p.role !== "admin" && p.approval_status === "approved" && (
                    <Button size="sm" variant="ghost" onClick={() => decide(p, "suspended")}>
                      Suspend
                    </Button>
                  )}
                  {p.role !== "admin" && p.approval_status !== "approved" && (
                    <Button size="sm" variant="outline" onClick={() => decide(p, "approved")}>
                      Restore
                    </Button>
                  )}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      </section>
    </div>
  );
}
