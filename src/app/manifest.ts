import type { MetadataRoute } from "next";

// Lets merchants and storekeepers add the site to their phone home screen.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "الأقصى لتجار الجملة",
    short_name: "الأقصى",
    start_url: "/",
    display: "standalone",
    dir: "rtl",
    lang: "ar",
    background_color: "#faf8fc",
    theme_color: "#46206a",
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
