import type { MetadataRoute } from "next";
import { HOME_SCREEN_PATH } from "@/lib/auth/redirects";
import { APP_DESCRIPTION, APP_NAME } from "@/lib/copy";

/**
 * Makes the app installable. An iPhone delivers push only to an app on the Home Screen that opens in
 * its own window (T24). No theme or background color: the page follows the device's light or dark
 * mode, and a manifest can hold only one.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    description: APP_DESCRIPTION,
    id: "/",
    start_url: HOME_SCREEN_PATH,
    display: "standalone",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
