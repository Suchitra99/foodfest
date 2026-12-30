# Food Waste Reduction and Expiry Management System — Architecture (Phase 1)

A responsive, installable web application (PWA) built as a clean, well-commented student project using **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **shadcn/ui**, **Supabase** (PostgreSQL, PostGIS, Auth, Storage, Realtime, RLS), **Leaflet + OpenStreetMap**, and **Zod**.

---

## 1. High-Level System Architecture

```mermaid
flowchart TB
    subgraph Client["User Devices (PWA — Mobile-first)"]
        UI["Next.js App Router UI\n(Tailwind + shadcn/ui + Leaflet)"]
        SW["Service Worker\n(Offline shell + Web Push)"]
    end

    subgraph NextServer["Next.js Server Layer (Vercel Free Tier)"]
        MW["Middleware\n(Session refresh + Role/Approval gates)"]
        SA["Server Actions & Route Handlers\n(Zod validation + Auth checks)"]
        CRON["Cron Endpoint /api/cron/run\n(Bearer CRON_SECRET)"]
    end

    subgraph Supabase["Supabase Platform (Free Tier)"]
        AUTH["Supabase Auth\n(JWT + Email/Password)"]
        DB["PostgreSQL + PostGIS\n(RLS + Atomic RPCs + Triggers)"]
        RT["Supabase Realtime\n(Live status & alert streams)"]
        ST["Supabase Storage\n(food-photos, report-evidence)"]
        PGC["pg_cron (optional alternative)"]
    end

    UI --> MW --> SA
    UI --> AUTH
    UI <--> RT
    UI --> ST
    SW <--> SA
    SA --> DB
    CRON --> DB
    PGC -.-> DB
    SA -->|"Email / Web Push"| Client
```

### Core Architectural Choices (Student-Friendly)
1. **Database enforces critical invariants**: Expiry blocking, household sealed-food rule, single-winner atomic claiming (`FOR UPDATE`), append-only status audit logs, and OTP hash verification all live in PostgreSQL triggers and `SECURITY DEFINER` RPCs—so even a buggy client or race condition cannot break the rules.
2. **Privacy by table split**: Public/browseable tables (`profiles`, `donation_listings`, `waste_requests`) never store exact street addresses or phone numbers. Those live in separate `*_private_details` / `profile_private_contacts` tables locked by strict Row Level Security (RLS) so only the parties to that specific donation/waste request (or an admin) can read them.
3. **One canonical expiry cutoff (`expiry_at`)**:
   - For packaged items (`use_by` / `best_before`), `expiry_at` is the end of `expiry_date` in the donor's local timezone (stored in UTC as `timestamptz`).
   - For cooked food (`safe_until`), `expiry_at = safe_until`.
   - Every alert, block rule, and auto-expiry job compares against `expiry_at`.
4. **Free-tier friendly scheduling**: Scheduled jobs (`expire_stale_donations()` and `generate_expiry_alerts()`) are plain SQL functions that can run either via **Supabase `pg_cron`** or via a secret-protected **Vercel Cron** calling `GET /api/cron/run`.
5. **Lightweight PWA**: Uses `src/app/manifest.ts` + a clean `public/sw.js` for installability, offline fallback page, and Web Push notification handling (avoiding bundler incompatibilities on Next.js 15+).

---

## 2. User Roles & Approval Rules

| Role | Subtypes | Needs Admin Approval? | Core Capabilities |
|---|---|---|---|
| `donor` | `household` | **No** (auto-approved) | Manage inventory, receive alerts, donate **sealed packaged food only**, route spoiled food to waste |
| `donor` | `restaurant`, `retail_outlet` | **Yes** | Manage inventory (incl. cooked food), receive alerts, donate surplus after safety checklist, route spoiled food to waste |
| `recipient` | `ngo`, `food_bank`, `community_kitchen`, `orphanage` | **Yes** | Browse nearby donations sorted by distance, atomically claim one listing, verify delivery OTP, confirm receipt, file reports |
| `delivery_agent` | — | **Yes** | Accept/view assigned pickups, verify pickup OTP, mark picked up & delivered, view route on Leaflet map |
| `waste_processor` | — | **Yes** | Browse open biodegradable waste requests, accept, mark collected & processed with processing method |
| `admin` | — | Pre-seeded | Approve/reject/suspend orgs & agents, resolve reports, export FSSAI Schedule II logs, view analytics |

> **Approval enforcement**: Even if an unapproved org or delivery agent logs in, middleware routes them to `/pending-approval`, and PostgreSQL RLS + RPC checks reject mutations until `approval_status = 'approved'`.

---

## 3. State Machines

### Donation Lifecycle
```mermaid
stateDiagram-v2
    [*] --> listed : Donor passes safety checklist & expiry checks
    listed --> claimed : Single recipient claims atomically
    listed --> cancelled : Donor cancels
    listed --> expired : Cron past expiry_at or pickup_window_end
    claimed --> assigned : Admin/Donor/System assigns approved delivery agent
    claimed --> cancelled : Donor/Recipient/Admin cancels (before pickup)
    claimed --> expired : Cron past expiry_at before pickup
    assigned --> picked_up : Delivery agent verifies Pickup OTP
    assigned --> cancelled : Cancelled with reason
    assigned --> expired : Past expiry_at before pickup
    picked_up --> delivered : Delivery agent verifies Delivery OTP
    delivered --> confirmed : Recipient confirms receipt & condition
    confirmed --> [*]
    cancelled --> [*]
    expired --> [*]
```

### Waste Processing Lifecycle
```mermaid
stateDiagram-v2
    [*] --> requested : User submits spoiled/expired food
    requested --> accepted : Waste processor accepts atomically
    requested --> cancelled : Requester cancels
    accepted --> collected : Processor picks up waste
    collected --> processed : Processor records method (compost/biogas/etc.)
    processed --> [*]
    cancelled --> [*]
```

---

## 4. Business Rules Enforcement Matrix

| Rule | Enforced In | Mechanism |
|---|---|---|
| Block donation past `use_by` or `safe_until` | Zod + DB Trigger (`trg_validate_donation_insert`) + RPC | Rejects if `expiry_at <= now()` or `pickup_window_end > expiry_at` |
| Auto-expire unclaimed listings | DB Function `expire_stale_donations()` + Cron | Moves `listed`/`claimed`/`assigned` past `expiry_at` (or unclaimed past `pickup_window_end`) to `expired` |
| Only one recipient can claim a listing (concurrency-safe) | DB RPC `claim_donation()` | Atomic `UPDATE ... WHERE id = $1 AND status = 'listed' AND expiry_at > now() RETURNING *` with row lock |
| Households may donate only sealed, packaged food | Zod + DB Trigger (`trg_validate_donation_insert`) | Checks `donor_type = 'household'` → requires `is_sealed_packaged = true`, `has_original_label = true`, `category <> 'cooked_meal'` |
| Donors confirm food safety checklist before listing | Zod + DB `CHECK` constraint + Trigger | `safety_checklist_confirmed = true` + JSON answers + timestamp required |
| Record every status change with user & time | DB Trigger + Append-only `*_status_logs` | `BEFORE UPDATE OR DELETE` trigger blocks tampering on log tables |
| Exact address & phone visible only to donation parties | Separate private tables + RLS | `profile_private_contacts`, `donation_private_details`, `waste_private_details` gated by `can_view_*` helper functions |
| One-time code (OTP) for pickup & delivery | `donation_otps` + RPCs | 6-digit code stored only as salted SHA-256 hash; max 5 attempts; verified inside `SECURITY DEFINER` RPC |

---

## 5. FSSAI Surplus Food Compliance & Verification Flags

References the **Food Safety and Standards (Recovery and Distribution of Surplus Food) Regulations, 2019** (India):

| Area | Implemented in Schema / App | Flag — Needs Legal / Official Verification |
|---|---|---|
| **No unsafe or expired food distribution** | DB blocks `expiry_at <= now()` for all donations (`use_by`, `best_before`, `safe_until`). | **Verify**: Whether your institution/pilot distinguishes `best_before` (quality date) from `use_by` (safety date) under latest FSSAI amendments; this app takes the stricter approach and blocks both once past date. |
| **Pre-packed food labeling** | Requires `is_sealed_packaged = true` and `has_original_label = true`; households restricted to sealed packaged items. | **Verify**: FSSAI specifically regulates Food Business Operators (FBOs). **Household-to-NGO donations** are not explicitly covered the same way as FBO donations—verify local NGO acceptance policies and food safety liability rules. |
| **Cooked / prepared food labeling** | Schema stores `diet_type` (veg/non-veg/egg/vegan), `donor_id`, `prepared_at`, `safe_until`. | **Verify**: Exact holding time limits (e.g., 4 hours hot-held ≥ 60 °C; chilled ≤ 4–7 °C; reheated once to ≥ 70–75 °C) and whether your state food safety authority mandates specific packaging materials or FSSAI registration numbers for small donors. |
| **Schedule II record keeping** | SQL view `v_fssai_schedule2_log` captures donor name, recipient name, donation date, food name, batch number, manufacturing date, best-before/use-by date, quantity, handover temperature (`handover_temp_c`), and area. | **Verify**: Full compliance with the latest FSSAI Schedule II template (e.g., retention period for records, distributed quantity reconciliation, and mandatory cold-chain logs). |
| **Food donor & NGO registration** | Stores optional `fssai_license_no` and `registration_no` on `profiles` + admin verification workflow. | **Verify**: Whether small/occasional donors or informal community kitchens need FSSAI registration/licensing in your target jurisdiction. |
| **Temperature monitoring** | Optional `storage_temp_c` and `handover_temp_c` fields included. | **Verify**: Hardware calibration and proof-of-temperature requirements if deployed beyond a student demo. |

---

## 6. Storage Buckets & Realtime Channels

### Supabase Storage
| Bucket | Visibility | Path Convention | Max Size / Types | Purpose |
|---|---|---|---|---|
| `food-photos` | Public read (no PII in image) | `{user_id}/{uuid}.{ext}` | 5 MB, JPEG/PNG/WebP | Photos of inventory items, donation listings, waste items |
| `report-evidence` | Private (reporter + admin only) | `{reporter_id}/{uuid}.{ext}` | 5 MB, JPEG/PNG/WebP/PDF | Evidence attached to safety/misconduct reports |

### Supabase Realtime
- `donation_listings` — live status updates (`listed` → `claimed` → `assigned` → `picked_up` → `delivered` → `confirmed`) on Donor, Recipient, Delivery Agent, and Admin dashboards.
- `alerts` — instant in-app alert badge updates filtered by `user_id`.
- `waste_requests` — live status updates for requesters and waste processors.

---

## 7. Planned Folder Structure

```text
foodfest/
├── docs/
│   └── ARCHITECTURE.md                  # Phase 1: This document
├── public/
│   ├── icons/                           # PWA icons (192x192, 512x512)
│   └── sw.js                            # Service worker (offline + Web Push)
├── scripts/
│   └── seed.ts                          # Phase 2/6: Safe Auth + demo data seeder
├── supabase/
│   ├── migrations/
│   │   ├── 0001_initial_schema.sql      # Phase 1: Tables, PostGIS, triggers, RPCs, RLS
│   │   └── 0002_storage_and_realtime.sql# Phase 1: Buckets, storage RLS, realtime, cron note
│   └── seed.sql                         # Phase 1: Demo seed SQL (documented notes)
├── src/
│   ├── app/
│   │   ├── (auth)/
│   │   │   ├── login/page.tsx           # Phase 2
│   │   │   ├── signup/page.tsx          # Phase 2
│   │   │   └── pending-approval/page.tsx# Phase 2
│   │   ├── (dashboard)/
│   │   │   ├── layout.tsx               # Phase 2: Role-aware sidebar/bottom nav + alert bell
│   │   │   ├── donor/
│   │   │   │   ├── page.tsx             # Donor overview
│   │   │   │   ├── inventory/page.tsx   # Phase 3: CRUD + expiry color badges
│   │   │   │   ├── donations/page.tsx   # Phase 4: Create & track donations + checklist
│   │   │   │   └── waste/page.tsx       # Phase 5: Spoiled food waste requests
│   │   │   ├── recipient/
│   │   │   │   ├── page.tsx             # Phase 4: Nearby listings (distance list + Leaflet map)
│   │   │   │   └── claims/page.tsx      # Phase 4/5: Claimed donations, OTP confirm, reports
│   │   │   ├── agent/
│   │   │   │   └── page.tsx             # Phase 5: Assigned pickups, route map, OTP verify
│   │   │   ├── waste-processor/
│   │   │   │   └── page.tsx             # Phase 5: Open & accepted waste pickups
│   │   │   ├── admin/
│   │   │   │   ├── page.tsx             # Phase 6: Analytics dashboard (kg saved, etc.)
│   │   │   │   ├── approvals/page.tsx   # Phase 6: Org & agent approval queue
│   │   │   │   ├── reports/page.tsx     # Phase 6: Dispute & safety reports
│   │   │   │   └── compliance/page.tsx  # Phase 6: FSSAI Schedule II export
│   │   │   ├── alerts/page.tsx          # Phase 3: Notification center + push toggle
│   │   │   └── settings/page.tsx        # Phase 2: Profile & private contact/location editor
│   │   ├── api/
│   │   │   ├── cron/run/route.ts        # Phase 3/4: Runs expiry alerts + auto-expire
│   │   │   └── push/subscribe/route.ts  # Phase 3: Saves Web Push subscription
│   │   ├── manifest.ts                  # PWA manifest
│   │   ├── offline/page.tsx             # Offline fallback
│   │   ├── globals.css
│   │   ├── layout.tsx
│   │   └── page.tsx                     # Landing page
│   ├── components/
│   │   ├── ui/                          # shadcn/ui components
│   │   ├── layout/                      # Navbar, MobileNav, AlertBell, RoleBadge
│   │   ├── maps/                        # LeafletMap, LocationPicker (ssr: false)
│   │   ├── inventory/                   # InventoryForm, ExpiryBadge, FreshnessMeter
│   │   ├── donations/                   # DonationForm, SafetyChecklist, StatusTimeline, OtpModal
│   │   ├── waste/                       # WasteRequestForm, WasteStatusCard
│   │   └── admin/                       # AnalyticsCharts, ApprovalTable, ReportCard
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── client.ts                # Browser Supabase client
│   │   │   ├── server.ts                # Server Component / Action client
│   │   │   ├── admin.ts                 # Service-role client (cron/seed only!)
│   │   │   └── middleware.ts            # Session refresh helper
│   │   ├── validators/                  # Zod schemas (auth, inventory, donation, waste, report)
│   │   ├── expiry.ts                    # Shared freshness & countdown helpers
│   │   ├── push.ts                      # Web Push sender helper
│   │   └── utils.ts                     # cn(), formatters, safe error helpers
│   ├── types/
│   │   └── database.ts                  # TypeScript types matching SQL schema
│   └── middleware.ts                    # Route protection + approval gate
├── .env.example
├── next.config.ts
├── package.json
└── tsconfig.json
```

---

## 8. Environment Variables (`.env.example`)

All secrets stay strictly server-side; only `NEXT_PUBLIC_*` values are exposed to the browser. Never commit `.env.local`.

---

## 9. Delivery Roadmap
1. **Phase 1 (Current):** Architecture, database schema, PostGIS, RLS, storage/realtime setup, folder structure, seed data template.
2. **Phase 2:** Next.js scaffold, Auth (signup/login/logout), role dashboards, profile & location picker, approval gate.
3. **Phase 3:** Inventory CRUD, expiry color badges, cooked-food timers, alert engine, Web Push setup.
4. **Phase 4:** Donation listings, photo upload, FSSAI safety checklist, nearby PostGIS matching + Leaflet map, atomic claiming, private contact reveal, auto-expiry.
5. **Phase 5:** Delivery agent assignment, real-time tracking, pickup/delivery OTP verification, immutable status logs, waste routing workflow.
6. **Phase 6:** Admin approval queue, reports handling, analytics charts, FSSAI Schedule II CSV export, automated tests, Vercel + Supabase deployment guide.
