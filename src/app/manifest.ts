import type { MetadataRoute } from "next";
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    start_url: "/",
    scope: "/",
    name: "Triply • Travel planner",
    short_name: "Triply",
    description: "Plan trips together and take your schedule with you.",
    display: "standalone",
    background_color: "#ffffff",
    theme_color: "#00695f",
    icons: [
      { src: "/triply-192.png", sizes: "192x192", type: "image/png" },
      { src: "/triply-512.png", sizes: "512x512", type: "image/png" },
      {
        src: "/triply-maskable.png",
        sizes: "512x512",
        type: "image/png",
        purpose: "maskable",
      },
    ],
    shortcuts: [{ name: "Downloads", url: "/offline.html" }],
  };
}
