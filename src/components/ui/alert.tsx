import * as React from "react";
import { cn } from "@/lib/utils";
import { AlertCircle, CheckCircle2, Info, AlertTriangle } from "lucide-react";

type AlertVariant = "info" | "success" | "warning" | "error";

const styles: Record<AlertVariant, string> = {
  info: "border-sky-200 bg-sky-50 text-sky-900",
  success: "border-emerald-200 bg-emerald-50 text-emerald-900",
  warning: "border-amber-200 bg-amber-50 text-amber-900",
  error: "border-rose-200 bg-rose-50 text-rose-900",
};

const icons: Record<AlertVariant, React.ReactNode> = {
  info: <Info className="h-4 w-4 shrink-0 text-sky-600 mt-0.5" />,
  success: <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 mt-0.5" />,
  warning: <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />,
  error: <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />,
};

export function AlertBox({
  variant = "info",
  title,
  children,
  className,
}: {
  variant?: AlertVariant;
  title?: string;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-2.5 rounded-lg border px-3.5 py-3 text-sm",
        styles[variant],
        className
      )}
    >
      {icons[variant]}
      <div className="space-y-0.5">
        {title && <p className="font-semibold">{title}</p>}
        <div className="leading-relaxed">{children}</div>
      </div>
    </div>
  );
}
