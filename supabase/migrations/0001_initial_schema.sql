-- =============================================================================
-- Food Waste Reduction and Expiry Management System
-- Migration 0001: Core Schema, PostGIS, Business Rule Triggers, RPCs & RLS
-- =============================================================================
-- Student-friendly notes:
--   * Every rule that matters for safety/privacy/concurrency is enforced right
--     here in PostgreSQL so even simultaneous requests stay safe.
--   * Exact addresses and phone numbers live in separate *_private_* tables
--     so browsing public listings never leaks personal contact details.
--   * Run this in Supabase SQL Editor (or via `supabase db push`).
-- =============================================================================

-- 1. EXTENSIONS ---------------------------------------------------------------
create extension if not exists "pgcrypto";
create extension if not exists "postgis";

-- 2. ENUMS --------------------------------------------------------------------
create type public.user_role as enum (
  'donor',
  'recipient',
  'delivery_agent',
  'waste_processor',
  'admin'
);

create type public.donor_type as enum (
  'household',
  'restaurant',
  'retail_outlet'
);

create type public.recipient_type as enum (
  'ngo',
  'food_bank',
  'community_kitchen',
  'orphanage'
);

create type public.approval_status as enum (
  'pending',
  'approved',
  'rejected',
  'suspended'
);

create type public.food_category as enum (
  'cooked_meal',
  'dairy',
  'bakery',
  'fruits_vegetables',
  'grains_pulses',
  'packaged_dry',
  'beverages',
  'frozen',
  'meat_seafood',
  'other'
);

create type public.storage_condition as enum (
  'ambient',
  'refrigerated',
  'frozen',
  'hot_held'
);

create type public.date_type as enum (
  'use_by',
  'best_before',
  'safe_until'
);

-- FSSAI requires Veg / Non-Veg declaration for prepared/cooked donated food.
create type public.diet_type as enum (
  'veg',
  'non_veg',
  'egg',
  'vegan'
);

create type public.quantity_unit as enum (
  'kg',
  'g',
  'l',
  'ml',
  'pieces',
  'packs',
  'meals'
);

create type public.inventory_status as enum (
  'available',
  'reserved_for_donation',
  'donated',
  'sent_to_waste',
  'consumed',
  'discarded'
);

create type public.donation_status as enum (
  'listed',
  'claimed',
  'assigned',
  'picked_up',
  'delivered',
  'confirmed',
  'cancelled',
  'expired'
);

create type public.otp_purpose as enum (
  'pickup',
  'delivery'
);

create type public.waste_category as enum (
  'organic_cooked',
  'spoiled_produce',
  'expired_packaged',
  'dairy_waste',
  'mixed_biodegradable'
);

create type public.waste_status as enum (
  'requested',
  'accepted',
  'collected',
  'processed',
  'cancelled'
);

create type public.processing_method as enum (
  'composting',
  'biogas',
  'animal_feed',
  'biodiesel',
  'other'
);

create type public.alert_type as enum (
  'expiry_3d',
  'expiry_1d',
  'cooked_soon',
  'expired',
  'donation_claimed',
  'delivery_assigned',
  'delivery_update',
  'waste_update',
  'account_approval',
  'system'
);

create type public.report_reason as enum (
  'unsafe_food',
  'misrepresented_item',
  'no_show',
  'hygiene_issue',
  'expired_listing',
  'abuse',
  'other'
);

create type public.report_status as enum (
  'open',
  'reviewing',
  'resolved',
  'dismissed'
);

-- 3. COMMON UTILITY TRIGGERS --------------------------------------------------
create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- Prevent UPDATE or DELETE on append-only audit log tables.
create or replace function public.prevent_log_mutation()
returns trigger
language plpgsql
as $$
begin
  raise exception 'Audit log table % is append-only.', tg_table_name;
end;
$$;

-- 4. PROFILES & PRIVATE CONTACTS ----------------------------------------------
-- Public-safe profile info (NO raw phone or street address here!).
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  role public.user_role not null,
  display_name text not null check (char_length(trim(display_name)) >= 2),
  org_name text,
  donor_type public.donor_type,
  recipient_type public.recipient_type,
  approval_status public.approval_status not null default 'pending',
  approved_by uuid references public.profiles (id) on delete set null,
  approved_at timestamptz,
  rejection_reason text,
  city text,
  area_label text,                              -- e.g., "Indiranagar, Bengaluru"
  approx_location geography(Point, 4326),       -- Rounded/approx area point for maps
  fssai_license_no text,                        -- Optional; verify requirement per role
  registration_no text,                         -- NGO / trust / waste unit reg no.
  vehicle_type text,                            -- For delivery agents
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Role subtype consistency checks
  constraint chk_donor_type check (
    (role = 'donor' and donor_type is not null) or
    (role <> 'donor' and donor_type is null)
  ),
  constraint chk_recipient_type check (
    (role = 'recipient' and recipient_type is not null) or
    (role <> 'recipient' and recipient_type is null)
  )
);

create index idx_profiles_role_approval on public.profiles (role, approval_status);
create index idx_profiles_approx_loc on public.profiles using gist (approx_location);

create trigger trg_profiles_updated_at
  before update on public.profiles
  for each row execute function public.set_updated_at();

-- Strictly protected private contact details (only visible to owner, admin,
-- or parties sharing a donation/waste transaction).
create table public.profile_private_contacts (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  phone text not null check (char_length(trim(phone)) >= 8),
  full_address text not null check (char_length(trim(full_address)) >= 5),
  landmark text,
  exact_location geography(Point, 4326),
  updated_at timestamptz not null default now()
);

create trigger trg_private_contacts_updated_at
  before update on public.profile_private_contacts
  for each row execute function public.set_updated_at();

-- 5. INVENTORY ITEMS ----------------------------------------------------------
create table public.inventory_items (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles (id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 2),
  category public.food_category not null,
  diet_type public.diet_type not null default 'veg',
  quantity numeric(10, 2) not null check (quantity > 0),
  unit public.quantity_unit not null,
  -- Stored in kg so analytics ("kg saved", "kg to waste") stay accurate.
  estimated_weight_kg numeric(10, 3) not null check (estimated_weight_kg > 0),
  storage_condition public.storage_condition not null,
  is_sealed_packaged boolean not null default false,
  has_original_label boolean not null default false,
  date_type public.date_type not null,
  -- For packaged items, expiry_date holds the date; expiry_at is canonical UTC cutoff.
  expiry_date date,
  prepared_at timestamptz,
  safe_until timestamptz,
  expiry_at timestamptz not null,
  -- FSSAI Schedule II traceability fields (optional for households)
  batch_number text,
  manufacturing_date date,
  storage_temp_c numeric(5, 2),
  photo_path text,
  notes text,
  status public.inventory_status not null default 'available',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  -- Cooked food MUST include preparation time and safe-until time.
  constraint chk_cooked_food_times check (
    category <> 'cooked_meal' or (
      date_type = 'safe_until'
      and prepared_at is not null
      and safe_until is not null
      and safe_until > prepared_at
    )
  ),
  -- Non-cooked items must have an expiry_date.
  constraint chk_non_cooked_expiry check (
    category = 'cooked_meal' or expiry_date is not null
  )
);

create index idx_inventory_owner_status on public.inventory_items (owner_id, status);
create index idx_inventory_expiry_at on public.inventory_items (expiry_at)
  where status = 'available';

create trigger trg_inventory_updated_at
  before update on public.inventory_items
  for each row execute function public.set_updated_at();

-- Helper: sync canonical expiry_at for inventory items before insert/update.
create or replace function public.sync_inventory_expiry_at()
returns trigger
language plpgsql
as $$
begin
  if new.category = 'cooked_meal' then
    new.expiry_at := new.safe_until;
  elsif new.expiry_date is not null then
    -- Treat date-only expiry as end of day (23:59:59) in IST (+05:30).
    -- Adjust timezone if deploying outside India.
    new.expiry_at := ((new.expiry_date::text || ' 23:59:59')::timestamp at time zone 'Asia/Kolkata');
  end if;
  return new;
end;
$$;

create trigger trg_inventory_sync_expiry
  before insert or update on public.inventory_items
  for each row execute function public.sync_inventory_expiry_at();

-- 6. DONATION LISTINGS, PRIVATE DETAILS, OTPS & AUDIT LOGS --------------------
create table public.donation_listings (
  id uuid primary key default gen_random_uuid(),
  inventory_item_id uuid references public.inventory_items (id) on delete set null,
  donor_id uuid not null references public.profiles (id) on delete cascade,
  title text not null check (char_length(trim(title)) >= 3),
  description text,
  category public.food_category not null,
  diet_type public.diet_type not null default 'veg',
  quantity numeric(10, 2) not null check (quantity > 0),
  unit public.quantity_unit not null,
  estimated_weight_kg numeric(10, 3) not null check (estimated_weight_kg > 0),
  storage_condition public.storage_condition not null,
  is_sealed_packaged boolean not null default false,
  has_original_label boolean not null default false,
  date_type public.date_type not null,
  prepared_at timestamptz,
  expiry_at timestamptz not null,
  handover_temp_c numeric(5, 2),               -- FSSAI Schedule II field
  photo_path text not null,
  pickup_window_start timestamptz not null,
  pickup_window_end timestamptz not null,
  pickup_area_label text not null,             -- Public area label only (e.g., neighborhood)
  pickup_location geography(Point, 4326) not null, -- Approx point for PostGIS distance sort
  status public.donation_status not null default 'listed',

  -- Participation & timestamps
  claimed_by uuid references public.profiles (id) on delete set null,
  claimed_at timestamptz,
  assigned_agent_id uuid references public.profiles (id) on delete set null,
  assigned_at timestamptz,
  picked_up_at timestamptz,
  delivered_at timestamptz,
  confirmed_at timestamptz,
  cancelled_at timestamptz,
  cancelled_by uuid references public.profiles (id) on delete set null,
  cancellation_reason text,

  -- Mandatory food safety checklist before listing
  safety_checklist_confirmed boolean not null check (safety_checklist_confirmed = true),
  safety_checklist_json jsonb not null default '{}'::jsonb,
  safety_checklist_confirmed_at timestamptz not null default now(),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),

  constraint chk_pickup_window check (pickup_window_end > pickup_window_start)
);

create index idx_donations_status_expiry on public.donation_listings (status, expiry_at);
create index idx_donations_pickup_loc on public.donation_listings using gist (pickup_location);
create index idx_donations_donor on public.donation_listings (donor_id, status);
create index idx_donations_claimed_by on public.donation_listings (claimed_by, status);
create index idx_donations_agent on public.donation_listings (assigned_agent_id, status);

create trigger trg_donations_updated_at
  before update on public.donation_listings
  for each row execute function public.set_updated_at();

-- Exact pickup street address & phone (NEVER exposed when merely browsing listings!)
create table public.donation_private_details (
  donation_id uuid primary key references public.donation_listings (id) on delete cascade,
  exact_address text not null check (char_length(trim(exact_address)) >= 5),
  landmark text,
  contact_phone text not null check (char_length(trim(contact_phone)) >= 8),
  pickup_instructions text,
  exact_location geography(Point, 4326)
);

-- Hashed one-time codes for pickup and delivery verification (no plaintext stored).
create table public.donation_otps (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null references public.donation_listings (id) on delete cascade,
  purpose public.otp_purpose not null,
  code_hash text not null,
  salt text not null,
  expires_at timestamptz not null,
  attempts integer not null default 0 check (attempts >= 0 and attempts <= 10),
  verified_at timestamptz,
  verified_by uuid references public.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (donation_id, purpose)
);

-- Immutable status history log for every donation transition.
create table public.donation_status_logs (
  id uuid primary key default gen_random_uuid(),
  donation_id uuid not null references public.donation_listings (id) on delete cascade,
  from_status public.donation_status,
  to_status public.donation_status not null,
  changed_by uuid references public.profiles (id) on delete set null,
  note text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create index idx_donation_logs_donation on public.donation_status_logs (donation_id, created_at desc);

create trigger trg_donation_logs_immutable
  before update or delete on public.donation_status_logs
  for each row execute function public.prevent_log_mutation();

-- 7. WASTE REQUESTS, PRIVATE DETAILS & AUDIT LOGS -----------------------------
create table public.waste_requests (
  id uuid primary key default gen_random_uuid(),
  inventory_item_id uuid references public.inventory_items (id) on delete set null,
  donation_id uuid references public.donation_listings (id) on delete set null,
  requester_id uuid not null references public.profiles (id) on delete cascade,
  processor_id uuid references public.profiles (id) on delete set null,
  title text not null check (char_length(trim(title)) >= 3),
  waste_category public.waste_category not null,
  quantity numeric(10, 2) not null check (quantity > 0),
  unit public.quantity_unit not null,
  estimated_weight_kg numeric(10, 3) not null check (estimated_weight_kg > 0),
  description text,
  photo_path text,
  pickup_window_start timestamptz not null,
  pickup_window_end timestamptz not null,
  pickup_area_label text not null,
  pickup_location geography(Point, 4326) not null,
  status public.waste_status not null default 'requested',
  accepted_at timestamptz,
  collected_at timestamptz,
  processed_at timestamptz,
  processing_method public.processing_method,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint chk_waste_window check (pickup_window_end > pickup_window_start)
);

create index idx_waste_status on public.waste_requests (status, created_at desc);
create index idx_waste_loc on public.waste_requests using gist (pickup_location);

create trigger trg_waste_updated_at
  before update on public.waste_requests
  for each row execute function public.set_updated_at();

create table public.waste_private_details (
  waste_request_id uuid primary key references public.waste_requests (id) on delete cascade,
  exact_address text not null check (char_length(trim(exact_address)) >= 5),
  landmark text,
  contact_phone text not null check (char_length(trim(contact_phone)) >= 8),
  pickup_instructions text
);

create table public.waste_status_logs (
  id uuid primary key default gen_random_uuid(),
  waste_request_id uuid not null references public.waste_requests (id) on delete cascade,
  from_status public.waste_status,
  to_status public.waste_status not null,
  changed_by uuid references public.profiles (id) on delete set null,
  note text,
  created_at timestamptz not null default now()
);

create trigger trg_waste_logs_immutable
  before update or delete on public.waste_status_logs
  for each row execute function public.prevent_log_mutation();

-- 8. ALERTS, PUSH SUBSCRIPTIONS, REPORTS & ADMIN AUDIT ------------------------
create table public.alerts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  type public.alert_type not null,
  title text not null,
  message text not null,
  inventory_item_id uuid references public.inventory_items (id) on delete cascade,
  donation_id uuid references public.donation_listings (id) on delete cascade,
  waste_request_id uuid references public.waste_requests (id) on delete cascade,
  -- Prevents duplicate cron alerts (e.g., 'inv:<id>:expiry_3d')
  dedupe_key text unique,
  is_read boolean not null default false,
  read_at timestamptz,
  created_at timestamptz not null default now()
);

create index idx_alerts_user_unread on public.alerts (user_id, is_read, created_at desc);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles (id) on delete cascade,
  endpoint text not null unique,
  p256dh text not null,
  auth text not null,
  user_agent text,
  created_at timestamptz not null default now()
);

create table public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.profiles (id) on delete cascade,
  reported_user_id uuid references public.profiles (id) on delete set null,
  donation_id uuid references public.donation_listings (id) on delete set null,
  waste_request_id uuid references public.waste_requests (id) on delete set null,
  reason public.report_reason not null,
  description text not null check (char_length(trim(description)) >= 10),
  evidence_path text,
  status public.report_status not null default 'open',
  admin_notes text,
  resolved_by uuid references public.profiles (id) on delete set null,
  resolved_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger trg_reports_updated_at
  before update on public.reports
  for each row execute function public.set_updated_at();

create table public.admin_audit_logs (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid references public.profiles (id) on delete set null,
  action text not null,
  target_type text not null,
  target_id uuid,
  details jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create trigger trg_admin_logs_immutable
  before update or delete on public.admin_audit_logs
  for each row execute function public.prevent_log_mutation();

-- 9. HELPER FUNCTIONS FOR RLS (SECURITY DEFINER) ------------------------------
-- Note: Always pin search_path = public in SECURITY DEFINER functions.
create or replace function public.current_user_role()
returns public.user_role
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin' and is_active = true
  );
$$;

create or replace function public.is_approved_user()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and approval_status = 'approved'
      and is_active = true
  );
$$;

-- True if the logged-in user is directly involved in a donation with target_user_id.
create or replace function public.is_donation_party(p_donation_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.donation_listings d
    where d.id = p_donation_id
      and (
        d.donor_id = auth.uid()
        or d.claimed_by = auth.uid()
        or d.assigned_agent_id = auth.uid()
        or public.is_admin()
      )
  );
$$;

create or replace function public.is_waste_party(p_waste_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.waste_requests w
    where w.id = p_waste_id
      and (
        w.requester_id = auth.uid()
        or w.processor_id = auth.uid()
        or public.is_admin()
      )
  );
$$;

create or replace function public.can_view_private_contact(p_target_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select
    auth.uid() = p_target_user_id
    or public.is_admin()
    or exists (
      select 1 from public.donation_listings d
      where d.status in ('claimed', 'assigned', 'picked_up', 'delivered', 'confirmed')
        and auth.uid() in (d.donor_id, d.claimed_by, d.assigned_agent_id)
        and p_target_user_id in (d.donor_id, d.claimed_by, d.assigned_agent_id)
    )
    or exists (
      select 1 from public.waste_requests w
      where w.status in ('accepted', 'collected', 'processed')
        and auth.uid() in (w.requester_id, w.processor_id)
        and p_target_user_id in (w.requester_id, w.processor_id)
    );
$$;

-- 10. BUSINESS RULE TRIGGERS --------------------------------------------------
-- Automatically enforce safety & household rules on every new donation listing.
create or replace function public.validate_donation_insert()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_donor public.profiles%rowtype;
begin
  select * into v_donor from public.profiles where id = new.donor_id;

  if not found or v_donor.role <> 'donor' then
    raise exception 'Only donor accounts can create donation listings.';
  end if;

  if v_donor.approval_status <> 'approved' or not v_donor.is_active then
    raise exception 'Your donor account must be approved before listing donations.';
  end if;

  -- Block donation of food past its use-by, best-before, or safe-until time.
  if new.expiry_at <= now() then
    raise exception 'Cannot donate food that has already passed its expiry or safe-until time.';
  end if;

  if new.pickup_window_end > new.expiry_at then
    raise exception 'Pickup window must end before the food expiry/safe-until time.';
  end if;

  -- Business rule: households may donate ONLY sealed, packaged food with original label.
  if v_donor.donor_type = 'household' then
    if new.category = 'cooked_meal' then
      raise exception 'Households cannot donate cooked meals; only sealed, packaged food is allowed.';
    end if;
    if not new.is_sealed_packaged or not new.has_original_label then
      raise exception 'Households may donate only sealed, packaged food with its original label.';
    end if;
  end if;

  -- Cooked food requires preparation time.
  if new.category = 'cooked_meal' and new.prepared_at is null then
    raise exception 'Cooked food donations require preparation time (prepared_at).';
  end if;

  -- Pre-packed items must retain their original label per FSSAI 2019 rules.
  if new.is_sealed_packaged and not new.has_original_label then
    raise exception 'Packaged food must retain its original untampered label.';
  end if;

  return new;
end;
$$;

create trigger trg_validate_donation_insert
  before insert on public.donation_listings
  for each row execute function public.validate_donation_insert();

-- Automatically log every donation status change (insert + update).
create or replace function public.log_donation_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.donation_status_logs (donation_id, from_status, to_status, changed_by, note)
    values (new.id, null, new.status, coalesce(auth.uid(), new.donor_id), 'Listing created');
  elsif old.status is distinct from new.status then
    insert into public.donation_status_logs (donation_id, from_status, to_status, changed_by, note)
    values (new.id, old.status, new.status, auth.uid(), new.cancellation_reason);
  end if;
  return new;
end;
$$;

create trigger trg_log_donation_status
  after insert or update on public.donation_listings
  for each row execute function public.log_donation_status_change();

-- Automatically log every waste request status change.
create or replace function public.log_waste_status_change()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.waste_status_logs (waste_request_id, from_status, to_status, changed_by, note)
    values (new.id, null, new.status, coalesce(auth.uid(), new.requester_id), 'Waste request submitted');
  elsif old.status is distinct from new.status then
    insert into public.waste_status_logs (waste_request_id, from_status, to_status, changed_by, note)
    values (new.id, old.status, new.status, auth.uid(), null);
  end if;
  return new;
end;
$$;

create trigger trg_log_waste_status
  after insert or update on public.waste_requests
  for each row execute function public.log_waste_status_change();

-- Auto-create profile row on Supabase Auth signup.
-- Households are auto-approved; organizations & delivery agents start as 'pending'.
-- Security: never allow self-signup as 'admin'.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_role_text text := coalesce(new.raw_user_meta_data ->> 'role', 'donor');
  v_role public.user_role;
  v_donor_type public.donor_type;
  v_recipient_type public.recipient_type;
  v_approval public.approval_status := 'pending';
begin
  if v_role_text = 'admin' then
    raise exception 'Admin accounts cannot be self-registered.';
  end if;

  v_role := v_role_text::public.user_role;

  if v_role = 'donor' then
    v_donor_type := coalesce(new.raw_user_meta_data ->> 'donor_type', 'household')::public.donor_type;
    if v_donor_type = 'household' then
      v_approval := 'approved';
    end if;
  elsif v_role = 'recipient' then
    v_recipient_type := coalesce(new.raw_user_meta_data ->> 'recipient_type', 'ngo')::public.recipient_type;
  end if;

  insert into public.profiles (
    id, role, display_name, org_name, donor_type, recipient_type, approval_status
  )
  values (
    new.id,
    v_role,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'display_name'), ''), split_part(new.email, '@', 1)),
    nullif(trim(new.raw_user_meta_data ->> 'org_name'), ''),
    v_donor_type,
    v_recipient_type,
    v_approval
  );

  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 11. CORE ATOMIC RPC FUNCTIONS -----------------------------------------------
-- 11a. Distance-sorted open donations for approved recipients (PostGIS)
create or replace function public.get_nearby_donations(
  p_lat double precision,
  p_lng double precision,
  p_max_km double precision default 25,
  p_category public.food_category default null,
  p_diet public.diet_type default null
)
returns table (
  id uuid,
  donor_id uuid,
  donor_name text,
  donor_type public.donor_type,
  title text,
  description text,
  category public.food_category,
  diet_type public.diet_type,
  quantity numeric,
  unit public.quantity_unit,
  estimated_weight_kg numeric,
  storage_condition public.storage_condition,
  is_sealed_packaged boolean,
  date_type public.date_type,
  prepared_at timestamptz,
  expiry_at timestamptz,
  photo_path text,
  pickup_window_start timestamptz,
  pickup_window_end timestamptz,
  pickup_area_label text,
  pickup_lat double precision,
  pickup_lng double precision,
  distance_km numeric,
  status public.donation_status
)
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not (
    public.is_admin()
    or (public.current_user_role() = 'recipient' and public.is_approved_user())
  ) then
    raise exception 'Only approved recipient organizations can browse nearby donations.';
  end if;

  return query
  select
    d.id,
    d.donor_id,
    coalesce(p.org_name, p.display_name) as donor_name,
    p.donor_type,
    d.title,
    d.description,
    d.category,
    d.diet_type,
    d.quantity,
    d.unit,
    d.estimated_weight_kg,
    d.storage_condition,
    d.is_sealed_packaged,
    d.date_type,
    d.prepared_at,
    d.expiry_at,
    d.photo_path,
    d.pickup_window_start,
    d.pickup_window_end,
    d.pickup_area_label,
    st_y(d.pickup_location::geometry) as pickup_lat,
    st_x(d.pickup_location::geometry) as pickup_lng,
    round((st_distance(d.pickup_location, st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography) / 1000.0)::numeric, 2) as distance_km,
    d.status
  from public.donation_listings d
  join public.profiles p on p.id = d.donor_id
  where d.status = 'listed'
    and d.expiry_at > now()
    and d.pickup_window_end > now()
    and st_dwithin(
      d.pickup_location,
      st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography,
      p_max_km * 1000.0
    )
    and (p_category is null or d.category = p_category)
    and (p_diet is null or d.diet_type = p_diet)
  order by distance_km asc, d.expiry_at asc;
end;
$$;

-- 11b. Concurrency-safe atomic claim (ONLY ONE recipient can win!)
create or replace function public.claim_donation(p_donation_id uuid)
returns public.donation_listings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.profiles%rowtype;
  v_updated public.donation_listings%rowtype;
begin
  select * into v_user from public.profiles where id = auth.uid();
  if not found or v_user.role <> 'recipient' or v_user.approval_status <> 'approved' or not v_user.is_active then
    raise exception 'Only approved recipient organizations can claim donations.';
  end if;

  update public.donation_listings
  set status = 'claimed',
      claimed_by = auth.uid(),
      claimed_at = now()
  where id = p_donation_id
    and status = 'listed'
    and expiry_at > now()
    and pickup_window_end > now()
  returning * into v_updated;

  if not found then
    raise exception 'This donation is no longer available (already claimed or expired).';
  end if;

  insert into public.alerts (user_id, type, title, message, donation_id, dedupe_key)
  values (
    v_updated.donor_id,
    'donation_claimed',
    'Donation claimed!',
    format('"%s" was claimed by %s.', v_updated.title, coalesce(v_user.org_name, v_user.display_name)),
    v_updated.id,
    'donation:' || v_updated.id || ':claimed'
  )
  on conflict (dedupe_key) do nothing;

  return v_updated;
end;
$$;

-- 11c. Assign an approved delivery agent (by donor, recipient, or admin)
create or replace function public.assign_delivery_agent(
  p_donation_id uuid,
  p_agent_id uuid
)
returns public.donation_listings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_agent public.profiles%rowtype;
  v_donation public.donation_listings%rowtype;
begin
  select * into v_agent from public.profiles where id = p_agent_id;
  if not found or v_agent.role <> 'delivery_agent' or v_agent.approval_status <> 'approved' or not v_agent.is_active then
    raise exception 'Selected delivery agent is not approved.';
  end if;

  select * into v_donation from public.donation_listings where id = p_donation_id for update;
  if not found then
    raise exception 'Donation not found.';
  end if;

  if not (public.is_admin() or auth.uid() in (v_donation.donor_id, v_donation.claimed_by)) then
    raise exception 'Not authorized to assign a delivery agent for this donation.';
  end if;

  if v_donation.status <> 'claimed' then
    raise exception 'Delivery agent can only be assigned to a claimed donation.';
  end if;

  update public.donation_listings
  set status = 'assigned',
      assigned_agent_id = p_agent_id,
      assigned_at = now()
  where id = p_donation_id
  returning * into v_donation;

  insert into public.alerts (user_id, type, title, message, donation_id)
  values (
    p_agent_id,
    'delivery_assigned',
    'New delivery assigned',
    format('You have been assigned to pick up "%s" from %s.', v_donation.title, v_donation.pickup_area_label),
    v_donation.id
  );

  return v_donation;
end;
$$;

-- 11d. Generate a 6-digit OTP (returns plaintext ONCE to the authorized party;
--      only salted SHA-256 hash is stored in donation_otps).
create or replace function public.generate_handover_otp(
  p_donation_id uuid,
  p_purpose public.otp_purpose
)
returns text
language plpgsql
security definer
set search_path = public
as $$
declare
  v_donation public.donation_listings%rowtype;
  v_code text;
  v_salt text;
  v_hash text;
begin
  select * into v_donation from public.donation_listings where id = p_donation_id;
  if not found then
    raise exception 'Donation not found.';
  end if;

  -- Donor generates the PICKUP code; Recipient generates the DELIVERY code.
  if p_purpose = 'pickup' and not (auth.uid() = v_donation.donor_id or public.is_admin()) then
    raise exception 'Only the donor can generate the pickup code.';
  end if;
  if p_purpose = 'delivery' and not (auth.uid() = v_donation.claimed_by or public.is_admin()) then
    raise exception 'Only the recipient can generate the delivery code.';
  end if;

  -- Cryptographically strong 6-digit OTP via pgcrypto
  v_code := lpad(((('x' || encode(gen_random_bytes(4), 'hex'))::bit(32)::bigint & 2147483647) % 1000000)::text, 6, '0');
  v_salt := encode(gen_random_bytes(16), 'hex');
  v_hash := encode(digest(v_salt || ':' || v_code, 'sha256'), 'hex');

  insert into public.donation_otps (donation_id, purpose, code_hash, salt, expires_at, attempts, verified_at, verified_by)
  values (p_donation_id, p_purpose, v_hash, v_salt, least(v_donation.expiry_at, now() + interval '12 hours'), 0, null, null)
  on conflict (donation_id, purpose) do update
    set code_hash = excluded.code_hash,
        salt = excluded.salt,
        expires_at = excluded.expires_at,
        attempts = 0,
        verified_at = null,
        verified_by = null,
        created_at = now();

  return v_code;
end;
$$;

-- 11e. Verify pickup / delivery OTP and advance donation status atomically.
create or replace function public.verify_handover_otp(
  p_donation_id uuid,
  p_purpose public.otp_purpose,
  p_code text
)
returns public.donation_listings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_donation public.donation_listings%rowtype;
  v_otp public.donation_otps%rowtype;
  v_computed text;
begin
  select * into v_donation from public.donation_listings where id = p_donation_id for update;
  if not found then
    raise exception 'Donation not found.';
  end if;

  if not (auth.uid() = v_donation.assigned_agent_id or public.is_admin()) then
    raise exception 'Only the assigned delivery agent can verify handover codes.';
  end if;

  select * into v_otp from public.donation_otps
  where donation_id = p_donation_id and purpose = p_purpose
  for update;

  if not found or v_otp.verified_at is not null then
    raise exception 'No active % code found for this donation.', p_purpose;
  end if;

  if v_otp.expires_at <= now() then
    raise exception 'This verification code has expired. Ask for a new code.';
  end if;

  if v_otp.attempts >= 5 then
    raise exception 'Too many failed attempts. Ask for a new code.';
  end if;

  v_computed := encode(digest(v_otp.salt || ':' || trim(p_code), 'sha256'), 'hex');
  if v_computed <> v_otp.code_hash then
    update public.donation_otps set attempts = attempts + 1 where id = v_otp.id;
    raise exception 'Invalid verification code.';
  end if;

  update public.donation_otps
  set verified_at = now(), verified_by = auth.uid()
  where id = v_otp.id;

  if p_purpose = 'pickup' then
    if v_donation.status <> 'assigned' then
      raise exception 'Donation must be in assigned state for pickup.';
    end if;
    update public.donation_listings
    set status = 'picked_up', picked_up_at = now()
    where id = p_donation_id
    returning * into v_donation;
  else
    if v_donation.status <> 'picked_up' then
      raise exception 'Donation must be in picked_up state for delivery.';
    end if;
    update public.donation_listings
    set status = 'delivered', delivered_at = now()
    where id = p_donation_id
    returning * into v_donation;
  end if;

  return v_donation;
end;
$$;

-- 11f. Recipient confirms final receipt of delivered donation.
create or replace function public.confirm_donation(p_donation_id uuid)
returns public.donation_listings
language plpgsql
security definer
set search_path = public
as $$
declare
  v_donation public.donation_listings%rowtype;
begin
  select * into v_donation from public.donation_listings where id = p_donation_id for update;
  if not found then
    raise exception 'Donation not found.';
  end if;
  if not (auth.uid() = v_donation.claimed_by or public.is_admin()) then
    raise exception 'Only the claiming recipient can confirm delivery.';
  end if;
  if v_donation.status <> 'delivered' then
    raise exception 'Only delivered donations can be confirmed.';
  end if;

  update public.donation_listings
  set status = 'confirmed', confirmed_at = now()
  where id = p_donation_id
  returning * into v_donation;

  if v_donation.inventory_item_id is not null then
    update public.inventory_items
    set status = 'donated'
    where id = v_donation.inventory_item_id;
  end if;

  return v_donation;
end;
$$;

-- 11g. Waste processor atomically accepts an open waste request.
create or replace function public.accept_waste_request(p_waste_id uuid)
returns public.waste_requests
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user public.profiles%rowtype;
  v_waste public.waste_requests%rowtype;
begin
  select * into v_user from public.profiles where id = auth.uid();
  if not found or v_user.role <> 'waste_processor' or v_user.approval_status <> 'approved' or not v_user.is_active then
    raise exception 'Only approved waste processors can accept waste requests.';
  end if;

  update public.waste_requests
  set status = 'accepted',
      processor_id = auth.uid(),
      accepted_at = now()
  where id = p_waste_id
    and status = 'requested'
  returning * into v_waste;

  if not found then
    raise exception 'Waste request is no longer available.';
  end if;

  insert into public.alerts (user_id, type, title, message, waste_request_id)
  values (
    v_waste.requester_id,
    'waste_update',
    'Waste pickup accepted',
    format('%s accepted your waste request "%s".', coalesce(v_user.org_name, v_user.display_name), v_waste.title),
    v_waste.id
  );

  return v_waste;
end;
$$;

-- 11h. Scheduled job: auto-expire stale unclaimed/unpicked listings.
create or replace function public.expire_stale_donations()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_count integer := 0;
  v_row record;
begin
  for v_row in
    update public.donation_listings
    set status = 'expired',
        cancellation_reason = 'Auto-expired past safe-until time or pickup window'
    where (
      status = 'listed' and (expiry_at <= now() or pickup_window_end <= now())
    ) or (
      status in ('claimed', 'assigned') and expiry_at <= now()
    )
    returning id, donor_id, title, inventory_item_id
  loop
    v_count := v_count + 1;

    -- Free linked inventory item back so donor can route it to waste processing.
    if v_row.inventory_item_id is not null then
      update public.inventory_items
      set status = 'available'
      where id = v_row.inventory_item_id and status = 'reserved_for_donation';
    end if;

    insert into public.alerts (user_id, type, title, message, donation_id, dedupe_key)
    values (
      v_row.donor_id,
      'expired',
      'Donation listing expired',
      format('"%s" expired before pickup. Please route it to biodegradable waste processing if unsafe.', v_row.title),
      v_row.id,
      'donation:' || v_row.id || ':expired'
    )
    on conflict (dedupe_key) do nothing;
  end loop;

  return v_count;
end;
$$;

-- 11i. Scheduled job: generate deduplicated expiry alerts.
--   * Packaged food: 3 days before, 1 day before, and on expiry.
--   * Cooked food:   <= 2 hours before safe_until, and on expiry.
create or replace function public.generate_expiry_alerts()
returns integer
language plpgsql
security definer
set search_path = public
as $$
declare
  v_inserted integer := 0;
  v_n integer := 0;
begin
  -- Expired items
  insert into public.alerts (user_id, type, title, message, inventory_item_id, dedupe_key)
  select
    i.owner_id,
    'expired',
    format('Expired: %s', i.name),
    format('"%s" has passed its %s time. Do not donate it; route it to waste processing.', i.name, i.date_type),
    i.id,
    'inv:' || i.id || ':expired'
  from public.inventory_items i
  where i.status = 'available' and i.expiry_at <= now()
  on conflict (dedupe_key) do nothing;
  get diagnostics v_n = row_count;
  v_inserted := v_inserted + v_n;

  -- Cooked food: <= 2 hours left
  insert into public.alerts (user_id, type, title, message, inventory_item_id, dedupe_key)
  select
    i.owner_id,
    'cooked_soon',
    format('Cooked food expiring soon: %s', i.name),
    format('"%s" is safe until %s. Donate or consume within the next 2 hours.', i.name, to_char(i.expiry_at at time zone 'Asia/Kolkata', 'HH12:MI AM')),
    i.id,
    'inv:' || i.id || ':cooked_2h'
  from public.inventory_items i
  where i.status = 'available'
    and i.category = 'cooked_meal'
    and i.expiry_at > now()
    and i.expiry_at <= now() + interval '2 hours'
  on conflict (dedupe_key) do nothing;
  get diagnostics v_n = row_count;
  v_inserted := v_inserted + v_n;

  -- Non-cooked food: <= 1 day left
  insert into public.alerts (user_id, type, title, message, inventory_item_id, dedupe_key)
  select
    i.owner_id,
    'expiry_1d',
    format('Expires within 1 day: %s', i.name),
    format('"%s" expires soon (%s). Use or list it for donation today.', i.name, to_char(i.expiry_at at time zone 'Asia/Kolkata', 'DD Mon YYYY')),
    i.id,
    'inv:' || i.id || ':expiry_1d'
  from public.inventory_items i
  where i.status = 'available'
    and i.category <> 'cooked_meal'
    and i.expiry_at > now()
    and i.expiry_at <= now() + interval '1 day'
  on conflict (dedupe_key) do nothing;
  get diagnostics v_n = row_count;
  v_inserted := v_inserted + v_n;

  -- Non-cooked food: 1–3 days left
  insert into public.alerts (user_id, type, title, message, inventory_item_id, dedupe_key)
  select
    i.owner_id,
    'expiry_3d',
    format('Expires within 3 days: %s', i.name),
    format('"%s" expires on %s. Plan to consume or donate soon.', i.name, to_char(i.expiry_at at time zone 'Asia/Kolkata', 'DD Mon YYYY')),
    i.id,
    'inv:' || i.id || ':expiry_3d'
  from public.inventory_items i
  where i.status = 'available'
    and i.category <> 'cooked_meal'
    and i.expiry_at > now() + interval '1 day'
    and i.expiry_at <= now() + interval '3 days'
  on conflict (dedupe_key) do nothing;
  get diagnostics v_n = row_count;
  v_inserted := v_inserted + v_n;

  return v_inserted;
end;
$$;

-- 12. REPORTING & COMPLIANCE VIEWS --------------------------------------------
-- FSSAI Schedule II compliant surplus food handover log (admin export).
create or replace view public.v_fssai_schedule2_log
with (security_invoker = true) as
select
  d.id as donation_id,
  coalesce(donor.org_name, donor.display_name) as donor_name,
  donor.fssai_license_no as donor_fssai_no,
  coalesce(recip.org_name, recip.display_name) as recipient_name,
  recip.fssai_license_no as recipient_fssai_no,
  d.created_at::date as donation_date,
  d.title as food_product,
  d.category,
  d.diet_type,
  inv.batch_number,
  inv.manufacturing_date,
  d.prepared_at,
  d.date_type,
  d.expiry_at as use_by_or_best_before,
  d.quantity,
  d.unit,
  d.estimated_weight_kg,
  d.handover_temp_c,
  d.pickup_area_label as area_location,
  d.status,
  d.confirmed_at
from public.donation_listings d
join public.profiles donor on donor.id = d.donor_id
left join public.profiles recip on recip.id = d.claimed_by
left join public.inventory_items inv on inv.id = d.inventory_item_id;

-- Admin analytics summary view.
create or replace view public.v_admin_analytics
with (security_invoker = true) as
select
  (select coalesce(sum(estimated_weight_kg), 0) from public.donation_listings where status = 'confirmed') as kg_saved,
  (select count(*) from public.donation_listings where status = 'confirmed') as donations_completed,
  (select count(*) from public.donation_listings where status = 'listed' and expiry_at > now()) as active_listings,
  (select coalesce(sum(estimated_weight_kg), 0) from public.waste_requests where status in ('collected', 'processed')) as kg_sent_to_waste,
  (select count(*) from public.profiles where approval_status = 'pending') as pending_approvals,
  (select count(*) from public.reports where status = 'open') as open_reports;

-- 13. ROW LEVEL SECURITY (RLS) ------------------------------------------------
alter table public.profiles enable row level security;
alter table public.profile_private_contacts enable row level security;
alter table public.inventory_items enable row level security;
alter table public.donation_listings enable row level security;
alter table public.donation_private_details enable row level security;
alter table public.donation_otps enable row level security;
alter table public.donation_status_logs enable row level security;
alter table public.waste_requests enable row level security;
alter table public.waste_private_details enable row level security;
alter table public.waste_status_logs enable row level security;
alter table public.alerts enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.reports enable row level security;
alter table public.admin_audit_logs enable row level security;

-- profiles (public-safe info only)
create policy "profiles_select_authenticated" on public.profiles
  for select to authenticated using (true);

create policy "profiles_update_self" on public.profiles
  for update to authenticated
  using (id = auth.uid())
  with check (
    id = auth.uid()
    -- Prevent users from self-approving or changing their own role.
    and role = (select role from public.profiles where id = auth.uid())
    and approval_status = (select approval_status from public.profiles where id = auth.uid())
    and is_active = (select is_active from public.profiles where id = auth.uid())
  );

create policy "profiles_admin_all" on public.profiles
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- profile_private_contacts (strictly scoped!)
create policy "private_contacts_select" on public.profile_private_contacts
  for select to authenticated using (public.can_view_private_contact(user_id));

create policy "private_contacts_upsert_self" on public.profile_private_contacts
  for insert to authenticated with check (user_id = auth.uid());

create policy "private_contacts_update_self" on public.profile_private_contacts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- inventory_items (owner + admin only)
create policy "inventory_owner_all" on public.inventory_items
  for all to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

-- donation_listings
create policy "donations_select" on public.donation_listings
  for select to authenticated
  using (
    (status = 'listed' and expiry_at > now() and public.is_approved_user())
    or donor_id = auth.uid()
    or claimed_by = auth.uid()
    or assigned_agent_id = auth.uid()
    or public.is_admin()
  );

create policy "donations_insert_donor" on public.donation_listings
  for insert to authenticated
  with check (
    donor_id = auth.uid()
    and public.current_user_role() = 'donor'
    and public.is_approved_user()
  );

-- Only allow direct client UPDATE for admin or cancellation (so clients cannot
-- bypass OTP verification or atomic claim/assign RPCs).
create policy "donations_update_admin_or_cancel" on public.donation_listings
  for update to authenticated
  using (
    public.is_admin()
    or (
      status in ('listed', 'claimed', 'assigned')
      and auth.uid() in (donor_id, claimed_by)
    )
  )
  with check (
    public.is_admin()
    or (
      status = 'cancelled'
      and cancelled_by = auth.uid()
      and cancelled_at is not null
      and auth.uid() in (donor_id, claimed_by)
    )
  );

-- donation_private_details (ONLY donor, claiming recipient, assigned agent, admin!)
create policy "donation_private_select" on public.donation_private_details
  for select to authenticated using (public.is_donation_party(donation_id));

create policy "donation_private_insert_donor" on public.donation_private_details
  for insert to authenticated
  with check (
    exists (
      select 1 from public.donation_listings d
      where d.id = donation_id and d.donor_id = auth.uid()
    )
  );

create policy "donation_private_update_donor" on public.donation_private_details
  for update to authenticated
  using (
    exists (
      select 1 from public.donation_listings d
      where d.id = donation_id and (d.donor_id = auth.uid() or public.is_admin())
    )
  );

-- donation_otps: NO direct client access! Only via SECURITY DEFINER RPCs.
-- (Enabling RLS with zero policies denies all direct SELECT/INSERT/UPDATE/DELETE.)

-- donation_status_logs (readable by parties + admin; inserts happen via trigger)
create policy "donation_logs_select" on public.donation_status_logs
  for select to authenticated using (public.is_donation_party(donation_id));

-- waste_requests
create policy "waste_select" on public.waste_requests
  for select to authenticated
  using (
    requester_id = auth.uid()
    or processor_id = auth.uid()
    or (status = 'requested' and public.current_user_role() = 'waste_processor' and public.is_approved_user())
    or public.is_admin()
  );

create policy "waste_insert_self" on public.waste_requests
  for insert to authenticated with check (requester_id = auth.uid());

create policy "waste_update_party" on public.waste_requests
  for update to authenticated
  using (requester_id = auth.uid() or processor_id = auth.uid() or public.is_admin())
  with check (requester_id = auth.uid() or processor_id = auth.uid() or public.is_admin());

-- waste_private_details
create policy "waste_private_select" on public.waste_private_details
  for select to authenticated using (public.is_waste_party(waste_request_id));

create policy "waste_private_insert_requester" on public.waste_private_details
  for insert to authenticated
  with check (
    exists (
      select 1 from public.waste_requests w
      where w.id = waste_request_id and w.requester_id = auth.uid()
    )
  );

-- waste_status_logs
create policy "waste_logs_select" on public.waste_status_logs
  for select to authenticated using (public.is_waste_party(waste_request_id));

-- alerts (user reads/updates own alerts only)
create policy "alerts_select_self" on public.alerts
  for select to authenticated using (user_id = auth.uid() or public.is_admin());

create policy "alerts_update_self" on public.alerts
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- push_subscriptions
create policy "push_subs_self" on public.push_subscriptions
  for all to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());

-- reports
create policy "reports_insert_self" on public.reports
  for insert to authenticated with check (reporter_id = auth.uid());

create policy "reports_select_self_or_admin" on public.reports
  for select to authenticated using (reporter_id = auth.uid() or public.is_admin());

create policy "reports_admin_update" on public.reports
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- admin_audit_logs
create policy "admin_audit_admin_only" on public.admin_audit_logs
  for all to authenticated using (public.is_admin()) with check (public.is_admin());

-- Lock down privileged RPC execution:
--   * Cron-only maintenance functions -> service_role only.
--   * User RPCs -> authenticated only (never anon/public).
revoke execute on function public.expire_stale_donations() from public, anon, authenticated;
revoke execute on function public.generate_expiry_alerts() from public, anon, authenticated;
grant execute on function public.expire_stale_donations() to service_role;
grant execute on function public.generate_expiry_alerts() to service_role;

revoke execute on function public.get_nearby_donations(double precision, double precision, double precision, public.food_category, public.diet_type) from public, anon;
revoke execute on function public.claim_donation(uuid) from public, anon;
revoke execute on function public.assign_delivery_agent(uuid, uuid) from public, anon;
revoke execute on function public.generate_handover_otp(uuid, public.otp_purpose) from public, anon;
revoke execute on function public.verify_handover_otp(uuid, public.otp_purpose, text) from public, anon;
revoke execute on function public.confirm_donation(uuid) from public, anon;
revoke execute on function public.accept_waste_request(uuid) from public, anon;

grant execute on function public.get_nearby_donations(double precision, double precision, double precision, public.food_category, public.diet_type) to authenticated;
grant execute on function public.claim_donation(uuid) to authenticated;
grant execute on function public.assign_delivery_agent(uuid, uuid) to authenticated;
grant execute on function public.generate_handover_otp(uuid, public.otp_purpose) to authenticated;
grant execute on function public.verify_handover_otp(uuid, public.otp_purpose, text) to authenticated;
grant execute on function public.confirm_donation(uuid) to authenticated;
grant execute on function public.accept_waste_request(uuid) to authenticated;
