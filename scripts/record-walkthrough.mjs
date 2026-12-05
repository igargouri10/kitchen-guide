// Records a ~45 s captioned walkthrough of the live site for the portfolio.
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

// 1. Home (0–10 s)
await page.goto(BASE + "/", { waitUntil: "networkidle" });
await cap("Kitchen Guide: cook from what you have, and see where groceries cost less.");
await wait(4500);
await page.mouse.move(820, 300, { steps: 20 }); // point at the map
await cap("Real shelf prices, collected every day from about 20 Kroger-family stores. Darker = cheaper.");
await wait(4500);

// 2. Pantry (10–21 s)
await page.goto(BASE + "/pantry", { waitUntil: "networkidle" });
await cap("Type what's in your kitchen…");
await wait(1800);
await page.getByRole("button", { name: "Try an example pantry" }).click();
await wait(1200);
await cap("…and recipes you can make come first, with exactly what's still missing.");
await glide(300);
await wait(4500);

// 3. Recipe (21–33 s)
await page.getByRole("link", { name: /Shakshuka/ }).first().click();
await page.waitForLoadState("networkidle");
await cap("Each recipe scales: type a number or tap − / +.");
await wait(1500);
const more = page.getByRole("button", { name: "One serving more" });
await more.click(); await wait(500); await more.click(); await wait(900);
await page.getByText("Metric", { exact: true }).click();
await cap("Switch between cups and grams, then cook one step at a time.");
await wait(1500);
const next = page.getByRole("button", { name: "Next step" });
await next.click(); await wait(1200); await next.click();
await wait(2500);

// 4. Prices near you (33–45 s)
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
await wait(4500);
await cap("kitchen-guide.vercel.app · built with Python, dbt, PostgreSQL and Next.js");
await wait(3000);

await context.close();
await browser.close();
const file = readdirSync(OUT).find((f) => f.endsWith(".webm"));
renameSync(join(OUT, file), join(OUT, "raw.webm"));
console.log(join(OUT, "raw.webm"));
