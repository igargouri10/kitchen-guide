import { Heading, Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { List, ListItem } from "@astryxdesign/core/List";
import CuisineShowcase, { type ShowcaseDish } from "@/components/CuisineShowcase";
import StateTileMap from "@/components/StateTileMap";
import { regionPrices, searchProducts } from "@/lib/prices";
import { GROCERY, getPlanRecipes, getPriceTable } from "@/lib/planData";
import { mealCost } from "@/lib/plan";
import { CUISINE_TONES } from "@/lib/cuisineTone";
import { BASICS } from "@/lib/pantry";

export const revalidate = 3600;

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

// One signature dish per cuisine, with a line written for the front page.
const SIGNATURES: Array<{ cuisine: keyof typeof CUISINE_TONES; slug: string; tagline: string }> = [
  { cuisine: "tunisian", slug: "shakshuka", tagline: "Eggs in a red-hot pan." },
  { cuisine: "italian", slug: "spaghetti-carbonara", tagline: "Five things. Thirty minutes." },
  { cuisine: "mexican", slug: "chicken-tinga-tacos", tagline: "Smoky, saucy, Tuesday-proof." },
  { cuisine: "indian", slug: "butter-chicken", tagline: "Comfort in every spoon." },
  { cuisine: "american", slug: "beef-and-bean-chili", tagline: "Better the next day." },
];

// Ohio has every item we track, so it is the reference for front-page prices.
const REFERENCE_STATE = "OH";

/** One real comparison from today’s data, so the front page shows the idea with a real number. */
async function bananaExample() {
  const [product] = await searchProducts("bananas", 5);
  if (!product) return null;
  const rows = (await regionPrices(product.product_id)).filter((r) => r.region);
  if (rows.length < 2) return null;
  return { name: product.name, rows };
}

const STEPS: Array<[string, string, string]> = [
  ["01", "Tell us about you", "ZIP code, how many people, which nights, your budget, mood and diet."],
  ["02", "Get your week", "Dinners that fit, each with its cost. Swap any night with one tap."],
  ["03", "Shop one list", "Every ingredient grouped by aisle, with pack sizes and prices. Tick as you go."],
];

export default async function Home() {
  const [recipes, table, example] = await Promise.all([getPlanRecipes(), getPriceTable(), bananaExample()]);
  const bySlug = new Map((recipes ?? []).map((r) => [r.slug, r]));

  const dishes: ShowcaseDish[] = SIGNATURES.flatMap((s) => {
    const r = bySlug.get(s.slug);
    if (!r) return [];
    const tone = CUISINE_TONES[s.cuisine];
    const c = mealCost({ recipe: r, scale: 1 / r.servings }, REFERENCE_STATE, table, GROCERY);
    return [{
      cuisine: tone.name, word: tone.word, bg: tone.bg, ink: tone.ink, slug: r.slug, title: r.title,
      tagline: s.tagline, minutes: r.minutes, servings: r.servings,
      // Only quote a price when most of the dish could be priced.
      perServing: c.total > 0 && c.priced / c.total >= 0.6 ? c.cost : null,
      ingredients: r.ingredients.filter((i) => !i.optional && !BASICS.has(i.name)).map((i) => i.name),
    }];
  });

  return (
    <VStack gap={10}>
      {dishes.length > 0 && <CuisineShowcase dishes={dishes} />}

      <VStack gap={6}>
        <VStack gap={3}>
          <Text type="label" color="accent">Plan your week</Text>
          <Text as="h1" type="display-1">A week of dinners. One shopping list. Real prices.</Text>
          <Text type="large" color="secondary">
            Kitchen Guide is a free cooking helper. Answer a few quick questions and it picks dinners
            for your budget, then prices one shopping list at real store shelf prices near you.
          </Text>
        </VStack>
        <Grid columns={{ minWidth: 240 }} gap={4}>
          {STEPS.map(([n, t, d]) => (
            <Card key={n} padding={6}>
              <VStack gap={2}>
                <Heading level={3} color="accent">{n}</Heading>
                <Heading level={3}>{t}</Heading>
                <Text color="secondary">{d}</Text>
              </VStack>
            </Card>
          ))}
        </Grid>
        <HStack gap={3} wrap="wrap">
          <Button label="Plan my week" variant="primary" size="lg" href="/plan/setup" />
          <Button label="Cook from what I have" size="lg" href="/pantry" />
        </HStack>
      </VStack>

      {example && (
        <Card padding={8}>
          <Grid columns={{ minWidth: 320 }} gap={8} align="center">
            <VStack gap={3}>
              <Text type="label" color="accent">Where it’s cheapest</Text>
              <Heading level={2}>Real stores. Checked every morning.</Heading>
              <Text color="secondary">
                A daily job collects shelf prices from about 20 Kroger-family stores in 17 states, and sets aside
                anything that looks like a mistake. Here is {example.name} today: darker means cheaper.
              </Text>
              <HStack gap={3}><Button label="Compare prices" href="/prices" /></HStack>
            </VStack>
            <StateTileMap productName={example.name}
              prices={example.rows.map((r) => ({ state: r.region!, price: r.cheapest_price, label: usd.format(r.cheapest_price) }))} />
          </Grid>
        </Card>
      )}

      <VStack gap={4}>
        <Heading level={2}>How it works</Heading>
        <List hasDividers>
          <ListItem label="Prices"
            description={<Text type="supporting" color="secondary">Every day, a scheduled job asks the official Kroger API for the prices of everyday groceries at about 20 stores. Prices that look like mistakes, such as ten times the usual amount, are set aside before anything is shown.</Text>} />
          <ListItem label="Recipes"
            description={<Text type="supporting" color="secondary">The 50 recipes were written for this site. Every amount is stored once in grams or millilitres, then shown in the units you pick, scaled to your household.</Text>} />
          <ListItem label="Your data"
            description={<Text type="supporting" color="secondary">Your answers, plan, pantry and notes stay in your browser. There are no accounts and no tracking.</Text>} />
        </List>
        <Text type="supporting" color="secondary">
          Built by Ismail Gargouri as a portfolio project: a daily data pipeline (Python, dbt, PostgreSQL
          with automatic data-quality checks) behind a Next.js site.
        </Text>
      </VStack>
    </VStack>
  );
}
