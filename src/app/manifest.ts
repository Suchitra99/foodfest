import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Food Waste Reduction and Expiry Management System",
    short_name: "FoodSaver",
    description:
      "Track food expiry dates, donate safe surplus to nearby NGOs, and route spoiled food to biodegradable waste processing.",
    start_url: "/",
    display: "standalone",
    background_color: "#f6faf7",
    theme_color: "#0c8559",
    orientation: "portrait-primary",
    icons: [
      {
        src: "/icons/icon-192.svg",
        sizes: "192x192",
        type: "image/svg+xml",
        purpose: "any",
      },
      {
        src: "/icons/icon-512.svg",
        sizes: "512x512",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
