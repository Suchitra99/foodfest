# Food Waste Reduction and Expiry Management System (FoodSaver)

A responsive, installable **Progressive Web App (PWA)** built as a clean, well-commented student project using **Next.js (App Router)**, **TypeScript**, **Tailwind CSS**, **Supabase** (PostgreSQL, PostGIS, Auth, Storage, Realtime, RLS), **Leaflet + OpenStreetMap**, **Recharts**, and **Zod**.

---

## Key Features
- **5 Role-Based Dashboards:** Donor (household, restaurant, retail outlet), Recipient (NGO, food bank, community kitchen, orphanage), Delivery Agent, Waste Processor, and Admin.
- **Admin Approval Gate:** Households activate immediately; organizations and delivery agents are held at `/pending-approval` until approved by an admin.
- **Inventory & Expiry Alerts:** Color-coded freshness badges (**Fresh**, **Expiring Soon**, **Expired**), cooked-food preparation & safe-until timers, and deduplicated alerts at **3 days**, **1 day**, and **2 hours (cooked food)**.
- **Donations & PostGIS Matching:** Photo uploads, mandatory FSSAI-aligned safety checklist, distance-sorted OpenStreetMap/Leaflet browser, and **concurrency-safe atomic claiming** (`claim_donation()` RPC).
- **Privacy by Design:** Exact street addresses and phone numbers live in separate `*_private_*` tables restricted by RLS so only parties to that specific donation/waste request (or an admin) can read them.
- **Real-Time Tracking & OTP Handover:** `Listed → Claimed → Assigned → Picked Up → Delivered → Confirmed` (plus `Cancelled` / `Expired`), hashed 6-digit pickup & delivery OTPs, and append-only audit logs.
- **Biodegradable Waste Routing:** Spoiled/expired food is blocked from donation and routed to approved biogas/composting processors.
- **Admin, Analytics & FSSAI Schedule II Export:** Approve/reject/suspend accounts, resolve safety reports, view `kg saved` vs `kg sent to waste`, and download Schedule II CSV logs.
- **Installable PWA + Web Push:** `src/app/manifest.ts`, `public/sw.js`, `/offline`, and `/api/push/subscribe`.

---

## Quick Setup Guide

### 1. Create Supabase Project & Run Migrations
1. Create a free project at [supabase.com](https://supabase.com).
2. Open **SQL Editor** and run in order:
   1. `supabase/migrations/0001_initial_schema.sql`
   2. `supabase/migrations/0002_storage_and_realtime.sql`

### 2. Configure Environment Variables
Copy `.env.example` to `.env.local` and fill in your Supabase keys:
```powershell
Copy-Item .env.example .env.local
```
- Generate VAPID keys for optional Web Push alerts:
  ```powershell
  npx web-push generate-vapid-keys
  ```
- Generate any long random string for `CRON_SECRET`.

### 3. Install & Seed Demo Accounts
```powershell
npm install
npm run seed
```
Then open **Supabase SQL Editor** and run `supabase/seed.sql` to populate sample inventory, active/completed donations, a waste request, and initial expiry alerts.

**Demo Accounts** (Password for all: `DemoPassword@123`):
| Role | Email | Status |
|---|---|---|
| Admin | `admin@foodfest.demo` | Approved |
| Donor (Household) | `household@foodfest.demo` | Approved (sealed food only) |
| Donor (Restaurant) | `restaurant@foodfest.demo` | Approved |
| Recipient (NGO) | `ngo@foodfest.demo` | Approved |
| Recipient (Orphanage) | `orphanage@foodfest.demo` | Approved |
| Recipient (NGO) | `pending-ngo@foodfest.demo` | **Pending** (test Admin Approval!) |
| Delivery Agent | `agent@foodfest.demo` | Approved |
| Waste Processor | `processor@foodfest.demo` | Approved |

### 4. Run Locally
```powershell
npm run dev
```
Open [http://localhost:3000](http://localhost:3000).

### 5. Run Tests & Typecheck
```powershell
npm test
npm run typecheck
npm run build
```

---

## Scheduled Jobs (Expiry Alerts & Auto-Expire)
Call `/api/cron/run` every 10–15 minutes with header `Authorization: Bearer <CRON_SECRET>` using Vercel Cron, GitHub Actions, or cron-job.org — OR uncomment the `pg_cron` block at the bottom of `supabase/migrations/0002_storage_and_realtime.sql`.

---

## End-to-End Demo Test Script
1. **Household Rule:** Log in as `household@foodfest.demo` → add a cooked meal → verify the **Donate** button is blocked and replaced with **Send to Waste** (and DB trigger blocks direct cooked-meal inserts).
2. **Restaurant Donation:** Log in as `restaurant@foodfest.demo` → check the active listing or create a new donation with photo + safety checklist.
3. **Distance Matching & Claim:** Log in as `ngo@foodfest.demo` → view listings sorted by distance on Leaflet map → click **Claim donation** → verify exact address & phone unlock ONLY in **My Claims**.
4. **Delivery + OTPs:** Assign `agent@foodfest.demo` as donor → generate **Pickup OTP** → log in as agent and verify Pickup OTP → recipient generates **Delivery OTP** → agent verifies Delivery OTP → recipient clicks **Confirm Receipt**.
5. **Waste Routing:** Log in as `restaurant@foodfest.demo` → route an expired item to Waste → log in as `processor@foodfest.demo` → accept, mark collected, and mark processed via **Biogas**.
6. **Admin:** Log in as `admin@foodfest.demo` → approve `pending-ngo@foodfest.demo`, review Analytics charts, and export the **FSSAI Schedule II CSV**.

---

## Deploying to Vercel + Supabase Free Tiers
1. Push this repo to GitHub (confirm `.env.local` is ignored!).
2. Import into [vercel.com](https://vercel.com).
3. Add all variables from `.env.example` into Vercel → Project Settings → Environment Variables.
4. Set `NEXT_PUBLIC_APP_URL` to your deployed `https://...vercel.app` URL and add it to Supabase → Authentication → URL Configuration.
5. Deploy!

---

## FSSAI Compliance & Verification Notice
See [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md) Section 5 for details on **Food Safety and Standards (Recovery and Distribution of Surplus Food) Regulations, 2019** and the items flagged for official verification prior to real-world use.
