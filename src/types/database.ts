export type UserRole =
  | "donor"
  | "recipient"
  | "delivery_agent"
  | "waste_processor"
  | "admin";

export type DonorType = "household" | "restaurant" | "retail_outlet";
export type RecipientType =
  | "ngo"
  | "food_bank"
  | "community_kitchen"
  | "orphanage";
export type ApprovalStatus = "pending" | "approved" | "rejected" | "suspended";

export type FoodCategory =
  | "cooked_meal"
  | "dairy"
  | "bakery"
  | "fruits_vegetables"
  | "grains_pulses"
  | "packaged_dry"
  | "beverages"
  | "frozen"
  | "meat_seafood"
  | "other";

export type StorageCondition =
  | "ambient"
  | "refrigerated"
  | "frozen"
  | "hot_held";

export type DateType = "use_by" | "best_before" | "safe_until";
export type DietType = "veg" | "non_veg" | "egg" | "vegan";
export type QuantityUnit =
  | "kg"
  | "g"
  | "l"
  | "ml"
  | "pieces"
  | "packs"
  | "meals";

export type InventoryStatus =
  | "available"
  | "reserved_for_donation"
  | "donated"
  | "sent_to_waste"
  | "consumed"
  | "discarded";

export type DonationStatus =
  | "listed"
  | "claimed"
  | "assigned"
  | "picked_up"
  | "delivered"
  | "confirmed"
  | "cancelled"
  | "expired";

export type OtpPurpose = "pickup" | "delivery";

export type WasteCategory =
  | "organic_cooked"
  | "spoiled_produce"
  | "expired_packaged"
  | "dairy_waste"
  | "mixed_biodegradable";

export type WasteStatus =
  | "requested"
  | "accepted"
  | "collected"
  | "processed"
  | "cancelled";

export type ProcessingMethod =
  | "composting"
  | "biogas"
  | "animal_feed"
  | "biodiesel"
  | "other";

export type AlertType =
  | "expiry_3d"
  | "expiry_1d"
  | "cooked_soon"
  | "expired"
  | "donation_claimed"
  | "delivery_assigned"
  | "delivery_update"
  | "waste_update"
  | "account_approval"
  | "system";

export type ReportReason =
  | "unsafe_food"
  | "misrepresented_item"
  | "no_show"
  | "hygiene_issue"
  | "expired_listing"
  | "abuse"
  | "other";

export type ReportStatus = "open" | "reviewing" | "resolved" | "dismissed";

export type FreshnessState = "fresh" | "expiring_soon" | "expired";

export interface Profile {
  id: string;
  role: UserRole;
  display_name: string;
  org_name: string | null;
  donor_type: DonorType | null;
  recipient_type: RecipientType | null;
  approval_status: ApprovalStatus;
  approved_by: string | null;
  approved_at: string | null;
  rejection_reason: string | null;
  city: string | null;
  area_label: string | null;
  fssai_license_no: string | null;
  registration_no: string | null;
  vehicle_type: string | null;
  is_active: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProfilePrivateContact {
  user_id: string;
  phone: string;
  full_address: string;
  landmark: string | null;
  updated_at: string;
}

export interface InventoryItem {
  id: string;
  owner_id: string;
  name: string;
  category: FoodCategory;
  diet_type: DietType;
  quantity: number;
  unit: QuantityUnit;
  estimated_weight_kg: number;
  storage_condition: StorageCondition;
  is_sealed_packaged: boolean;
  has_original_label: boolean;
  date_type: DateType;
  expiry_date: string | null;
  prepared_at: string | null;
  safe_until: string | null;
  expiry_at: string;
  batch_number: string | null;
  manufacturing_date: string | null;
  storage_temp_c: number | null;
  photo_path: string | null;
  notes: string | null;
  status: InventoryStatus;
  created_at: string;
  updated_at: string;
}

export interface DonationListing {
  id: string;
  inventory_item_id: string | null;
  donor_id: string;
  title: string;
  description: string | null;
  category: FoodCategory;
  diet_type: DietType;
  quantity: number;
  unit: QuantityUnit;
  estimated_weight_kg: number;
  storage_condition: StorageCondition;
  is_sealed_packaged: boolean;
  has_original_label: boolean;
  date_type: DateType;
  prepared_at: string | null;
  expiry_at: string;
  handover_temp_c: number | null;
  photo_path: string;
  pickup_window_start: string;
  pickup_window_end: string;
  pickup_area_label: string;
  status: DonationStatus;
  claimed_by: string | null;
  claimed_at: string | null;
  assigned_agent_id: string | null;
  assigned_at: string | null;
  picked_up_at: string | null;
  delivered_at: string | null;
  confirmed_at: string | null;
  cancelled_at: string | null;
  cancelled_by: string | null;
  cancellation_reason: string | null;
  safety_checklist_confirmed: boolean;
  safety_checklist_json: Record<string, boolean>;
  safety_checklist_confirmed_at: string;
  created_at: string;
  updated_at: string;
}

export interface NearbyDonation {
  id: string;
  donor_id: string;
  donor_name: string;
  donor_type: DonorType | null;
  title: string;
  description: string | null;
  category: FoodCategory;
  diet_type: DietType;
  quantity: number;
  unit: QuantityUnit;
  estimated_weight_kg: number;
  storage_condition: StorageCondition;
  is_sealed_packaged: boolean;
  date_type: DateType;
  prepared_at: string | null;
  expiry_at: string;
  photo_path: string;
  pickup_window_start: string;
  pickup_window_end: string;
  pickup_area_label: string;
  pickup_lat: number;
  pickup_lng: number;
  distance_km: number;
  status: DonationStatus;
}

export interface DonationPrivateDetails {
  donation_id: string;
  exact_address: string;
  landmark: string | null;
  contact_phone: string;
  pickup_instructions: string | null;
}

export interface DonationStatusLog {
  id: string;
  donation_id: string;
  from_status: DonationStatus | null;
  to_status: DonationStatus;
  changed_by: string | null;
  note: string | null;
  created_at: string;
}

export interface WasteRequest {
  id: string;
  inventory_item_id: string | null;
  donation_id: string | null;
  requester_id: string;
  processor_id: string | null;
  title: string;
  waste_category: WasteCategory;
  quantity: number;
  unit: QuantityUnit;
  estimated_weight_kg: number;
  description: string | null;
  photo_path: string | null;
  pickup_window_start: string;
  pickup_window_end: string;
  pickup_area_label: string;
  status: WasteStatus;
  accepted_at: string | null;
  collected_at: string | null;
  processed_at: string | null;
  processing_method: ProcessingMethod | null;
  created_at: string;
  updated_at: string;
}

export interface WastePrivateDetails {
  waste_request_id: string;
  exact_address: string;
  landmark: string | null;
  contact_phone: string;
  pickup_instructions: string | null;
}

export interface AlertItem {
  id: string;
  user_id: string;
  type: AlertType;
  title: string;
  message: string;
  inventory_item_id: string | null;
  donation_id: string | null;
  waste_request_id: string | null;
  is_read: boolean;
  read_at: string | null;
  created_at: string;
}

export interface ReportItem {
  id: string;
  reporter_id: string;
  reported_user_id: string | null;
  donation_id: string | null;
  waste_request_id: string | null;
  reason: ReportReason;
  description: string;
  evidence_path: string | null;
  status: ReportStatus;
  admin_notes: string | null;
  resolved_by: string | null;
  resolved_at: string | null;
  created_at: string;
}

export interface AdminAnalytics {
  kg_saved: number;
  donations_completed: number;
  active_listings: number;
  kg_sent_to_waste: number;
  pending_approvals: number;
  open_reports: number;
}
