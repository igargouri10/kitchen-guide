// Records a ~60 s captioned walkthrough of the live site for the portfolio.
// Usage: node scripts/record-walkthrough.mjs [baseUrl] [outDir]
// Output: <outDir>/raw.webm (convert with ffmpeg; see the end of this file's log).
import { chromium } from "playwright";
import { mkdirSync, readdirSync, renameSync } from "node:fs";
import { join } from "node:path";

const BASE = process.argv[2] ?? "https://kitchen-guide.vercel.app";
const OUT = process.argv[3] ?? "walkthrough-out";
const SIZE = { width: 1280, height: 720 };
mkdirSync(OUT, { recursive: true });

// Caption bar drawn into the page for the recording only.
const captionScript = () => {
  window.__cap = (text) => {
    let el = document.getElementById("__cap");
    if (!el) {
      el = document.createElement("div");
      el.id = "__cap";
      Object.assign(el.style, {
        position: "fixed", left: "50%", bottom: "28px", transform: "translateX(-50%)",
        maxWidth: "80%", padding: "14px 22px", borderRadius: "14px", zIndex: 99999,
        background: "rgba(17,17,17,0.88)", color: "#fff", font: "600 22px/1.35 system-ui, sans-serif",
        textAlign: "center", boxShadow: "0 6px 24px rgba(0,0,0,0.25)", transition: "opacity .3s",
      });
      document.body.appendChild(el);
    }
    el.style.opacity = text ? "1" : "0";
    if (text) el.textContent = text;
  };
};

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: SIZE, deviceScaleFactor: 1, colorScheme: "light",
  recordVideo: { dir: OUT, size: SIZE },
});
await context.addInitScript(captionScript);
const page = await context.newPage();
const wait = (ms) => page.waitForTimeout(ms);
const cap = (t) => page.evaluate((x) => window.__cap(x), t);
const glide = async (y, steps = 25) => {
  for (let i = 0; i < steps; i++) { await page.mouse.wheel(0, y / steps); await wait(30); }
};

// 1. Home (0–8 s)
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await cap("Kitchen Guide plans a week of dinners and prices it at your own supermarket.");
await wait(3500);
await page.getByRole("button", { name: /02 Italian/ }).click();
await wait(1500);
await page.getByRole("button", { name: /03 Mexican/ }).click();
await wait(2000);

// 2. Plan setup (8–24 s)
await page.goto(BASE + "/plan/setup", { waitUntil: "networkidle" });
await cap("Enter a ZIP code…");
await page.getByLabel("ZIP code").fill("43210");
await wait(900);
const cont = () => page.getByRole("button", { name: /^(Continue|Build my week)$/ }).click();
await cont();
await page.getByText("Where do you shop?").waitFor();
await cap("…pick the store you use. Prices are its own, today.");
await wait(3200);
await cap("Then a few quick questions: people, nights, budget, mood, diet.");
for (let i = 0; i < 6; i++) { await cont(); await wait(900); }
await cont(); // Build my week
await page.waitForURL("**/plan", { timeout: 20000 });
await page.waitForLoadState("networkidle");
await cap("Your week: dinners that fit the budget, each with its cost. Swap any night.");
await wait(2500);
await glide(380);
await wait(2500);

// 3. Shopping list (24–32 s)
await page.goto(BASE + "/plan/groceries", { waitUntil: "networkidle" });
await cap("One shopping list, by aisle, with pack sizes and prices. Tick items off as you shop.");
await wait(2000);
await glide(450);
await wait(3000);

// 4. Recipe (32–44 s)
await page.goto(BASE + "/recipes/shakshuka", { waitUntil: "networkidle" });
await cap("Each recipe scales: type a number or tap − / +.");
await wait(1500);
const more = page.getByRole("button", { name: "One serving more" });
await more.click(); await wait(500); await more.click(); await wait(900);
await page.getByText("Metric", { exact: true }).click();
await cap("Switch between cups and grams, then cook one step at a time.");
await wait(1500);
const next = page.getByRole("button", { name: "Next step" });
await next.click(); await wait(1200); await next.click();
await wait(2000);

// 5. Prices near you (44–56 s)
await page.goto(BASE + "/prices", { waitUntil: "networkidle" });
await cap("Where is it cheapest near you? Enter a ZIP code…");
await page.getByLabel("ZIP code").fill("85004");
await page.getByRole("button", { name: "Find stores" }).click();
await page.getByRole("button", { name: "eggs" }).waitFor();
await wait(800);
await page.getByRole("button", { name: "eggs" }).click();
await page.getByRole("table").waitFor();
await cap("…and compare what each supermarket nearby charges today.");
await glide(420);
await wait(3500);

// 6. Dark mode (56–60 s)
await page.getByRole("button", { name: "Switch to dark mode" }).click();
await cap("Light or dark. kitchen-guide.vercel.app · Python, dbt, PostgreSQL, Next.js");
await wait(3500);

await context.close();
await browser.close();
const file = readdirSync(OUT).find((f) => f.endsWith(".webm"));
renameSync(join(OUT, file), join(OUT, "raw.webm"));
console.log(join(OUT, "raw.webm"));
