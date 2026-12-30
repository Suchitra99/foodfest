import Link from "next/link";
import { redirect } from "next/navigation";
import { Clock, ShieldAlert } from "lucide-react";
import { createClient } from "@/lib/supabase/server";
import { getDashboardPath, formatLabel } from "@/lib/utils";
import type { UserRole } from "@/types/database";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { SignOutButton } from "@/components/layout/sign-out-button";

export default async function PendingApprovalPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const { data: profile, error: profileErr } = await supabase
    .from("profiles")
    .select("*")
    .eq("id", user.id)
    .single();

  if (profile && profile.approval_status === "approved" && profile.is_active) {
    redirect(getDashboardPath(profile.role as UserRole));
  }

  const missingProfile = !profile;
  const isRejected =
    profile?.approval_status === "rejected" ||
    profile?.approval_status === "suspended";

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-10">
      <Card className="w-full max-w-md text-center shadow-md">
        <CardHeader className="space-y-3">
          <div className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${isRejected || missingProfile ? "bg-rose-50 text-rose-600" : "bg-amber-50 text-amber-600"}`}>
            {isRejected || missingProfile ? <ShieldAlert className="h-7 w-7" /> : <Clock className="h-7 w-7" />}
          </div>
          <CardTitle className="text-2xl">
            {missingProfile
              ? "Profile Record Not Found"
              : isRejected
              ? `Account ${formatLabel(profile?.approval_status)}`
              : "Waiting for Admin Approval"}
          </CardTitle>
          <CardDescription>
            {missingProfile
              ? `Your login worked, but no matching row was found in public.profiles. Make sure you ran supabase/migrations/0001_initial_schema.sql and 0002_storage_and_realtime.sql in the Supabase SQL Editor (and run the backfill SQL if you signed up beforehand).${profileErr?.message ? ` Details: ${profileErr.message}` : ""}`
              : isRejected
              ? profile?.rejection_reason || "Your account is currently not permitted to operate. Please contact the system administrator."
              : `Thanks for joining as a ${formatLabel(profile?.role)}! To keep food redistribution safe and accountable, an admin must approve your organization or delivery account before you can access the dashboard.`}
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-2">
          <Link href="/settings">
            <Button variant="outline" className="w-full">Review / Update Profile</Button>
          </Link>
          <SignOutButton />
        </CardContent>
      </Card>
    </div>
  );
}
