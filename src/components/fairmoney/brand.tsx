import React from 'react';

import { LOGO_BLUE, LOGO_GOLD, LOGO_URL } from "@/lib/branding";
import { cn } from "@/lib/utils";

type BrandMarkProps = {
  className?: string;
  /** Render the wordmark next to the glyph. */
  showWord?: boolean;
  tone?: "ink" | "light";
};

/**
 * The Pay-Safe monogram: a two-tone ring (blue left, gold right) holding the
 * interlocking P and S of the logo, drawn as geometry so it stays crisp from a
 * 16px favicon up to a full-width lockup. The photographic logo is used for
 * large placements via <BrandLogo />.
 */
export function BrandGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("h-6 w-6", className)} aria-hidden>
      <path
        d="M33 5.6a26.4 26.4 0 0 1 0 52.8 26.4 26.4 0 0 1-17.6-6.8"
        fill="none"
        stroke={LOGO_GOLD}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M15.4 51.3A26.4 26.4 0 0 1 20.8 9.9"
        fill="none"
        stroke={LOGO_BLUE}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M25.2 46.4V18.6h7.6a9.5 9.5 0 0 1 0 19h-4.5"
        fill="none"
        stroke={LOGO_BLUE}
        strokeWidth="4.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M44.2 25c-2.3-3.4-10-3.6-10 1.9 0 5.7 10.4 3.4 10.4 9.5 0 5.5-7.7 6.2-11 2.4"
        fill="none"
        stroke={LOGO_GOLD}
        strokeWidth="4.4"
        strokeLinecap="round"
      />
    </svg>
  );
}

/** Compact brand lockup used in headers, navigation and footers. */
export function BrandMark({ className, showWord = true, tone = "ink" }: BrandMarkProps) {
  const text = tone === "ink" ? "text-foreground" : "text-white";

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span className="grid h-9 w-9 place-items-center rounded-[11px] bg-white ring-1 ring-black/[0.06] shadow-[0_6px_18px_-10px_rgba(23,23,23,0.5)]">
        <BrandGlyph />
      </span>
      {showWord ? (
        <span className={cn("font-display text-[15.5px] font-bold leading-none tracking-[-0.01em]", text)}>
          Pay-Safe
        </span>
      ) : null}
    </span>
  );
}

/** The supplied logo artwork, for placements with room to show it properly. */
export function BrandLogo({ className }: { className?: string }) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={LOGO_URL}
      alt="Pay-Safe"
      className={cn("block h-auto max-w-full rounded-2xl bg-white object-contain", className)}
      decoding="async"
    />
  );
}
