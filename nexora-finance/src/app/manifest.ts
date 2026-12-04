import type { MetadataRoute } from "next";

import { APP_NAME, APP_SHORT_NAME, BRAND_THEME_COLOR, LOGO_URL } from "@/lib/branding";

/**
 * Web app manifest. Drives the "Add to Home Screen" experience: the app installs
 * under the NEXORA FINANCE name (NEXORA where space is limited) with the official
 * logo as its icon, on the brand theme/background colours.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_SHORT_NAME,
    description: `${APP_NAME} — send, deposit and withdraw in one ledger`,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: BRAND_THEME_COLOR,
    theme_color: BRAND_THEME_COLOR,
    icons: [
      { src: LOGO_URL, sizes: "192x192", type: "image/jpeg", purpose: "any" },
      { src: LOGO_URL, sizes: "512x512", type: "image/jpeg", purpose: "any" },
      { src: LOGO_URL, sizes: "512x512", type: "image/jpeg", purpose: "maskable" },
    ],
  };
}
