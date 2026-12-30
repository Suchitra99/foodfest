"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Leaf, Loader2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { signupSchema } from "@/lib/validators/schemas";
import { getDashboardPath } from "@/lib/utils";
import type { DonorType, RecipientType, UserRole } from "@/types/database";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { AlertBox } from "@/components/ui/alert";

export default function SignupPage() {
  const router = useRouter();
  const [role, setRole] = useState<Exclude<UserRole, "admin">>("donor");
  const [donorType, setDonorType] = useState<DonorType>("household");
  const [recipientType, setRecipientType] = useState<RecipientType>("ngo");
  const [displayName, setDisplayName] = useState("");
  const [orgName, setOrgName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [phone, setPhone] = useState("");
  const [city, setCity] = useState("Bengaluru");
  const [areaLabel, setAreaLabel] = useState("");
  const [fullAddress, setFullAddress] = useState("");
  const [fssaiNo, setFssaiNo] = useState("");
  const [registrationNo, setRegistrationNo] = useState("");
  const [vehicleType, setVehicleType] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const isHousehold = role === "donor" && donorType === "household";
  const needsApproval = !isHousehold;
  const needsOrgName =
    role === "recipient" ||
    role === "waste_processor" ||
    (role === "donor" && donorType !== "household");

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);

    const parsed = signupSchema.safeParse({
      email,
      password,
      display_name: displayName,
      role,
      donor_type: role === "donor" ? donorType : undefined,
      recipient_type: role === "recipient" ? recipientType : undefined,
      org_name: orgName || undefined,
      phone,
      full_address: fullAddress,
      city,
      area_label: areaLabel,
      fssai_license_no: fssaiNo || undefined,
      registration_no: registrationNo || undefined,
      vehicle_type: vehicleType || undefined,
    });

    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? "Please check the form fields.");
      return;
    }

    setLoading(true);
    try {
      const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
      const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "";
      if (
        !supabaseUrl ||
        !supabaseKey ||
        supabaseUrl.includes("your-project-ref") ||
        supabaseKey.includes("your-supabase-anon-key")
      ) {
        setError(
          "Supabase is not configured yet. Replace the placeholder NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY values in .env.local with your real Supabase project keys, then restart the dev server."
        );
        return;
      }

      const supabase = createClient();
      const { data, error: authErr } = await supabase.auth.signUp({
        email: parsed.data.email,
        password: parsed.data.password,
        options: {
          data: {
            role: parsed.data.role,
            display_name: parsed.data.display_name,
            org_name: parsed.data.org_name ?? null,
            donor_type: parsed.data.donor_type ?? null,
            recipient_type: parsed.data.recipient_type ?? null,
          },
        },
      });

      if (authErr || !data.user) {
        setError(authErr?.message ?? "Could not create account.");
        return;
      }

      // If Supabase returned an active session immediately (email confirm disabled),
      // save the public location info & private contact right away.
      if (data.session) {
        await supabase
          .from("profiles")
          .update({
            city: parsed.data.city,
            area_label: parsed.data.area_label,
            org_name: parsed.data.org_name ?? null,
            fssai_license_no: parsed.data.fssai_license_no ?? null,
            registration_no: parsed.data.registration_no ?? null,
            vehicle_type: parsed.data.vehicle_type ?? null,
          })
          .eq("id", data.user.id);

        await supabase.from("profile_private_contacts").upsert({
          user_id: data.user.id,
          phone: parsed.data.phone,
          full_address: parsed.data.full_address,
        });

        router.push(needsApproval ? "/pending-approval" : getDashboardPath(role));
        router.refresh();
        return;
      }

      setInfo(
        "Account created! Check your email to confirm your address, then log in to finish your profile."
      );
    } finally {
      setLoading(false);
    }
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <Card className="w-full max-w-xl shadow-md">
        <CardHeader className="space-y-2 text-center">
          <Link href="/" className="mx-auto flex h-11 w-11 items-center justify-center rounded-xl bg-primary text-primary-foreground">
            <Leaf className="h-6 w-6" />
          </Link>
          <CardTitle className="text-2xl">Create your FoodSaver account</CardTitle>
          <CardDescription>
            Households are activated immediately. Organizations and delivery agents require quick admin approval.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && <AlertBox variant="error">{error}</AlertBox>}
            {info && <AlertBox variant="success">{info}</AlertBox>}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="role">I am a</Label>
                <Select
                  id="role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as Exclude<UserRole, "admin">)}
                >
                  <option value="donor">Food Donor</option>
                  <option value="recipient">Recipient Organization (NGO/Food Bank)</option>
                  <option value="delivery_agent">Delivery Agent</option>
                  <option value="waste_processor">Waste Processor (Biogas/Compost)</option>
                </Select>
              </div>

              {role === "donor" && (
                <div className="space-y-1.5">
                  <Label htmlFor="donorType">Donor Type</Label>
                  <Select
                    id="donorType"
                    value={donorType}
                    onChange={(e) => setDonorType(e.target.value as DonorType)}
                  >
                    <option value="household">Household (sealed food only)</option>
                    <option value="restaurant">Restaurant / Caterer</option>
                    <option value="retail_outlet">Retail Outlet / Supermarket</option>
                  </Select>
                </div>
              )}

              {role === "recipient" && (
                <div className="space-y-1.5">
                  <Label htmlFor="recipientType">Organization Type</Label>
                  <Select
                    id="recipientType"
                    value={recipientType}
                    onChange={(e) => setRecipientType(e.target.value as RecipientType)}
                  >
                    <option value="ngo">NGO</option>
                    <option value="food_bank">Food Bank</option>
                    <option value="community_kitchen">Community Kitchen</option>
                    <option value="orphanage">Orphanage</option>
                  </Select>
                </div>
              )}

              {role === "delivery_agent" && (
                <div className="space-y-1.5">
                  <Label htmlFor="vehicleType">Vehicle Type</Label>
                  <Input
                    id="vehicleType"
                    placeholder="e.g., Insulated E-Bike, Van"
                    value={vehicleType}
                    onChange={(e) => setVehicleType(e.target.value)}
                    required
                  />
                </div>
              )}
            </div>

            {needsApproval && (
              <AlertBox variant="warning">
                Accounts for organizations and delivery agents start as{" "}
                <strong>Pending Approval</strong> until verified by an admin.
              </AlertBox>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="displayName">Full Name</Label>
                <Input
                  id="displayName"
                  placeholder="Asha Nair"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  required
                />
              </div>

              {needsOrgName && (
                <div className="space-y-1.5">
                  <Label htmlFor="orgName">Organization / Business Name</Label>
                  <Input
                    id="orgName"
                    placeholder="Hope Meals Foundation"
                    value={orgName}
                    onChange={(e) => setOrgName(e.target.value)}
                    required
                  />
                </div>
              )}
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="email">Email</Label>
                <Input
                  id="email"
                  type="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="password">Password (min 8 chars)</Label>
                <Input
                  id="password"
                  type="password"
                  placeholder="••••••••"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                />
              </div>
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="phone">Phone (kept private)</Label>
                <Input
                  id="phone"
                  placeholder="+91 98450 00000"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="city">City</Label>
                <Input
                  id="city"
                  value={city}
                  onChange={(e) => setCity(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="areaLabel">Area / Neighborhood (shown publicly)</Label>
              <Input
                id="areaLabel"
                placeholder="e.g., Koramangala 4th Block"
                value={areaLabel}
                onChange={(e) => setAreaLabel(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="fullAddress">Exact Street Address (shared ONLY with donation parties)</Label>
              <Textarea
                id="fullAddress"
                placeholder="House/Shop no., Street, Pin code"
                value={fullAddress}
                onChange={(e) => setFullAddress(e.target.value)}
                required
              />
            </div>

            {(role === "donor" && donorType !== "household") && (
              <div className="space-y-1.5">
                <Label htmlFor="fssai">FSSAI License / Registration No. (optional for demo)</Label>
                <Input
                  id="fssai"
                  placeholder="e.g., 11223344556677"
                  value={fssaiNo}
                  onChange={(e) => setFssaiNo(e.target.value)}
                />
              </div>
            )}

            {(role === "recipient" || role === "waste_processor") && (
              <div className="space-y-1.5">
                <Label htmlFor="regNo">Organization Registration No. (optional for demo)</Label>
                <Input
                  id="regNo"
                  placeholder="NGO / Trust / Waste unit registration"
                  value={registrationNo}
                  onChange={(e) => setRegistrationNo(e.target.value)}
                />
              </div>
            )}

            <Button type="submit" className="w-full" disabled={loading}>
              {loading && <Loader2 className="h-4 w-4 animate-spin" />}
              Create account
            </Button>

            <p className="text-center text-sm text-muted-foreground">
              Already registered?{" "}
              <Link href="/login" className="font-medium text-primary hover:underline">
                Log in
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
