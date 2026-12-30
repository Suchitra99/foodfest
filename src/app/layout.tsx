import type { Metadata, Viewport } from "next";
import { Plus_Jakarta_Sans } from "next/font/google";
import "./globals.css";
import { ServiceWorkerRegistrar } from "@/components/layout/sw-registrar";

const jakarta = Plus_Jakarta_Sans({
  subsets: ["latin"],
  variable: "--font-sans",
  display: "swap",
});

export const metadata: Metadata = {
  title: "FoodSaver — Food Waste Reduction & Expiry Management System",
  description:
    "Track expiry dates before food spoils, donate safe surplus to nearby NGOs, and route spoiled food to biodegradable waste processing.",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "FoodSaver",
  },
};

export const viewport: Viewport = {
  themeColor: "#0c8559",
  width: "device-width",
  initialScale: 1,
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en" className={jakarta.variable}>
      <body className="min-h-screen font-sans">
        <ServiceWorkerRegistrar />
        {children}
      </body>
    </html>
  );
}
