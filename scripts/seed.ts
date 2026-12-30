/**
 * Safe Demo Seeder for Hosted or Local Supabase.
 * Run with: npm run seed
 *
 * Requires NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env.local
 * (never commit .env.local!).
 */
import { createClient } from "@supabase/supabase-js";
import * as fs from "node:fs";
import * as path from "node:path";

// Lightweight .env.local loader so students don't need dotenv installed.
function loadEnvFile() {
  const envPath = path.join(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) return;
  for (const line of fs.readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    const val = trimmed.slice(eq + 1).trim();
    if (!process.env[key]) process.env[key] = val;
  }
}

loadEnvFile();

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!url || !serviceKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env.local");
  process.exit(1);
}

const supabase = createClient(url, serviceKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

const DEMO_PASSWORD = "DemoPassword@123";

interface DemoAccount {
  email: string;
  role: "donor" | "recipient" | "delivery_agent" | "waste_processor" | "admin";
  display_name: string;
  org_name?: string;
  donor_type?: "household" | "restaurant" | "retail_outlet";
  recipient_type?: "ngo" | "food_bank" | "community_kitchen" | "orphanage";
  approval_status: "approved" | "pending";
  area_label: string;
  lat: number;
  lng: number;
  phone: string;
  address: string;
  vehicle_type?: string;
  fssai?: string;
  reg_no?: string;
}

const ACCOUNTS: DemoAccount[] = [
  {
    email: "admin@foodfest.demo",
    role: "admin",
    display_name: "System Admin",
    approval_status: "approved",
    area_label: "MG Road",
    lat: 12.9756,
    lng: 77.6066,
    phone: "+91-9845000000",
    address: "1 MG Road, Bengaluru 560001",
  },
  {
    email: "household@foodfest.demo",
    role: "donor",
    donor_type: "household",
    display_name: "Asha Nair",
    approval_status: "approved",
    area_label: "Indiranagar",
    lat: 12.9719,
    lng: 77.6412,
    phone: "+91-9845000001",
    address: "12, 100 Feet Road, Indiranagar, Bengaluru 560038",
  },
  {
    email: "restaurant@foodfest.demo",
    role: "donor",
    donor_type: "restaurant",
    display_name: "Chef Vikram",
    org_name: "Spice Garden Bistro",
    approval_status: "approved",
    area_label: "Koramangala",
    lat: 12.9352,
    lng: 77.6245,
    phone: "+91-9845000002",
    address: "45, 80 Feet Road, 4th Block, Koramangala, Bengaluru 560034",
    fssai: "DEMO-FSSAI-11223344",
  },
  {
    email: "ngo@foodfest.demo",
    role: "recipient",
    recipient_type: "ngo",
    display_name: "Meera Rao",
    org_name: "Hope Meals Foundation",
    approval_status: "approved",
    area_label: "Jayanagar",
    lat: 12.925,
    lng: 77.5838,
    phone: "+91-9845000003",
    address: "88, 11th Main, 4th Block, Jayanagar, Bengaluru 560011",
    reg_no: "DEMO-NGO-2026-01",
  },
  {
    email: "orphanage@foodfest.demo",
    role: "recipient",
    recipient_type: "orphanage",
    display_name: "Sister Kavitha",
    org_name: "Little Stars Home",
    approval_status: "approved",
    area_label: "HSR Layout",
    lat: 12.9121,
    lng: 77.6446,
    phone: "+91-9845000004",
    address: "22, Sector 2, HSR Layout, Bengaluru 560102",
    reg_no: "DEMO-ORP-2026-02",
  },
  {
    email: "pending-ngo@foodfest.demo",
    role: "recipient",
    recipient_type: "ngo",
    display_name: "Rohan Kulkarni",
    org_name: "City Care Trust",
    approval_status: "pending",
    area_label: "Whitefield",
    lat: 12.9698,
    lng: 77.7499,
    phone: "+91-9845000005",
    address: "5, ITPL Main Road, Whitefield, Bengaluru 560066",
    reg_no: "DEMO-NGO-PEND-03",
  },
  {
    email: "agent@foodfest.demo",
    role: "delivery_agent",
    display_name: "Karthik S",
    approval_status: "approved",
    area_label: "BTM Layout",
    lat: 12.9166,
    lng: 77.6101,
    phone: "+91-9845000006",
    address: "17, 2nd Stage, BTM Layout, Bengaluru 560076",
    vehicle_type: "Insulated E-Bike",
  },
  {
    email: "processor@foodfest.demo",
    role: "waste_processor",
    display_name: "Anil Kumar",
    org_name: "GreenCycle Biogas Unit",
    approval_status: "approved",
    area_label: "Bommanahalli",
    lat: 12.901,
    lng: 77.6245,
    phone: "+91-9845000007",
    address: "9, Industrial Layout, Bommanahalli, Bengaluru 560068",
    reg_no: "DEMO-WASTE-2026-01",
  },
];

async function run() {
  const { data: existingList } = await supabase.auth.admin.listUsers({ perPage: 200 });
  const existingByEmail = new Map(
    (existingList?.users ?? []).map((u) => [u.email?.toLowerCase(), u.id])
  );

  const ids: Record<string, string> = {};

  for (const acc of ACCOUNTS) {
    let userId = existingByEmail.get(acc.email);
    if (!userId) {
      // Create as non-admin initially because handle_new_user blocks self-registering 'admin'.
      const signupRole = acc.role === "admin" ? "donor" : acc.role;
      const { data, error } = await supabase.auth.admin.createUser({
        email: acc.email,
        password: DEMO_PASSWORD,
        email_confirm: true,
        user_metadata: {
          role: signupRole,
          display_name: acc.display_name,
          org_name: acc.org_name,
          donor_type: acc.role === "admin" ? "household" : acc.donor_type,
          recipient_type: acc.recipient_type,
        },
      });
      if (error || !data.user) {
        console.error(`Failed creating ${acc.email}:`, error?.message);
        continue;
      }
      userId = data.user.id;
    }

    ids[acc.email] = userId;

    await supabase
      .from("profiles")
      .update({
        role: acc.role,
        display_name: acc.display_name,
        org_name: acc.org_name ?? null,
        donor_type: acc.role === "donor" ? acc.donor_type ?? null : null,
        recipient_type: acc.role === "recipient" ? acc.recipient_type ?? null : null,
        approval_status: acc.approval_status,
        city: "Bengaluru",
        area_label: acc.area_label,
        approx_location: `SRID=4326;POINT(${acc.lng} ${acc.lat})`,
        fssai_license_no: acc.fssai ?? null,
        registration_no: acc.reg_no ?? null,
        vehicle_type: acc.vehicle_type ?? null,
      })
      .eq("id", userId);

    await supabase.from("profile_private_contacts").upsert({
      user_id: userId,
      phone: acc.phone,
      full_address: acc.address,
      exact_location: `SRID=4326;POINT(${acc.lng} ${acc.lat})`,
    });

    console.log(`Ready: ${acc.email} (${acc.role} / ${acc.approval_status})`);
  }

  console.log(`\nDemo password for all accounts: ${DEMO_PASSWORD}`);
  console.log("Now run supabase/seed.sql in Supabase SQL Editor to populate sample inventory, donations, waste requests, and alerts.");
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
