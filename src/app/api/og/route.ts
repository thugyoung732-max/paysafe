import { ogImageResponse } from "@/lib/og-image";

/**
 * The link-preview card, drawn in the Pay-Safe gold identity. Served from an
 * explicit route so the absolute URL in the page head is under our control.
 */
export async function GET() {
  return ogImageResponse();
}
