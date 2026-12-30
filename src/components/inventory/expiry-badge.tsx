import { FRESHNESS_STYLES, formatTimeRemaining, getFreshnessState } from "@/lib/expiry";
import type { FoodCategory } from "@/types/database";
import { cn } from "@/lib/utils";

export function ExpiryBadge({
  expiryAt,
  category,
  showCountdown = true,
  className,
}: {
  expiryAt: string;
  category: FoodCategory;
  showCountdown?: boolean;
  className?: string;
}) {
  const state = getFreshnessState(expiryAt, category);
  const style = FRESHNESS_STYLES[state];
  const countdown = formatTimeRemaining(expiryAt);

  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-xs font-medium",
        style.badgeClass,
        className
      )}
    >
      <span className={cn("h-1.5 w-1.5 rounded-full", style.dotClass)} />
      <span>{style.label}</span>
      {showCountdown && <span className="opacity-80">• {countdown}</span>}
    </span>
  );
}
