import React from 'react';

import { LOGO_BLUE, LOGO_GOLD } from "@/lib/branding";
import { cn } from "@/lib/utils";

type BrandMarkProps = {
  className?: string;
  /** Render the wordmark next to the glyph. */
  showWord?: boolean;
  tone?: "ink" | "light";
};

/**
 * Pay-Safe mark: the interlocking P and S of the supplied logo, drawn as a
 * two-tone monogram (blue letterforms, gold ring) inside a square tile. Pure
 * geometry, so it stays crisp at every size the layout uses.
 *
 * The tile, glyph size and wordmark metrics are deliberately identical to the
 * previous mark — only the artwork and the palette changed — so headers,
 * footers and the auth panel keep their original spacing.
 */
export function BrandGlyph({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={cn("h-5 w-5", className)} fill="none" aria-hidden>
      <path
        d="M33 5.6a26.4 26.4 0 0 1 0 52.8 26.4 26.4 0 0 1-17.6-6.8"
        stroke={LOGO_GOLD}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M15.4 51.3A26.4 26.4 0 0 1 20.8 9.9"
        stroke={LOGO_BLUE}
        strokeWidth="3.6"
        strokeLinecap="round"
      />
      <path
        d="M25.2 46.4V18.6h7.6a9.5 9.5 0 0 1 0 19h-4.5"
        stroke={LOGO_BLUE}
        strokeWidth="4.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M44.2 25c-2.3-3.4-10-3.6-10 1.9 0 5.7 10.4 3.4 10.4 9.5 0 5.5-7.7 6.2-11 2.4"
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
  const plate = tone === "ink" ? "bg-fm-ink" : "bg-white/10";

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      <span
        className={cn(
          "grid h-9 w-9 place-items-center rounded-[11px] shadow-[0_6px_18px_-8px_rgba(23,23,23,0.7)]",
          plate,
        )}
      >
        <BrandGlyph />
      </span>
      {showWord ? (
        <span
          className={cn(
            "font-display text-[13.5px] font-bold uppercase leading-none tracking-[0.06em]",
            text,
          )}
        >
          Pay-Safe
        </span>
      ) : null}
    </span>
  );
}
