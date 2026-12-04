import React from 'react';

import { cn } from "@/lib/utils";
import { APP_NAME, LOGO_URL } from "@/lib/branding";

type BrandMarkProps = {
  className?: string;
  /** Render the wordmark next to the logo. */
  showWord?: boolean;
  tone?: "ink" | "light";
};

/**
 * NEXORA FINANCE lockup: the official logo plus the wordmark. The logo is
 * referenced directly from the platform's public asset store so the in-app
 * glyph, the browser icon and the installed app icon stay identical.
 */
export function BrandMark({ className, showWord = true, tone = "ink" }: BrandMarkProps) {
  const text = tone === "ink" ? "text-foreground" : "text-white";

  return (
    <span className={cn("inline-flex items-center gap-2.5", className)}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={LOGO_URL}
        alt={`${APP_NAME} logo`}
        className="h-9 w-9 object-contain"
      />
      {showWord ? (
        <span
          className={cn(
            "font-display text-[13.5px] font-bold uppercase leading-none tracking-[0.06em]",
            text,
          )}
        >
          {APP_NAME}
        </span>
      ) : null}
    </span>
  );
}
