// Measures the interface animations in a real browser: a value between start and end, no jump when an
// action is reversed half way, nothing moving with reduced motion, no console errors, no sideways scroll.
// Needs recipe data: a database, or scripts/mock-db.mjs. Usage: BASE_URL=http://localhost:3000 node scripts/motion-check.mjs
import { chromium } from "playwright";
import AxeBuilder from "@axe-core/playwright";

const base = process.env.BASE_URL ?? "http://localhost:3000";
const shots = process.env.SHOTS;
const browser = await chromium.launch();
const check = (ok, msg) => { console.log(`${ok ? "ok" : "FAIL"}: ${msg}`); if (!ok) process.exitCode = 1; };
const near = (a, b, tol) => Math.abs(a - b) <= tol;
const between = (v, a, b) => v > Math.min(a, b) && v < Math.max(a, b);

const WEEK = ["shakshuka", "butter-chicken", "beef-and-bean-chili", "chicken-tinga-tacos", "minestrone-soup"];
const STORED = {
  "kg.plan": { prefs: { zip: "45202", state: "OH", people: 2, days: [0, 1, 2, 3, 4], budget: 80, moods: [], diet: "any", hasOven: true }, slugs: WEEK, seed: 5, swaps: [0, 0, 0, 0, 0], createdAt: "" },
  "kg.groceries": { checked: ["celery"], extra: ["coffee", "bananas", "tea"] },
  "kg.pantry": ["large egg", "garlic"],
};
const errors = [];

async function open(size, reducedMotion = "no-preference") {
  const context = await browser.newContext({ viewport: size, reducedMotion });
  await context.addInitScript((s) => { for (const [k, v] of Object.entries(s)) if (!localStorage.getItem(k)) localStorage.setItem(k, JSON.stringify(v)); }, STORED);
  const page = await context.newPage();
  page.on("console", (m) => m.type() === "error" && errors.push(`${page.url()} ${m.text()}`));
  page.on("pageerror", (e) => errors.push(`${page.url()} ${e}`));
  const go = async (path) => { await page.goto(base + path); await page.waitForTimeout(900); };
  const stored = (key) => page.evaluate((k) => JSON.parse(localStorage.getItem(k)), key);
  /** Clicks `first`, then `second` after `at` ms, reading `prop` of `sel` on every frame. */
  const record = (o) => page.evaluate(async ({ sel, prop, first, second, at, ms }) => {
    const read = () => {
      const el = document.querySelector(sel);
      if (!el) return null;
      const s = getComputedStyle(el);
      const r = el.getBoundingClientRect();
      if (prop === "tx") return s.transform === "none" ? 0 : new DOMMatrixReadOnly(s.transform).m41;
      if (prop === "scale") return s.transform === "none" ? 1 : new DOMMatrixReadOnly(s.transform).a;
      return prop in r ? r[prop] : parseFloat(s[prop]);
    };
    const out = [];
    const start = performance.now();
    document.querySelector(first).click();
    let isPending = !!second;
    let jumpAt = -1;
    while (performance.now() - start < ms) {
      if (isPending && performance.now() - start >= at) { document.querySelector(second).click(); isPending = false; jumpAt = out.length; }
      await new Promise((r) => requestAnimationFrame(r));
      out.push({ t: performance.now() - start, v: read() });
    }
    return { out, jumpAt };
  }, { ms: 700, ...o });
  return { context, page, go, stored, record };
}

for (const size of [{ width: 1280, height: 800 }, { width: 390, height: 844 }]) {
  console.log(`\n== ${size.width}x${size.height}`);
  const { context, page, go, stored, record } = await open(size);
  const isWide = size.width > 700;
  const shot = (name) => shots && page.screenshot({ path: `${shots}/${size.width}-${name}.png` });

  for (const path of ["/", "/plan", "/plan/groceries", "/plan/setup", "/pantry", "/recipes/shakshuka"]) {
    await go(path);
    const over = await page.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    check(over <= 0, `${path} does not scroll sideways`);
  }

  // 09, 12: slide direction, and turning back half way.
  await go("/recipes/shakshuka");
  const panel = "[data-slide]";
  await page.evaluate(() => { for (const b of document.querySelectorAll("button")) if (["Next step", "Previous step"].includes(b.textContent.trim())) b.setAttribute("data-t", b.textContent.trim()); });
  let r = await record({ sel: panel, prop: "tx", first: '[data-t="Next step"]' });
  check(r.out[0].v > 5 && r.out.some((f) => between(f.v, 0.5, 30)) && r.out.at(-1).v === 0, `next step enters from the right (${r.out[0].v.toFixed(1)}px to 0)`);
  r = await record({ sel: panel, prop: "tx", first: '[data-t="Previous step"]' });
  check(r.out[0].v < -5 && r.out.at(-1).v === 0, `previous step enters from the left (${r.out[0].v.toFixed(1)}px to 0)`);
  // The step that is leaving is picked up where it is.
  const turn = await page.evaluate(async () => {
    const tx = (el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m41;
    const wait = (n) => new Promise((ok) => setTimeout(ok, n));
    document.querySelector('[data-t="Next step"]').click();
    await wait(60);
    const leaving = tx(document.querySelector(".mo-stage > .mo-ghost"));
    document.querySelector('[data-t="Previous step"]').click();
    await new Promise((ok) => queueMicrotask(ok));
    await wait(0);
    return { leaving, back: tx(document.querySelector("[data-slide]")) };
  });
  check(turn.leaving < -1 && near(turn.leaving, turn.back, 9), `turning back half way carries on from ${turn.leaving.toFixed(1)}px (${turn.back.toFixed(1)}px)`);
  await page.waitForTimeout(400);
  check((await page.locator(".mo-ghost").count()) === 0, "no copies are left behind");

  // 01: press with the mouse and with the keyboard.
  const next = page.getByRole("button", { name: "Next step" });
  await next.scrollIntoViewIfNeeded();
  const box = await next.boundingBox();
  const scaleOf = () => next.evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).a);
  await page.mouse.move(box.x + 10, box.y + 10);
  await page.mouse.down(); await page.waitForTimeout(200);
  check(near(await scaleOf(), 0.96, 0.002), `mouse press scales to ${(await scaleOf()).toFixed(3)}`);
  await page.mouse.up(); await page.waitForTimeout(400);
  check(near(await scaleOf(), 1, 0.001), "and springs back");
  await next.focus(); await page.keyboard.down("Enter"); await page.waitForTimeout(200);
  check(near(await scaleOf(), 0.96, 0.002), `Enter scales to ${(await scaleOf()).toFixed(3)}`);
  await page.keyboard.up("Enter"); await page.waitForTimeout(400);
  check(near(await scaleOf(), 1, 0.001), "and springs back");

  // 02: the one highlight slides between pages.
  await go("/plan");
  const pill = await page.evaluate(async () => {
    const at = () => { const b = document.querySelector(".mo-nav-pill").getBoundingClientRect(); return [b.left, b.width]; };
    const from = at();
    document.querySelector('.mo-nav a[href="/recipes"]').click();
    const seen = [];
    const t = performance.now();
    while (performance.now() - t < 1500) { await new Promise((ok) => requestAnimationFrame(ok)); seen.push(at()); }
    const link = document.querySelector(".mo-nav [aria-current]").getBoundingClientRect();
    return { from, to: seen.at(-1), link: [link.left, link.width], mids: seen.filter((s) => s[0] > from[0] + 2 && s[0] < seen.at(-1)[0] - 2).length };
  });
  check(pill.mids > 2 && near(pill.to[0], pill.link[0], 1) && near(pill.to[1], pill.link[1], 1), `tab highlight slides ${pill.from[0]} to ${pill.to[0].toFixed(0)} (${pill.mids} frames between)`);

  // 03: counters.
  await go("/plan");
  const count = await page.evaluate(async () => {
    const el = [...document.querySelectorAll(".mo-count")][0];
    const old = el.textContent;
    [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Rebuild plan").click();
    const seen = [];
    const t = performance.now();
    while (performance.now() - t < 600) { await new Promise((ok) => requestAnimationFrame(ok)); if (el.dataset.shown) seen.push(el.dataset.shown); }
    return { old, now: el.textContent, seen, left: el.dataset.shown ?? null, nums: getComputedStyle(el).fontVariantNumeric };
  });
  const num = (s) => Number(s.replace("$", ""));
  check(count.old !== count.now && count.seen.some((s) => between(num(s), num(count.old), num(count.now))) && count.left === null && count.nums === "tabular-nums",
    `total counts ${count.old} to ${count.now} (${count.seen.length} steps, real text is final)`);
  // 13: undo of the rebuild.
  await page.getByRole("button", { name: "Undo" }).click();
  await page.waitForTimeout(500);
  check((await stored("kg.plan")).slugs.join() === WEEK.join(), "undo brings the old week back");

  // 04, 12: a card grows, and turns round half way.
  await page.evaluate(() => { const b = document.querySelector('[aria-controls="needs-shakshuka"]'); b.setAttribute("data-t", "more"); });
  r = await record({ sel: "#needs-shakshuka", prop: "height", first: "[data-t=more]" });
  const full = r.out.at(-1).v;
  check(full > 60 && r.out.some((f) => between(f.v, 5, full - 5)), `card grows by ${full.toFixed(0)}px`);
  await shot("card-open");
  r = await record({ sel: "#needs-shakshuka", prop: "height", first: "[data-t=more]", second: "[data-t=more]", at: 90 });
  let steps = r.out.map((f, i) => (i ? Math.abs(f.v - r.out[i - 1].v) : 0));
  check(Math.max(...steps) < full * 0.5 && r.out[r.jumpAt].v < full - 5 && near(r.out.at(-1).v, full, 1), `closing and reopening half way does not jump (largest step ${Math.max(...steps).toFixed(0)} of ${full.toFixed(0)}px)`);
  await page.locator("[data-t=more]").click();
  await page.waitForTimeout(400);
  check(await page.locator("#needs-shakshuka").evaluate((el) => el.offsetHeight === 0 && getComputedStyle(el).visibility === "hidden"), "closed details take no space and are hidden");

  // 11: drag Monday's dinner over the next one, regrab, keyboard, buttons.
  const card = (slug) => page.locator(`[data-flip="${slug}"]`);
  const grip = (slug) => page.locator(`[data-grip="${slug}"]`);
  // Away from the window's edges, where a drag scrolls the page.
  const settle = () => grip("shakshuka").evaluate((el) => scrollBy({ top: el.getBoundingClientRect().top - 130, behavior: "instant" }));
  await settle();
  const g = await grip("shakshuka").boundingBox();
  const from = await card("shakshuka").boundingBox();
  const target = await card("butter-chicken").boundingBox();
  const dx = target.x - from.x, dy = target.y - from.y;
  const at = [g.x + g.width / 2, g.y + g.height / 2];
  await page.mouse.move(...at);
  await page.mouse.down();
  await page.mouse.move(at[0] + dx * 0.3, at[1] + dy * 0.3, { steps: 4 });
  let c = await card("shakshuka").boundingBox();
  check(near(c.x, from.x + dx * 0.3, 1.5) && near(c.y, from.y + dy * 0.3, 1.5), "the dragged card follows the pointer");
  await page.mouse.move(at[0] + dx * 0.8, at[1] + dy * 0.8, { steps: 6 });
  await page.waitForTimeout(50);
  const mid = await card("butter-chicken").boundingBox();
  await shot("dragging");
  await page.waitForTimeout(350);
  const end = await card("butter-chicken").boundingBox();
  const c2 = await card("shakshuka").boundingBox();
  check(isWide ? between(mid.x, target.x, end.x) : between(mid.y, target.y, end.y), `the neighbour glides out of the way (${target.x.toFixed(0)},${target.y.toFixed(0)} to ${end.x.toFixed(0)},${end.y.toFixed(0)})`);
  check(near(c2.x, from.x + dx * 0.8, 1.5) && near(c2.y, from.y + dy * 0.8, 1.5), "the card stays under the pointer when the order changes");
  check((await stored("kg.plan")).slugs.join() === WEEK.join(), "nothing is saved before the drop");
  await page.mouse.up();
  await page.waitForTimeout(40);
  const settling = await card("shakshuka").boundingBox();
  await page.waitForTimeout(350);
  const rest = await card("shakshuka").boundingBox();
  check(Math.hypot(settling.x - rest.x, settling.y - rest.y) > 1, "the card settles into its place on drop");
  check((await stored("kg.plan")).slugs.slice(0, 2).join() === "butter-chicken,shakshuka", "the new order is saved");
  check((await card("shakshuka").innerText()).startsWith("Tue"), "and the card now says Tue");
  // Undo with an animation.
  const undone = await page.evaluate(async () => {
    const el = document.querySelector('[data-flip="shakshuka"]');
    const at = () => { const b = el.getBoundingClientRect(); return [b.left, b.top]; };
    const a = at();
    [...document.querySelectorAll("button")].find((b) => b.textContent.trim() === "Undo").click();
    const seen = [];
    const t = performance.now();
    while (performance.now() - t < 500) { await new Promise((ok) => requestAnimationFrame(ok)); seen.push(at()); }
    return { a, seen };
  });
  const last = undone.seen.at(-1);
  const travel = Math.hypot(last[0] - undone.a[0], last[1] - undone.a[1]);
  const early = Math.hypot(undone.seen[2][0] - undone.a[0], undone.seen[2][1] - undone.a[1]);
  check(travel > 100 && early < travel * 0.7 && (await stored("kg.plan")).slugs.join() === WEEK.join(), `undo glides the card back (${travel.toFixed(0)}px)`);
  // Escape cancels.
  await settle();
  const g2 = await grip("shakshuka").boundingBox();
  await page.mouse.move(g2.x + 8, g2.y + 8); await page.mouse.down();
  await page.mouse.move(g2.x + 8 + dx, g2.y + 8 + dy, { steps: 5 });
  await page.keyboard.press("Escape"); await page.mouse.up();
  await page.waitForTimeout(400);
  check((await stored("kg.plan")).slugs.join() === WEEK.join(), "Escape puts a dragged card back");
  // Keys, twice in quick succession: the second glide starts from where the first one is.
  await grip("shakshuka").focus();
  await page.keyboard.press("ArrowRight");
  await page.waitForTimeout(80);
  const quick = await page.evaluate(async () => {
    const el = () => document.querySelector('[data-flip="shakshuka"]').getBoundingClientRect();
    const a = el();
    document.activeElement.dispatchEvent(new KeyboardEvent("keydown", { key: "ArrowLeft", bubbles: true, cancelable: true }));
    await new Promise((ok) => setTimeout(ok, 0));
    const b = el();
    return Math.hypot(a.left - b.left, a.top - b.top);
  });
  check(quick < 45, `reversing a move half way does not jump (${quick.toFixed(1)}px)`);
  await page.keyboard.press("ArrowRight"); await page.waitForTimeout(400);
  check((await stored("kg.plan")).slugs[1] === "shakshuka" && await page.evaluate(() => document.activeElement.dataset.grip === "shakshuka"), "the arrow keys move a dinner and keep the focus on its handle");
  // 08: the handle widens into buttons.
  const more = page.locator('.mo-move:has([data-grip="shakshuka"])');
  const w0 = (await more.boundingBox()).width;
  await grip("shakshuka").click(); await page.waitForTimeout(70);
  const w1 = (await more.boundingBox()).width; await page.waitForTimeout(350);
  const w2 = (await more.boundingBox()).width;
  check(between(w1, w0, w2) && w2 > w0 + 30, `the handle widens ${w0.toFixed(0)}, ${w1.toFixed(0)}, ${w2.toFixed(0)}px`);
  await shot("handle-open");
  await page.getByRole("button", { name: /^Move Shakshuka.* earlier$/ }).click(); await page.waitForTimeout(400);
  check((await stored("kg.plan")).slugs.join() === WEEK.join(), "its buttons move the dinner without a drag");
  const axe = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  check(axe.violations.length === 0, `the plan page has no axe violations ${axe.violations.map((v) => `${v.id} ${v.nodes[0].target}`).join("; ")}`);

  // 10: sorting; 13: undo of a removal.
  await go("/plan/groceries");
  const sorted = await page.evaluate(async () => {
    const rows = () => new Map([...document.querySelectorAll("[data-flip]")].map((e) => [e.dataset.flip, e.getBoundingClientRect().top]));
    const a = rows();
    [...document.querySelectorAll('[role="radio"]')].find((b) => b.textContent.includes("Price")).click();
    await new Promise((ok) => setTimeout(ok, 60));
    const m = rows();
    await new Promise((ok) => setTimeout(ok, 500));
    const z = rows();
    const moved = [...a.keys()].filter((k) => Math.abs(a.get(k) - z.get(k)) > 5);
    return { moved: moved.length, mid: moved.filter((k) => (m.get(k) - a.get(k)) * (m.get(k) - z.get(k)) < 0).length };
  });
  check(sorted.moved > 2 && sorted.mid > 0, `sorting by price moves ${sorted.moved} rows, ${sorted.mid} seen on their way`);
  await page.getByRole("button", { name: "Remove bananas" }).click();
  await page.waitForTimeout(60);
  check((await page.locator(".mo-ghost").count()) === 1, "a removed row fades out");
  check(await page.evaluate(() => document.activeElement.dataset.remove === "tea"), "focus moves to the next row");
  await page.waitForTimeout(500);
  await shot("undo-offer");
  await page.getByRole("button", { name: "Undo" }).click();
  await page.waitForTimeout(60);
  const op = await page.locator('[data-flip="extra:bananas"]').evaluate((el) => Number(getComputedStyle(el).opacity));
  await page.waitForTimeout(400);
  check(op > 0 && op < 1 && (await stored("kg.groceries")).extra.join() === "coffee,bananas,tea", `undo fades it back into its place (opacity ${op.toFixed(2)})`);

  // 07: sun and moon.
  await go("/");
  const icon = await page.evaluate(async () => {
    const disc = document.querySelector(".mo-disc");
    const read = () => { const s = getComputedStyle(disc).scale; return s === "none" ? 1 : parseFloat(s); };
    const b = disc.closest("button"); const a = read();
    b.click(); await new Promise((ok) => setTimeout(ok, 70)); const m = read();
    b.click(); await new Promise((ok) => setTimeout(ok, 0)); const turn = read();
    await new Promise((ok) => setTimeout(ok, 450)); const back = read();
    return { a, m, turn, back };
  });
  check(between(icon.m, 0.5, 1) && Math.abs(icon.turn - icon.m) < 0.15 && icon.back === icon.a, `theme icon morphs and turns round half way (${icon.a}, ${icon.m.toFixed(2)}, ${icon.turn.toFixed(2)}, ${icon.back})`);

  // 05, 06: magnet and light, with a mouse.
  const cta = page.locator(".mo-magnet").first();
  await cta.scrollIntoViewIfNeeded();
  const m = await cta.boundingBox();
  await page.mouse.move(m.x + m.width - 4, m.y + m.height / 2);
  await page.waitForTimeout(50);
  const pull = () => cta.locator("> span").evaluate((el) => parseFloat(getComputedStyle(el).translate) || 0);
  const p1 = await pull(); await page.waitForTimeout(350); const p2 = await pull();
  check(p1 > 0 && p1 < p2 && p2 <= 6, `the call to action leans ${p1.toFixed(1)} then ${p2.toFixed(1)}px`);
  await page.mouse.move(m.x + m.width + 60, m.y + 80); await page.waitForTimeout(400);
  check((await pull()) === 0, "and goes back");
  await page.evaluate(() => scrollTo({ top: 0, behavior: "instant" }));
  const hero = await page.locator(".mo-lit").boundingBox();
  await page.mouse.move(hero.x + 150, hero.y + 100); await page.mouse.move(hero.x + 200, hero.y + 200, { steps: 3 });
  await page.waitForTimeout(400);
  const lamp = await page.locator(".mo-light").evaluate((el) => { const b = el.getBoundingClientRect(); return [b.left + b.width / 2, b.top + b.height / 2, Number(getComputedStyle(el).opacity)]; });
  check(near(lamp[0], hero.x + 200, 2) && near(lamp[1], hero.y + 200, 2) && lamp[2] === 1, "the light sits under the mouse");
  await shot("spotlight");
  await context.close();
}

// Reduced motion: every action works and nothing moves.
{
  console.log("\n== reduced motion");
  const { context, page, go, stored } = await open({ width: 1280, height: 800 }, "reduce");
  const still = async (msg, sel, act) => {
    const moved = await page.evaluate(async ({ s, src }) => {
      const read = () => JSON.stringify([...document.querySelectorAll(s)].map((e) => { const b = e.getBoundingClientRect(); return [b.left, b.top, b.width, b.height, getComputedStyle(e).opacity, e.dataset.shown, e.textContent]; }));
      const before = read();
      const b = src.label ? document.querySelector(`[aria-label="${src.label}"]`) : [...document.querySelectorAll('button, [role="radio"]')].find((x) => x.textContent.trim() === src.text);
      b.click();
      await new Promise((ok) => setTimeout(ok, 30));
      const first = read();
      await new Promise((ok) => setTimeout(ok, 400));
      return { isStill: first === read(), didChange: before !== read(), ghosts: document.querySelectorAll(".mo-ghost").length };
    }, { s: sel, src: act });
    check(moved.isStill && moved.didChange && moved.ghosts === 0, `${msg}: done at once`);
  };
  await go("/plan");
  await still("rebuild and counters", ".mo-list [data-flip], .mo-count", { text: "Rebuild plan" });
  await still("undo", ".mo-list [data-flip], .mo-count", { text: "Undo" });
  await still("card details", ".mo-expand", { text: "Ingredients" });
  const g = await page.locator('[data-grip="shakshuka"]').boundingBox();
  const t = await page.locator('[data-flip="butter-chicken"]').boundingBox();
  const f = await page.locator('[data-flip="shakshuka"]').boundingBox();
  await page.mouse.move(g.x + 8, g.y + 8); await page.mouse.down(); await page.mouse.move(g.x + 8 + t.x - f.x, g.y + 8, { steps: 5 }); await page.mouse.up();
  await page.waitForTimeout(30);
  const settled = await page.locator('[data-flip="shakshuka"]').boundingBox();
  check(near(settled.x, t.x, 1) && (await stored("kg.plan")).slugs[1] === "shakshuka", "dragging still works, without the glide");
  await go("/plan/groceries");
  await still("sorting", "[data-flip]", { text: "Price" });
  await go("/");
  await still("carousel", "[data-slide], [data-slide] svg", { label: "Next cuisine" });
  const m = await page.locator(".mo-magnet").first().boundingBox();
  await page.mouse.move(m.x + m.width - 4, m.y + 10); await page.waitForTimeout(100);
  check(await page.locator(".mo-magnet > span").first().evaluate((el) => getComputedStyle(el).translate === "none"), "the call to action stays put");
  await context.close();
}

check(errors.length === 0, `no console errors ${errors.slice(0, 5).join(" | ")}`);
await browser.close();
