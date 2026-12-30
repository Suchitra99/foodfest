"use client";

import { Download, FileSpreadsheet } from "lucide-react";
import { csvEscape, formatDate, formatKg, formatLabel } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { AlertBox } from "@/components/ui/alert";
import { EmptyState } from "@/components/ui/empty-state";

export interface Schedule2Row {
  donation_id: string;
  donor_name: string;
  donor_fssai_no: string | null;
  recipient_name: string | null;
  recipient_fssai_no: string | null;
  donation_date: string;
  food_product: string;
  category: string;
  diet_type: string;
  batch_number: string | null;
  manufacturing_date: string | null;
  prepared_at: string | null;
  date_type: string;
  use_by_or_best_before: string;
  quantity: number;
  unit: string;
  estimated_weight_kg: number;
  handover_temp_c: number | null;
  area_location: string;
  status: string;
}

export function ComplianceExport({ rows }: { rows: Schedule2Row[] }) {
  function downloadCsv() {
    const headers = [
      "Donation ID",
      "Donor Name",
      "Donor FSSAI No",
      "Recipient Name",
      "Recipient FSSAI No",
      "Donation Date",
      "Food Product",
      "Category",
      "Diet Type",
      "Batch Number",
      "Manufacturing Date",
      "Date Type",
      "Use-By/Best-Before/Safe-Until",
      "Quantity",
      "Unit",
      "Weight (kg)",
      "Handover Temp (C)",
      "Area",
      "Status",
    ];

    const lines = [
      headers.map(csvEscape).join(","),
      ...rows.map((r) =>
        [
          r.donation_id,
          r.donor_name,
          r.donor_fssai_no,
          r.recipient_name,
          r.recipient_fssai_no,
          r.donation_date,
          r.food_product,
          r.category,
          r.diet_type,
          r.batch_number,
          r.manufacturing_date,
          r.date_type,
          r.use_by_or_best_before,
          r.quantity,
          r.unit,
          r.estimated_weight_kg,
          r.handover_temp_c,
          r.area_location,
          r.status,
        ]
          .map(csvEscape)
          .join(",")
      ),
    ];

    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `fssai-schedule2-log-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold tracking-tight">FSSAI Schedule II Log</h1>
          <p className="text-sm text-muted-foreground">
            Traceability record exported from <code>v_fssai_schedule2_log</code>.
          </p>
        </div>
        <Button onClick={downloadCsv} disabled={rows.length === 0}>
          <Download className="h-4 w-4" /> Export CSV
        </Button>
      </div>

      <AlertBox variant="warning" title="Verification Flag">
        Aligned with FSSAI (Recovery &amp; Distribution of Surplus Food) Regulations, 2019. Before production deployment, verify record retention period, household donation policies, temperature logging mandates, and current Schedule II template requirements with your local food safety authority.
      </AlertBox>

      {rows.length === 0 ? (
        <EmptyState
          icon={<FileSpreadsheet className="h-6 w-6" />}
          title="No handover records yet"
          description="Donation records will appear here for traceability export."
        />
      ) : (
        <Card>
          <CardContent className="p-0 overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/70 border-b text-muted-foreground">
                <tr>
                  <th className="p-3 font-medium">Date</th>
                  <th className="p-3 font-medium">Donor</th>
                  <th className="p-3 font-medium">Recipient</th>
                  <th className="p-3 font-medium">Item</th>
                  <th className="p-3 font-medium">Weight</th>
                  <th className="p-3 font-medium">Temp °C</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y">
                {rows.map((r) => (
                  <tr key={r.donation_id}>
                    <td className="p-3 whitespace-nowrap">{formatDate(r.donation_date)}</td>
                    <td className="p-3">{r.donor_name}</td>
                    <td className="p-3">{r.recipient_name || "—"}</td>
                    <td className="p-3">
                      <div className="font-medium">{r.food_product}</div>
                      <div className="text-muted-foreground">
                        {formatLabel(r.diet_type)}
                        {r.batch_number ? ` • Batch ${r.batch_number}` : ""}
                      </div>
                    </td>
                    <td className="p-3 whitespace-nowrap">{formatKg(r.estimated_weight_kg)}</td>
                    <td className="p-3">{r.handover_temp_c ?? "—"}</td>
                    <td className="p-3">
                      <Badge variant={r.status === "confirmed" ? "success" : "outline"}>
                        {formatLabel(r.status)}
                      </Badge>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </CardContent>
        </Card>
      )}
    </div>
  );
}
