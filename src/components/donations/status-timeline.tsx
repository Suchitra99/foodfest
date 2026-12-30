import { Check, XCircle, Clock } from "lucide-react";
import { cn, formatLabel } from "@/lib/utils";
import type { DonationStatus } from "@/types/database";
import { Badge } from "@/components/ui/badge";

const FLOW: DonationStatus[] = [
  "listed",
  "claimed",
  "assigned",
  "picked_up",
  "delivered",
  "confirmed",
];

export function DonationStatusBadge({ status }: { status: DonationStatus }) {
  const variant =
    status === "confirmed" || status === "delivered"
      ? "success"
      : status === "cancelled" || status === "expired"
      ? "danger"
      : status === "listed"
      ? "info"
      : "warning";

  return <Badge variant={variant}>{formatLabel(status)}</Badge>;
}

export function StatusTimeline({ status }: { status: DonationStatus }) {
  if (status === "cancelled" || status === "expired") {
    return (
      <div className="flex items-center gap-2 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700">
        {status === "cancelled" ? (
          <XCircle className="h-4 w-4 shrink-0" />
        ) : (
          <Clock className="h-4 w-4 shrink-0" />
        )}
        <span>Donation {formatLabel(status)}</span>
      </div>
    );
  }

  const activeIdx = FLOW.indexOf(status);

  return (
    <div className="flex items-center gap-1 overflow-x-auto pb-1">
      {FLOW.map((step, idx) => {
        const done = idx <= activeIdx;
        return (
          <div key={step} className="flex items-center shrink-0">
            <div className="flex items-center gap-1.5">
              <span
                className={cn(
                  "flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold border",
                  done
                    ? "bg-primary text-primary-foreground border-primary"
                    : "bg-muted text-muted-foreground border-border"
                )}
              >
                {done ? <Check className="h-3 w-3" /> : idx + 1}
              </span>
              <span
                className={cn(
                  "text-[11px] font-medium",
                  done ? "text-foreground" : "text-muted-foreground"
                )}
              >
                {formatLabel(step)}
              </span>
            </div>
            {idx < FLOW.length - 1 && (
              <div
                className={cn(
                  "mx-1.5 h-0.5 w-4 sm:w-6 rounded",
                  idx < activeIdx ? "bg-primary" : "bg-border"
                )}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}
