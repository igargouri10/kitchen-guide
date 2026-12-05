/**
 * Kitchen Guide theme: a dark, warm "menu" look. Condensed uppercase display type for headings
 * (loaded with next/font in app/layout.tsx as --font-display), a salmon accent and pill buttons.
 * Built with `npx astryx theme build themes/kitchen.ts`.
 */
import { defineTheme } from "@astryxdesign/core/theme";
import { neutralTheme } from "@astryxdesign/theme-neutral";

export const colorModes = ["dark", "light"];

export const kitchenTheme = defineTheme({
  name: "kitchen",
  extends: neutralTheme,
  typography: {
    scale: { base: 16, ratio: 1.25 },
    body: { family: "Figtree", fallbacks: "-apple-system, BlinkMacSystemFont, \"Segoe UI\", Roboto, Helvetica, Arial, sans-serif" },
    heading: { family: "var(--font-display)", fallbacks: "Impact, \"Arial Narrow\", sans-serif" },
  },
  radius: { base: 6, multiplier: 1.5 },
  tokens: {
    // [light, dark]
    "--color-accent": ["#C2410C", "#FF7A50"],
    "--color-text-accent": ["#B23A0B", "#FF9473"],
    "--color-on-accent": ["#FFFFFF", "#1A0F0B"],
    "--color-background-body": ["#FBF7F3", "#0E0C0B"],
    "--color-background-surface": ["#FFFFFF", "#171412"],
    "--color-background-card": ["#FFFFFF", "#1C1816"],
    "--color-background-muted": ["#F3ECE6", "#241F1C"],
    "--color-border": ["#E6DCD3", "#332C28"],
  },
  components: {
    heading: {
      base: { textTransform: "uppercase", letterSpacing: "0.01em" },
      "level:1": { lineHeight: "0.95" },
      "level:2": { lineHeight: "1" },
    },
    button: {
      base: { borderRadius: "9999px", textTransform: "uppercase", letterSpacing: "0.06em" },
    },
  },
});
