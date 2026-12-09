// Run axe-core (WCAG 2.x A/AA) against pages served by `next start`.
// Usage: BASE_URL=http://localhost:3000 node scripts/axe-check.mjs
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const base = process.env.BASE_URL ?? "http://localhost:3000";
const paths = ["/", "/privacy", "/terms", "/recipes", "/pantry", "/prices", "/signin", "/receipts", "/account", ...(process.env.AXE_EXTRA_PATHS ?? "").split(",").filter(Boolean)];
const browser = await chromium.launch();
let failed = false;
for (const p of paths) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(base + p);
  const { violations } = await new AxeBuilder({ page })
    .withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"])
    .analyze();
  console.log(`${p}: ${violations.length} violation(s)`);
  for (const v of violations) {
    failed = true;
    console.log(` - ${v.id}: ${v.help} (${v.nodes.length} node(s))`);
    // Name each failing element, so the CI log says what to fix.
    for (const n of v.nodes.slice(0, 15)) console.log(`     ${n.target.join(" ")} :: ${(n.any[0]?.message ?? n.failureSummary ?? "").replace(/\s+/g, " ").slice(0, 160)}`);
  }
  await page.close();
}
await browser.close();
process.exit(failed ? 1 : 0);
