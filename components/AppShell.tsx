"use client";

import NextLink from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { Theme } from "@astryxdesign/core/theme";
import { LinkProvider, Link } from "@astryxdesign/core/Link";
import { Layout, LayoutContent } from "@astryxdesign/core/Layout";
import { TopNav, TopNavHeading, TopNavItem } from "@astryxdesign/core/TopNav";
import { VStack, HStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import { IconButton } from "@astryxdesign/core/IconButton";
import NavIndicator from "@/components/motion/NavIndicator";
import PressKeys from "@/components/motion/PressKeys";
import ThemeIcon from "@/components/motion/ThemeIcon";
import { useColorMode } from "@/lib/colorMode";
import { useUser } from "@/lib/useUser";
import "@astryxdesign/theme-neutral/fonts.css";
import { kitchenTheme } from "@/themes/built/kitchen.js";
import "@/themes/built/kitchen.css";

const NAV = [
  { href: "/plan", label: "My week" },
  { href: "/recipes", label: "Recipes" },
  { href: "/pantry", label: "Cook from what I have" },
  { href: "/prices", label: "Grocery prices" },
  { href: "/receipts", label: "Receipts" },
];

export default function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname() ?? "/";
  const { mode, themeMode, setMode } = useColorMode();
  const user = useUser();
  const next = mode === "dark" ? "light" : "dark";
  return (
    <Theme theme={kitchenTheme} mode={themeMode}>
      <LinkProvider component={NextLink}>
        <PressKeys />
        <a className="skip-link" href="#main">Skip to main content</a>
        <Layout
          height="auto"
          contentWidth={1100}
          defaultHasDividers
          header={
            <TopNav
              label="Main"
              heading={<TopNavHeading heading="Kitchen Guide" headingHref="/" />}
              startContent={
                <NavIndicator current={path}>
                  {NAV.map((n) => (
                    <TopNavItem key={n.href} label={n.label} href={n.href}
                      isSelected={path === n.href || path.startsWith(`${n.href}/`)} />
                  ))}
                </NavIndicator>
              }
              endContent={
                <HStack gap={2} vAlign="center">
                  <TopNavItem label={user ? "Account" : "Sign in"} href={user ? "/account" : "/signin"}
                    isSelected={path === "/account" || path === "/signin"} />
                  <IconButton label={`Switch to ${next} mode`} icon={<ThemeIcon shape={mode === "dark" ? "sun" : "moon"} />}
                  variant="ghost" size="sm" onClick={() => setMode(next)} />
                </HStack>
              }
            />
          }
          content={
            <LayoutContent role="main" label="Main content" padding={8} isScrollable={false}>
              <span id="main" tabIndex={-1} />
              {children}
            </LayoutContent>
          }
          footer={
            <LayoutContent padding={6} isScrollable={false} label="Site footer">
              <VStack gap={2}>
                <Text type="supporting" color="secondary">
                  A portfolio project by Ismail Gargouri. Prices come from the Kroger Public API;
                  recipes are written for this site. Not affiliated with Kroger.
                </Text>
                <HStack gap={4}>
                  <Link href="/privacy">Privacy</Link>
                  <Link href="/terms">Terms</Link>
                </HStack>
              </VStack>
            </LayoutContent>
          }
        />
      </LinkProvider>
    </Theme>
  );
}
