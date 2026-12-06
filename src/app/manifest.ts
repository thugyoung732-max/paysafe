import type { MetadataRoute } from "next";

import {
  APP_NAME,
  APP_SHORT_NAME,
  BRAND_BACKGROUND,
  BRAND_THEME_COLOR,
  DESCRIPTION,
  LOGO_URL,
} from "@/lib/branding";

/**
 * Web app manifest. Adding Pay-Safe to a home screen uses the supplied logo as
 * the icon and the brand gold as the theme and splash colour, so the installed
 * app looks the same as the product.
 */
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP_NAME,
    short_name: APP_SHORT_NAME,
    description: DESCRIPTION,
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: BRAND_BACKGROUND,
    theme_color: BRAND_THEME_COLOR,
    // The supplied logo is the installed icon; the vector mark stays as the
    // offline-safe fallback in the same identity.
    icons: [
      { src: LOGO_URL, sizes: "192x192", type: "image/jpeg" },
      { src: LOGO_URL, sizes: "512x512", type: "image/jpeg" },
      { src: "/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any" },
    ],
  };
}
