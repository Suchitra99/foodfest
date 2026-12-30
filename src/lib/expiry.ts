import type { FoodCategory, FreshnessState, QuantityUnit } from "@/types/database";

export const THREE_DAYS_MS = 3 * 24 * 60 * 60 * 1000;
export const ONE_DAY_MS = 24 * 60 * 60 * 1000;
export const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
export const ONE_HOUR_MS = 60 * 60 * 1000;

/**
 * Computes freshness state from canonical expiry_at timestamp.
 * - Cooked food: "expiring_soon" when <= 2 hours remaining.
 * - Other food:  "expiring_soon" when <= 3 days remaining.
 */
export function getFreshnessState(
  expiryAt: string | Date,
  category: FoodCategory,
  now: Date = new Date()
): FreshnessState {
  const expiryMs = new Date(expiryAt).getTime();
  const remainingMs = expiryMs - now.getTime();

  if (remainingMs <= 0) return "expired";
  if (category === "cooked_meal") {
    return remainingMs <= TWO_HOURS_MS ? "expiring_soon" : "fresh";
  }
  return remainingMs <= THREE_DAYS_MS ? "expiring_soon" : "fresh";
}

/**
 * Returns human-readable countdown string (e.g. "2d 4h left", "45m left", "Expired 3h ago").
 */
export function formatTimeRemaining(
  expiryAt: string | Date,
  now: Date = new Date()
): string {
  const diffMs = new Date(expiryAt).getTime() - now.getTime();
  const absMs = Math.abs(diffMs);

  const minutes = Math.floor(absMs / (60 * 1000));
  const hours = Math.floor(absMs / (60 * 60 * 1000));
  const days = Math.floor(absMs / (24 * 60 * 60 * 1000));

  let label: string;
  if (days >= 1) {
    const remHours = hours % 24;
    label = remHours > 0 ? `${days}d ${remHours}h` : `${days}d`;
  } else if (hours >= 1) {
    const remMin = minutes % 60;
    label = remMin > 0 ? `${hours}h ${remMin}m` : `${hours}h`;
  } else {
    label = `${Math.max(1, minutes)}m`;
  }

  return diffMs <= 0 ? `Expired ${label} ago` : `${label} left`;
}

/**
 * Helper to determine alert tier for inventory items.
 */
export function getAlertTier(
  expiryAt: string | Date,
  category: FoodCategory,
  now: Date = new Date()
): "expired" | "cooked_soon" | "expiry_1d" | "expiry_3d" | null {
  const diffMs = new Date(expiryAt).getTime() - now.getTime();
  if (diffMs <= 0) return "expired";

  if (category === "cooked_meal") {
    return diffMs <= TWO_HOURS_MS ? "cooked_soon" : null;
  }

  if (diffMs <= ONE_DAY_MS) return "expiry_1d";
  if (diffMs <= THREE_DAYS_MS) return "expiry_3d";
  return null;
}

/**
 * Best-effort conversion to kilograms for impact analytics when user doesn't
 * override estimated weight explicitly.
 */
export function estimateWeightKg(quantity: number, unit: QuantityUnit): number {
  switch (unit) {
    case "kg":
      return Number(quantity.toFixed(3));
    case "g":
      return Number((quantity / 1000).toFixed(3));
    case "l":
      return Number(quantity.toFixed(3));
    case "ml":
      return Number((quantity / 1000).toFixed(3));
    case "meals":
      return Number((quantity * 0.35).toFixed(3)); // ~350g avg meal
    case "packs":
      return Number((quantity * 0.4).toFixed(3));
    case "pieces":
      return Number((quantity * 0.15).toFixed(3));
  }
}

export const FRESHNESS_STYLES: Record<
  FreshnessState,
  { label: string; badgeClass: string; dotClass: string; borderClass: string }
> = {
  fresh: {
    label: "Fresh",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    dotClass: "bg-emerald-500",
    borderClass: "border-l-emerald-500",
  },
  expiring_soon: {
    label: "Expiring Soon",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    dotClass: "bg-amber-500",
    borderClass: "border-l-amber-500",
  },
  expired: {
    label: "Expired",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    dotClass: "bg-rose-500",
    borderClass: "border-l-rose-500",
  },
};

export function isEligibleForDonation(params: {
  expiryAt: string | Date;
  category: FoodCategory;
  donorType: "household" | "restaurant" | "retail_outlet" | null;
  isSealedPackaged: boolean;
  hasOriginalLabel: boolean;
  now?: Date;
}): { eligible: boolean; reason: string | null } {
  const now = params.now ?? new Date();
  if (new Date(params.expiryAt).getTime() <= now.getTime()) {
    return {
      eligible: false,
      reason: "Past expiry / safe-until time. Route to biodegradable waste processing.",
    };
  }
  if (params.donorType === "household") {
    if (params.category === "cooked_meal") {
      return {
        eligible: false,
        reason: "Households cannot donate cooked meals; only sealed, packaged food is allowed.",
      };
    }
    if (!params.isSealedPackaged || !params.hasOriginalLabel) {
      return {
        eligible: false,
        reason: "Households may donate only sealed, packaged food with its original label.",
      };
    }
  }
  if (params.isSealedPackaged && !params.hasOriginalLabel) {
    return {
      eligible: false,
      reason: "Packaged food must retain its original untampered label (FSSAI 2019).",
    };
  }
  return { eligible: true, reason: null };
}
