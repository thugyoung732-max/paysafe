import React from 'react';

import type { Metadata, Viewport } from "next";
import { Inter, JetBrains_Mono, Space_Grotesk } from "next/font/google";

import { ChatWidget } from "@/components/fairmoney/chat-widget";
import { ThemeProvider } from "@/components/theme-provider";
import { Toaster } from "@/components/ui/sonner";
import {
  ALT_TEXT,
  APP_NAME,
  BRAND_THEME_COLOR,
  DESCRIPTION as BRAND_DESCRIPTION,
  LOGO_URL,
  TAGLINE as BRAND_TAGLINE,
} from "@/lib/branding";
import { chatConfigFrom, getChatSettingsSafe } from "@/lib/chat";

import "./globals.css";

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
  display: "swap",
});

const spaceGrotesk = Space_Grotesk({
  subsets: ["latin"],
  variable: "--font-space",
  display: "swap",
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ["latin"],
  weight: ["400", "500"],
  variable: "--font-jetbrains",
  display: "swap",
});

const TAGLINE = BRAND_TAGLINE;
const DESCRIPTION = BRAND_DESCRIPTION;

/**
 * Absolute origin behind the icon and link-preview images.
 *
 * The public host cannot be inferred from the incoming request — the proxy
 * rewrites Host — so the published domain is declared here: set SITE_URL to the
 * domain the app is published on. The platform's own deployment host is used
 * when it provides one, and localhost only locally.
 *
 * SITE_URL is deliberately not a NEXT_PUBLIC_* name: those are inlined into the
 * bundle at compile time, which would freeze the published domain into the
 * build instead of reading it at runtime.
 */
function appOrigin(): string {
  const explicit = process.env.SITE_URL?.trim();
  if (explicit) return explicit;

  // The hosting platform states where this deployment is served from.
  const platformUrl = process.env.IQX_PREVIEW_URL_WEB?.trim();
  if (platformUrl) return platformUrl;

  const deploymentHost = process.env.VERCEL_URL?.trim();
  if (deploymentHost) return `https://${deploymentHost}`;

  return "http://localhost:3000";
}

/**
 * Built per request rather than as a module constant, so the configured domain
 * is read at render time: changing SITE_URL (for example on publish day) takes
 * effect without rebuilding or restarting anything.
 */
export function generateMetadata(): Metadata {
  const origin = appOrigin();
  const cardImage = `${origin}/api/og`;

  return {
    metadataBase: new URL(origin),
    applicationName: APP_NAME,
    title: TAGLINE,
    description: DESCRIPTION,
    manifest: "/manifest.webmanifest",
    keywords: [
      "digital wallet",
      "instant payments",
      "send money",
      "payouts",
      "deposit codes",
      "wallet ledger",
    ],
    openGraph: {
      type: "website",
      siteName: APP_NAME,
      title: TAGLINE,
      description: DESCRIPTION,
      url: origin,
      locale: "en_US",
      // Absolute on purpose: every crawler that unfurls the link can fetch it.
      images: [{ url: cardImage, width: 1200, height: 630, alt: ALT_TEXT }],
    },
    twitter: {
      card: "summary_large_image",
      title: TAGLINE,
      description: DESCRIPTION,
      images: [cardImage],
    },
    // The supplied logo is declared first so the browser tab, the share sheet
    // and the iOS home screen all show the real mark; the vector icon stays as
    // an offline-safe fallback in the same identity.
    icons: {
      icon: [
        { url: LOGO_URL, type: "image/jpeg" },
        { url: "/icon.svg", type: "image/svg+xml" },
      ],
      apple: [{ url: LOGO_URL, sizes: "180x180", type: "image/jpeg" }],
      shortcut: [LOGO_URL],
    },
    robots: { index: true, follow: true },
  };
}

/** Colours the mobile browser chrome to match the brand in each theme. */
export const viewport: Viewport = {
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: BRAND_THEME_COLOR },
    { media: "(prefers-color-scheme: dark)", color: "#171717" },
  ],
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  // The live-chat integration is configured in the console; the widget loads the
  // provider's own script on customer pages (never in the console).
  const chatSettings = await getChatSettingsSafe();
  const chatConfig = chatConfigFrom(chatSettings);
  const chatAccent = chatSettings.accentColor || BRAND_THEME_COLOR;

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${inter.variable} ${spaceGrotesk.variable} ${jetbrainsMono.variable}`}
    >
      <body className="min-h-dvh">
        <ThemeProvider
          attribute="class"
          defaultTheme="system"
          enableSystem
          disableTransitionOnChange
        >
          {children}
          <ChatWidget config={chatConfig} accentColor={chatAccent} />
          <Toaster position="top-center" richColors closeButton />
        </ThemeProvider>
      </body>
    </html>
  );
}
