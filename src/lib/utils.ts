import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";
import type { UserRole } from "@/types/database";

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export function formatLabel(value: string | null | undefined): string {
  if (!value) return "—";
  return value
    .replace(/_/g, " ")
    .replace(/\b\w/g, (ch) => ch.toUpperCase());
}

export function formatDateTime(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export function formatDate(iso: string | null | undefined): string {
  if (!iso) return "—";
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(new Date(iso));
}

export function formatKg(kg: number | null | undefined): string {
  const num = Number(kg ?? 0);
  if (Number.isNaN(num)) return "0 kg";
  return `${num.toFixed(num % 1 === 0 ? 0 : 1)} kg`;
}

export function getDashboardPath(role: UserRole): string {
  switch (role) {
    case "donor":
      return "/donor";
    case "recipient":
      return "/recipient";
    case "delivery_agent":
      return "/agent";
    case "waste_processor":
      return "/waste-processor";
    case "admin":
      return "/admin";
  }
}

export function getPhotoUrl(path: string | null | undefined): string | null {
  if (!path) return null;
  if (path.startsWith("http://") || path.startsWith("https://")) return path;
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base || path.startsWith("demo/")) return null;
  return `${base}/storage/v1/object/public/food-photos/${path}`;
}

export function csvEscape(value: unknown): string {
  const str = String(value ?? "");
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}
