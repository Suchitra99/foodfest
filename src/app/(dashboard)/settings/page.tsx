import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { SettingsForm } from "@/components/layout/settings-form";
import type { Profile, ProfilePrivateContact } from "@/types/database";

export default async function SettingsPage() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) redirect("/login");

  const [{ data: profile }, { data: contact }] = await Promise.all([
    supabase.from("profiles").select("*").eq("id", user.id).single(),
    supabase
      .from("profile_private_contacts")
      .select("user_id, phone, full_address, landmark, updated_at")
      .eq("user_id", user.id)
      .maybeSingle(),
  ]);

  if (!profile) redirect("/login");

  return (
    <SettingsForm
      profile={profile as Profile}
      privateContact={(contact as ProfilePrivateContact | null) ?? null}
    />
  );
}
