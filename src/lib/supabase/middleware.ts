import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { ApprovalStatus, UserRole } from "@/types/database";
import { getDashboardPath } from "@/lib/utils";

const AUTH_ROUTES = ["/login", "/signup"];
const PUBLIC_ROUTES = ["/", "/offline", "/api/cron/run"];

const ROLE_ROUTE_PREFIXES: Array<{ prefix: string; role: UserRole }> = [
  { prefix: "/donor", role: "donor" },
  { prefix: "/recipient", role: "recipient" },
  { prefix: "/agent", role: "delivery_agent" },
  { prefix: "/waste-processor", role: "waste_processor" },
  { prefix: "/admin", role: "admin" },
];

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  // Allow landing page to render gracefully before env vars are configured.
  if (!url || !anonKey) {
    return supabaseResponse;
  }

  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet: Array<{ name: string; value: string; options?: Record<string, unknown> }>) {
        cookiesToSet.forEach(({ name, value }) =>
          request.cookies.set(name, value)
        );
        supabaseResponse = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          supabaseResponse.cookies.set(name, value, options)
        );
      },
    },
  });

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const pathname = request.nextUrl.pathname;

  if (
    PUBLIC_ROUTES.some((r) => pathname === r) ||
    pathname.startsWith("/_next") ||
    pathname.startsWith("/icons") ||
    pathname === "/manifest.webmanifest" ||
    pathname === "/sw.js"
  ) {
    return supabaseResponse;
  }

  const isAuthPage = AUTH_ROUTES.some((r) => pathname.startsWith(r));

  if (!user) {
    if (isAuthPage || pathname.startsWith("/api/")) {
      return supabaseResponse;
    }
    const loginUrl = request.nextUrl.clone();
    loginUrl.pathname = "/login";
    loginUrl.searchParams.set("next", pathname);
    return NextResponse.redirect(loginUrl);
  }

  // Fetch user role & approval status for gating.
  const { data: profile } = await supabase
    .from("profiles")
    .select("role, approval_status, is_active")
    .eq("id", user.id)
    .single();

  if (!profile) {
    return supabaseResponse;
  }

  const role = profile.role as UserRole;
  const approval = profile.approval_status as ApprovalStatus;
  const homePath = getDashboardPath(role);

  if (isAuthPage) {
    const dest = request.nextUrl.clone();
    dest.pathname = approval === "approved" && profile.is_active ? homePath : "/pending-approval";
    return NextResponse.redirect(dest);
  }

  // Gate unapproved / inactive orgs & delivery agents to /pending-approval
  const isPendingPage = pathname.startsWith("/pending-approval");
  const isSettingsPage = pathname.startsWith("/settings");

  if ((approval !== "approved" || !profile.is_active) && !isPendingPage && !isSettingsPage && !pathname.startsWith("/api/")) {
    const pendingUrl = request.nextUrl.clone();
    pendingUrl.pathname = "/pending-approval";
    return NextResponse.redirect(pendingUrl);
  }

  if (approval === "approved" && profile.is_active && isPendingPage) {
    const dest = request.nextUrl.clone();
    dest.pathname = homePath;
    return NextResponse.redirect(dest);
  }

  // Enforce role-specific route prefixes (admins can still inspect if needed)
  for (const rule of ROLE_ROUTE_PREFIXES) {
    if (pathname.startsWith(rule.prefix) && role !== rule.role && role !== "admin") {
      const dest = request.nextUrl.clone();
      dest.pathname = homePath;
      return NextResponse.redirect(dest);
    }
  }

  return supabaseResponse;
}
