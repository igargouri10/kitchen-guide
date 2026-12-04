import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import Link from "next/link";
import "./globals.css";

// next/font downloads the font files at build time and serves them from our own origin.
const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"], display: "swap" });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"], display: "swap" });

export const metadata: Metadata = {
  title: { default: "Kitchen Guide", template: "%s | Kitchen Guide" },
  description: "Grocery prices, recipes by cuisine, and cooking from what you have.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable}`}>
      <body>
        <a className="skip-link" href="#main">Skip to main content</a>
        <header className="site-header">
          <Link href="/" className="brand">Kitchen Guide</Link>
          <nav aria-label="Primary">
            <ul>
              <li><Link href="/recipes">Recipes</Link></li>
              <li><Link href="/privacy">Privacy</Link></li>
              <li><Link href="/terms">Terms</Link></li>
            </ul>
          </nav>
        </header>
        <main id="main" tabIndex={-1}>{children}</main>
        <footer className="site-footer">
          <p>&copy; {new Date().getFullYear()} Ismail Gargouri. Contact: TODO contact email.</p>
          <p>
            Data sources: Kroger Public API (TODO attribution), Spoonacular (TODO backlink),
            USDA FoodData Central (CC0), Open Food Facts (ODbL, TODO attribution).
          </p>
        </footer>
      </body>
    </html>
  );
}
