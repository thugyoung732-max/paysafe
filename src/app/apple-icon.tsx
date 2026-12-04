import React from 'react';

import { ImageResponse } from "next/og";

import { LOGO_BLUE, LOGO_GOLD } from "@/lib/branding";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/**
 * iOS home-screen / share icon, drawn from the same two-tone Pay-Safe monogram
 * as the rest of the app so no bitmap asset has to ship with the repo. The web
 * manifest points at the supplied logo for installable home-screen icons.
 */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "#fffdf5",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            width: 132,
            height: 132,
            borderRadius: 999,
            border: `8px solid ${LOGO_GOLD}`,
          }}
        >
          <div style={{ display: "flex", fontSize: 66, fontWeight: 700, color: LOGO_BLUE }}>P</div>
          <div style={{ display: "flex", fontSize: 66, fontWeight: 700, color: LOGO_GOLD }}>S</div>
        </div>
      </div>
    ),
    { ...size },
  );
}
