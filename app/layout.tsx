import type { Metadata } from "next";
import { Anton } from "next/font/google";
import AppShell from "@/components/AppShell";
import "./globals.css";

export const metadata: Metadata = {
  title: { default: "Kitchen Guide", template: "%s | Kitchen Guide" },
  description:
    "Cook from what you already have, follow recipes step by step, and see where groceries cost less across the U.S.",
};

// Condensed display face for headings (the theme reads it as --font-display).
const display = Anton({ weight: "400", subsets: ["latin"], variable: "--font-display", display: "swap" });

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={display.variable}>
      <body>
        <AppShell>{children}</AppShell>
      </body>
    </html>
  );
}
