import type { MetadataRoute } from "next";

/** Name, colors and icons for a phone's home screen. Installed, Bato opens in its own window. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Bato",
    short_name: "Bato",
    description: "Find local bus journeys across Kathmandu, Lalitpur and Bhaktapur.",
    start_url: "/",
    display: "standalone",
    background_color: "#fbf6ea",
    theme_color: "#cdb8f2",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
