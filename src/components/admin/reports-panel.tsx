"use client";

import { useState } from "react";
import { FileWarning } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { formatDateTime, formatLabel } from "@/lib/utils";
import type { ReportItem, ReportStatus } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { EmptyState } from "@/components/ui/empty-state";
import { AlertBox } from "@/components/ui/alert";

export function ReportsPanel({
  adminId,
  initialReports,
}: {
  adminId: string;
  initialReports: ReportItem[];
}) {
  const [reports, setReports] = useState<ReportItem[]>(initialReports);
  const [notes, setNotes] = useState<Record<string, string>>({});
  const [msg, setMsg] = useState<string | null>(null);

  async function updateStatus(id: string, status: ReportStatus) {
    setMsg(null);
    const supabase = createClient();
    const { data, error } = await supabase
      .from("reports")
      .update({
        status,
        admin_notes: notes[id] ?? null,
        resolved_by: adminId,
        resolved_at: status === "resolved" || status === "dismissed" ? new Date().toISOString() : null,
      })
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      setMsg(error.message);
      return;
    }
    setReports((prev) => prev.map((r) => (r.id === id ? (data as ReportItem) : r)));
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold tracking-tight">Safety & Issue Reports</h1>
        <p className="text-sm text-muted-foreground">
          Investigate complaints about food safety, expired listings, hygiene, or no-shows.
        </p>
      </div>

      {msg && <AlertBox variant="error">{msg}</AlertBox>}

      {reports.length === 0 ? (
        <EmptyState
          icon={<FileWarning className="h-6 w-6" />}
          title="No reports submitted"
          description="Safety complaints and disputes from recipients or donors will appear here."
        />
      ) : (
        <div className="space-y-3">
          {reports.map((r) => (
            <Card key={r.id}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-2 flex-wrap">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Badge variant={r.status === "open" ? "danger" : r.status === "resolved" ? "success" : "secondary"}>
                        {formatLabel(r.status)}
                      </Badge>
                      <span className="font-semibold text-sm">{formatLabel(r.reason)}</span>
                    </div>
                    <p className="text-sm text-muted-foreground">{r.description}</p>
                    <p className="text-xs text-muted-foreground">
                      Filed {formatDateTime(r.created_at)}
                    </p>
                  </div>
                </div>

                {r.status !== "resolved" && r.status !== "dismissed" && (
                  <div className="flex flex-col sm:flex-row gap-2">
                    <Input
                      placeholder="Admin resolution note…"
                      value={notes[r.id] ?? r.admin_notes ?? ""}
                      onChange={(e) =>
                        setNotes((prev) => ({ ...prev, [r.id]: e.target.value }))
                      }
                    />
                    <Button size="sm" onClick={() => updateStatus(r.id, "resolved")}>
                      Resolve
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => updateStatus(r.id, "dismissed")}>
                      Dismiss
                    </Button>
                  </div>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
