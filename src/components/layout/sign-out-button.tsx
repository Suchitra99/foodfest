"use client";

import { useRouter } from "next/navigation";
import { LogOut } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { Button } from "@/components/ui/button";

export function SignOutButton({ variant = "ghost", className }: { variant?: "ghost" | "outline" | "default"; className?: string }) {
  const router = useRouter();

  async function handleSignOut() {
    const supabase = createClient();
    await supabase.auth.signOut();
    router.push("/login");
    router.refresh();
  }

  return (
    <Button variant={variant} size="sm" onClick={handleSignOut} className={className}>
      <LogOut className="h-4 w-4" />
      <span>Sign out</span>
    </Button>
  );
}
