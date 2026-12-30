import { z } from "zod";

export const signupSchema = z
  .object({
    email: z.string().trim().email("Enter a valid email address."),
    password: z
      .string()
      .min(8, "Password must be at least 8 characters.")
      .max(72, "Password is too long."),
    display_name: z.string().trim().min(2, "Enter your full name.").max(80),
    role: z.enum(["donor", "recipient", "delivery_agent", "waste_processor"]),
    donor_type: z.enum(["household", "restaurant", "retail_outlet"]).optional(),
    recipient_type: z
      .enum(["ngo", "food_bank", "community_kitchen", "orphanage"])
      .optional(),
    org_name: z.string().trim().max(120).optional(),
    phone: z.string().trim().min(8, "Enter a valid phone number.").max(20),
    full_address: z.string().trim().min(5, "Enter your address.").max(250),
    city: z.string().trim().min(2, "Enter your city.").max(80),
    area_label: z.string().trim().min(2, "Enter your neighborhood/area.").max(100),
    fssai_license_no: z.string().trim().max(60).optional(),
    registration_no: z.string().trim().max(60).optional(),
    vehicle_type: z.string().trim().max(60).optional(),
  })
  .superRefine((val, ctx) => {
    if (val.role === "donor" && !val.donor_type) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["donor_type"],
        message: "Select donor type.",
      });
    }
    if (val.role === "recipient" && !val.recipient_type) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["recipient_type"],
        message: "Select recipient organization type.",
      });
    }
    const needsOrgName =
      val.role === "recipient" ||
      val.role === "waste_processor" ||
      (val.role === "donor" && val.donor_type !== "household");
    if (needsOrgName && (!val.org_name || val.org_name.length < 2)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["org_name"],
        message: "Organization / business name is required.",
      });
    }
    if (val.role === "delivery_agent" && (!val.vehicle_type || val.vehicle_type.length < 2)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["vehicle_type"],
        message: "Vehicle type is required for delivery agents.",
      });
    }
  });

export const loginSchema = z.object({
  email: z.string().trim().email("Enter a valid email address."),
  password: z.string().min(1, "Enter your password."),
});

export const inventorySchema = z
  .object({
    name: z.string().trim().min(2, "Item name must be at least 2 characters.").max(120),
    category: z.enum([
      "cooked_meal",
      "dairy",
      "bakery",
      "fruits_vegetables",
      "grains_pulses",
      "packaged_dry",
      "beverages",
      "frozen",
      "meat_seafood",
      "other",
    ]),
    diet_type: z.enum(["veg", "non_veg", "egg", "vegan"]),
    quantity: z.coerce.number().positive("Quantity must be greater than 0.").max(100000),
    unit: z.enum(["kg", "g", "l", "ml", "pieces", "packs", "meals"]),
    estimated_weight_kg: z.coerce.number().positive("Weight (kg) must be > 0.").max(50000),
    storage_condition: z.enum(["ambient", "refrigerated", "frozen", "hot_held"]),
    is_sealed_packaged: z.boolean().default(false),
    has_original_label: z.boolean().default(false),
    date_type: z.enum(["use_by", "best_before", "safe_until"]),
    expiry_date: z.string().optional().nullable(),
    prepared_at: z.string().optional().nullable(),
    safe_until: z.string().optional().nullable(),
    batch_number: z.string().trim().max(60).optional().nullable(),
    manufacturing_date: z.string().optional().nullable(),
    storage_temp_c: z.coerce.number().min(-40).max(120).optional().nullable(),
    notes: z.string().trim().max(400).optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (val.category === "cooked_meal") {
      if (!val.prepared_at) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["prepared_at"],
          message: "Preparation time is required for cooked food.",
        });
      }
      if (!val.safe_until) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ["safe_until"],
          message: "Safe-until time is required for cooked food.",
        });
      }
      if (val.prepared_at && val.safe_until) {
        if (new Date(val.safe_until).getTime() <= new Date(val.prepared_at).getTime()) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["safe_until"],
            message: "Safe-until time must be after preparation time.",
          });
        }
      }
    } else if (!val.expiry_date) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["expiry_date"],
        message: "Expiry date is required.",
      });
    }
  });

export const safetyChecklistSchema = z.object({
  no_spoilage: z.literal(true, {
    errorMap: () => ({ message: "Confirm food has no odor, mold, or visible spoilage." }),
  }),
  hygienic_packaging: z.literal(true, {
    errorMap: () => ({ message: "Confirm food is stored in clean, food-grade containers/seals." }),
  }),
  temp_maintained: z.literal(true, {
    errorMap: () => ({ message: "Confirm safe temperature was maintained (cold <7°C / hot ≥60°C)." }),
  }),
  accurate_time: z.literal(true, {
    errorMap: () => ({ message: "Confirm expiry / preparation & safe-until times are accurate." }),
  }),
  label_intact: z.boolean().optional(),
});

export const donationSchema = z
  .object({
    inventory_item_id: z.string().uuid().optional().nullable(),
    title: z.string().trim().min(3, "Title must be at least 3 characters.").max(120),
    description: z.string().trim().max(500).optional().nullable(),
    category: z.enum([
      "cooked_meal",
      "dairy",
      "bakery",
      "fruits_vegetables",
      "grains_pulses",
      "packaged_dry",
      "beverages",
      "frozen",
      "meat_seafood",
      "other",
    ]),
    diet_type: z.enum(["veg", "non_veg", "egg", "vegan"]),
    quantity: z.coerce.number().positive().max(100000),
    unit: z.enum(["kg", "g", "l", "ml", "pieces", "packs", "meals"]),
    estimated_weight_kg: z.coerce.number().positive().max(50000),
    storage_condition: z.enum(["ambient", "refrigerated", "frozen", "hot_held"]),
    is_sealed_packaged: z.boolean(),
    has_original_label: z.boolean(),
    date_type: z.enum(["use_by", "best_before", "safe_until"]),
    prepared_at: z.string().optional().nullable(),
    expiry_at: z.string().min(1, "Expiry/safe-until timestamp is required."),
    handover_temp_c: z.coerce.number().min(-40).max(120).optional().nullable(),
    photo_path: z.string().trim().min(1, "Upload a photo of the surplus food."),
    pickup_window_start: z.string().min(1, "Pickup start time is required."),
    pickup_window_end: z.string().min(1, "Pickup end time is required."),
    pickup_area_label: z.string().trim().min(2, "Area/neighborhood is required.").max(100),
    pickup_lat: z.coerce.number().min(-90).max(90),
    pickup_lng: z.coerce.number().min(-180).max(180),
    exact_address: z.string().trim().min(5, "Exact pickup address is required.").max(250),
    landmark: z.string().trim().max(120).optional().nullable(),
    contact_phone: z.string().trim().min(8, "Contact phone is required.").max(20),
    pickup_instructions: z.string().trim().max(300).optional().nullable(),
    safety_checklist: safetyChecklistSchema,
  })
  .superRefine((val, ctx) => {
    const start = new Date(val.pickup_window_start).getTime();
    const end = new Date(val.pickup_window_end).getTime();
    const expiry = new Date(val.expiry_at).getTime();

    if (expiry <= Date.now()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["expiry_at"],
        message: "Cannot donate food past its expiry or safe-until time.",
      });
    }
    if (end <= start) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pickup_window_end"],
        message: "Pickup window end must be after start.",
      });
    }
    if (end > expiry) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pickup_window_end"],
        message: "Pickup window must end before the food expiry/safe-until time.",
      });
    }
    if (val.is_sealed_packaged && !val.has_original_label) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["has_original_label"],
        message: "Packaged food must keep its original untampered label.",
      });
    }
  });

export const wasteRequestSchema = z
  .object({
    inventory_item_id: z.string().uuid().optional().nullable(),
    donation_id: z.string().uuid().optional().nullable(),
    title: z.string().trim().min(3, "Title is required.").max(120),
    waste_category: z.enum([
      "organic_cooked",
      "spoiled_produce",
      "expired_packaged",
      "dairy_waste",
      "mixed_biodegradable",
    ]),
    quantity: z.coerce.number().positive().max(100000),
    unit: z.enum(["kg", "g", "l", "ml", "pieces", "packs", "meals"]),
    estimated_weight_kg: z.coerce.number().positive().max(50000),
    description: z.string().trim().max(500).optional().nullable(),
    photo_path: z.string().optional().nullable(),
    pickup_window_start: z.string().min(1),
    pickup_window_end: z.string().min(1),
    pickup_area_label: z.string().trim().min(2).max(100),
    pickup_lat: z.coerce.number().min(-90).max(90),
    pickup_lng: z.coerce.number().min(-180).max(180),
    exact_address: z.string().trim().min(5).max(250),
    landmark: z.string().trim().max(120).optional().nullable(),
    contact_phone: z.string().trim().min(8).max(20),
    pickup_instructions: z.string().trim().max(300).optional().nullable(),
  })
  .superRefine((val, ctx) => {
    if (new Date(val.pickup_window_end).getTime() <= new Date(val.pickup_window_start).getTime()) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["pickup_window_end"],
        message: "Pickup window end must be after start.",
      });
    }
  });

export const reportSchema = z.object({
  reported_user_id: z.string().uuid().optional().nullable(),
  donation_id: z.string().uuid().optional().nullable(),
  waste_request_id: z.string().uuid().optional().nullable(),
  reason: z.enum([
    "unsafe_food",
    "misrepresented_item",
    "no_show",
    "hygiene_issue",
    "expired_listing",
    "abuse",
    "other",
  ]),
  description: z.string().trim().min(10, "Please describe the issue (at least 10 chars).").max(1000),
});
