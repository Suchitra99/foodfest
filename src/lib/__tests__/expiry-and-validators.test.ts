import { describe, it, expect } from "vitest";
import {
  getFreshnessState,
  getAlertTier,
  isEligibleForDonation,
  estimateWeightKg,
  ONE_DAY_MS,
  TWO_HOURS_MS,
} from "../expiry";
import { inventorySchema, safetyChecklistSchema } from "../validators/schemas";
import { csvEscape } from "../utils";

const NOW = new Date("2026-12-26T12:00:00Z");

describe("Expiry freshness & alert logic", () => {
  it("marks packaged food > 3 days out as fresh", () => {
    const expiry = new Date(NOW.getTime() + 5 * ONE_DAY_MS);
    expect(getFreshnessState(expiry, "packaged_dry", NOW)).toBe("fresh");
    expect(getAlertTier(expiry, "packaged_dry", NOW)).toBeNull();
  });

  it("triggers 3-day and 1-day alerts for packaged food", () => {
    const inTwoDays = new Date(NOW.getTime() + 2 * ONE_DAY_MS);
    expect(getFreshnessState(inTwoDays, "dairy", NOW)).toBe("expiring_soon");
    expect(getAlertTier(inTwoDays, "dairy", NOW)).toBe("expiry_3d");

    const inHalfDay = new Date(NOW.getTime() + 12 * 3600 * 1000);
    expect(getAlertTier(inHalfDay, "dairy", NOW)).toBe("expiry_1d");
  });

  it("uses hour-based threshold (<=2h) for cooked meals", () => {
    const inThreeHours = new Date(NOW.getTime() + 3 * 3600 * 1000);
    expect(getFreshnessState(inThreeHours, "cooked_meal", NOW)).toBe("fresh");
    expect(getAlertTier(inThreeHours, "cooked_meal", NOW)).toBeNull();

    const inNinetyMin = new Date(NOW.getTime() + 90 * 60 * 1000);
    expect(getFreshnessState(inNinetyMin, "cooked_meal", NOW)).toBe("expiring_soon");
    expect(getAlertTier(inNinetyMin, "cooked_meal", NOW)).toBe("cooked_soon");
  });

  it("marks past-expiry items as expired", () => {
    const past = new Date(NOW.getTime() - 1000);
    expect(getFreshnessState(past, "cooked_meal", NOW)).toBe("expired");
    expect(getAlertTier(past, "dairy", NOW)).toBe("expired");
  });
});

describe("Donation eligibility business rules", () => {
  it("blocks expired items for all donors", () => {
    const res = isEligibleForDonation({
      expiryAt: new Date(NOW.getTime() - TWO_HOURS_MS),
      category: "bakery",
      donorType: "restaurant",
      isSealedPackaged: true,
      hasOriginalLabel: true,
      now: NOW,
    });
    expect(res.eligible).toBe(false);
  });

  it("blocks households from donating cooked meals or unsealed items", () => {
    const future = new Date(NOW.getTime() + 2 * ONE_DAY_MS);
    expect(
      isEligibleForDonation({
        expiryAt: future,
        category: "cooked_meal",
        donorType: "household",
        isSealedPackaged: false,
        hasOriginalLabel: false,
        now: NOW,
      }).eligible
    ).toBe(false);

    expect(
      isEligibleForDonation({
        expiryAt: future,
        category: "packaged_dry",
        donorType: "household",
        isSealedPackaged: true,
        hasOriginalLabel: false,
        now: NOW,
      }).eligible
    ).toBe(false);

    expect(
      isEligibleForDonation({
        expiryAt: future,
        category: "packaged_dry",
        donorType: "household",
        isSealedPackaged: true,
        hasOriginalLabel: true,
        now: NOW,
      }).eligible
    ).toBe(true);
  });
});

describe("Zod validators & utilities", () => {
  it("requires prepared_at and safe_until for cooked_meal inventory items", () => {
    const bad = inventorySchema.safeParse({
      name: "Dal Rice",
      category: "cooked_meal",
      diet_type: "veg",
      quantity: 10,
      unit: "meals",
      estimated_weight_kg: 3.5,
      storage_condition: "hot_held",
      date_type: "safe_until",
    });
    expect(bad.success).toBe(false);
  });

  it("requires all safety checklist checkboxes to be true", () => {
    expect(
      safetyChecklistSchema.safeParse({
        no_spoilage: true,
        hygienic_packaging: true,
        temp_maintained: true,
        accurate_time: false,
      }).success
    ).toBe(false);
  });

  it("estimates weights and escapes CSV values properly", () => {
    expect(estimateWeightKg(10, "meals")).toBe(3.5);
    expect(estimateWeightKg(500, "g")).toBe(0.5);
    expect(csvEscape('Bread, "Whole"')).toBe('"Bread, ""Whole"""');
  });
});
