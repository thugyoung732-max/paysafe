/**
 * PAY-SAFE — shared brand constants.
 *
 * The logo is served from the platform's public asset store and referenced
 * directly, so one canonical image drives the tab icon, the iOS home-screen
 * icon, the web app manifest and the in-app brand lockups without shipping or
 * re-encoding any bitmap in the repo.
 */

/** Official product name. */
export const APP_NAME = "Pay-Safe";

/** Short name used where space is limited (home-screen label, manifest). */
export const APP_SHORT_NAME = "Pay-Safe";

/** Official brand logo (stable public asset URL). */
export const LOGO_URL =
  "https://iqx.dev/api/uploads/cmx94umb491uasp01d4quqqir/chatassets/1796398445125-c978df01.jpeg";

/** Colour carried into the browser chrome and the PWA splash. */
export const BRAND_THEME_COLOR = "#f5c518";

/** Paper tone behind the icon while a device paints the splash screen. */
export const BRAND_BACKGROUND = "#fffdf5";

/** Logo palette, used by the vector mark and the generated share card. */
export const LOGO_BLUE = "#2f6fde";
export const LOGO_GOLD = "#c9a227";

export const TAGLINE = `${APP_NAME} — one ledger for every movement`;
export const DESCRIPTION = `${APP_NAME} is a digital wallet: send money to any @handle, add funds with a deposit code, request payouts with a clearly stated fee, and track every movement in one ledger.`;
export const ALT_TEXT = `${APP_NAME} — a digital wallet with one ledger for every movement`;
