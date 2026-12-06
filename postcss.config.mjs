/**
 * Tailwind v4 is a PostCSS plugin. The project depended on the package but had
 * no PostCSS config, so `@import "tailwindcss"` and the `@theme` block in
 * globals.css were never compiled — the app rendered completely unstyled.
 */
const config = {
  plugins: {
    "@tailwindcss/postcss": {},
  },
};

export default config;
