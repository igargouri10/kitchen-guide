// A stand-in for the Supabase REST API, for checks that need recipe pages without a database.
// Recipes come from content/; prices are made up, the same on every run. Never use it for the site.
// Usage: MOCK_DB_PORT=54999 node scripts/mock-db.mjs
//        NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54999 NEXT_PUBLIC_SUPABASE_ANON_KEY=mock npm run build
import { createServer } from "node:http";
import { readdirSync, readFileSync } from "node:fs";

const root = new URL("../content/", import.meta.url);
const read = (p) => readFileSync(new URL(p, root), "utf8");
// Same factors as TO_BASE in pipeline/load_recipes.py.
const TO_BASE = {
  g: ["g", 1], kg: ["g", 1000], oz: ["g", 28.3495], lb: ["g", 453.592], ml: ["ml", 1], l: ["ml", 1000],
  tsp: ["ml", 4.92892], tbsp: ["ml", 14.7868], cup: ["ml", 236.588], pinch: ["ml", 0.308],
};
const density = Object.fromEntries(read("ingredients.csv").split("\n").filter((l) => l && !l.startsWith("#")).slice(1)
  .map((l) => l.split(",")).map(([name, d, liquid]) => [name, { density_g_per_ml: d ? Number(d) : null, is_liquid: liquid === "true" }]));

const recipes = readdirSync(new URL("recipes/", root)).flatMap((c) => readdirSync(new URL(`recipes/${c}/`, root))
  .filter((f) => f.endsWith(".json")).map((f) => JSON.parse(read(`recipes/${c}/${f}`))));
const cuisineName = (slug) => slug[0].toUpperCase() + slug.slice(1);
const detail = (r) => ({
  slug: r.slug, title: r.title, description: r.description, servings: r.servings, prep_minutes: r.prep_minutes,
  cook_minutes: r.cook_minutes, diet_tags: r.diet_tags, allergens: r.allergens, yt_video_id: null,
  cuisine: { slug: r.cuisine, name: cuisineName(r.cuisine) },
  ingredients: r.ingredients.map((i) => {
    const [base_unit, factor] = TO_BASE[i.unit] ?? ["each", 1];
    return { name: i.name, qty_base: i.amount * factor, base_unit, display_unit: i.unit, density_g_per_ml: null, is_liquid: false,
      ...density[i.name], note: i.note, optional: i.optional };
  }),
  steps: r.steps.map((s, n) => ({ photo_url: null, photo_alt: null, yt_video_id: null, yt_start_s: null, timer_minutes: null, ...s, step_no: s.step_no ?? n + 1 })),
});
const prices = (id) => ["OH", "TX", "GA"].map((region, i) => {
  const price = 1 + (parseInt(id.slice(0, 4), 16) % 500) / 100 + i * 0.2;
  return { region, chain: "Kroger", banner: "Kroger", city: "Test City", cheapest_price: price, region_median_price: price, is_promo: false,
    n_stores: 1, observed_date: "2026-01-01", unit_price_per_base: price / 500, base_unit: "g" };
});

const server = createServer(async (req, res) => {
  let body = "";
  for await (const c of req) body += c;
  const { pathname } = new URL(req.url, "http://x");
  const arg = body ? JSON.parse(body) : {};
  const send = (data) => { res.writeHead(200, { "content-type": "application/json" }); res.end(JSON.stringify(data)); };
  if (pathname === "/rest/v1/recipes") return send(recipes.map((r) => ({ slug: r.slug })));
  if (pathname === "/rest/v1/cuisines") {
    return send([...new Set(recipes.map((r) => r.cuisine))].map((slug) => ({ slug, name: cuisineName(slug), recipes: recipes.filter((r) => r.cuisine === slug).map(detail) })));
  }
  if (pathname === "/rest/v1/rpc/recipe_detail") { const r = recipes.find((x) => x.slug === arg.p_slug); return send(r ? detail(r) : null); }
  if (pathname === "/rest/v1/rpc/cheapest_by_region") return send(prices(arg.p_product_id));
  res.writeHead(404).end("{}");
});
const port = Number(process.env.MOCK_DB_PORT ?? 54999);
server.listen(port, "127.0.0.1", () => console.log(`mock database on http://127.0.0.1:${port}`));
