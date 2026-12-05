import { Heading, Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Token } from "@astryxdesign/core/Token";
import { List, ListItem } from "@astryxdesign/core/List";
import { getCuisineSections, getPantryRecipes } from "@/lib/recipes";
import { rankRecipes } from "@/lib/pantry";

// Same example the pantry page offers, so the two pages agree.
const EXAMPLE = ["large egg", "yellow onion", "canned crushed tomato", "garlic", "harissa", "red bell pepper", "ground cumin"];
const EXAMPLE_LABELS = ["eggs", "onion", "canned tomatoes", "garlic", "harissa", "bell pepper", "cumin"];
import { regionPrices, searchProducts } from "@/lib/prices";
import StateTileMap from "@/components/StateTileMap";

export const revalidate = 3600;

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

/** One real comparison from today’s data, so the front page shows the idea with a real number. */
async function bananaExample() {
  const [product] = await searchProducts("bananas", 5);
  if (!product) return null;
  const rows = (await regionPrices(product.product_id)).filter((r) => r.region);
  if (rows.length < 2) return null;
  const low = rows[0];
  const high = rows[rows.length - 1];
  if (high.cheapest_price <= low.cheapest_price) return null;
  return { name: product.name, low, high, rows };
}

export default async function Home() {
  const [sections, example, pantryRecipes] = await Promise.all([getCuisineSections(), bananaExample(), getPantryRecipes()]);
  const top = pantryRecipes ? rankRecipes(pantryRecipes, EXAMPLE, { assumeBasics: true, diet: "any" })[0] : undefined;
  const nRecipes = sections?.reduce((n, c) => n + c.recipes.length, 0) ?? 0;

  return (
    <VStack gap={10}>
      <Card variant="gray" padding={10}>
        <Grid columns={{ minWidth: 340 }} gap={10} align="center">
          <VStack gap={4}>
            <Text as="h1" type="display-1">Cook more of what you have. Spend less on what you don’t.</Text>
            <Text type="large" color="secondary">
              Kitchen Guide is a free cooking helper. Tell it what’s already in your kitchen and it
              suggests recipes you can make tonight. Each recipe walks you through one step at a time,
              in cups or grams. And when you do need to shop, it shows where in the U.S. groceries cost less.
            </Text>
            <HStack gap={3} wrap="wrap">
              <Button label="What can I cook?" variant="primary" size="lg" href="/pantry" />
              <Button label="Browse recipes" size="lg" href="/recipes" />
            </HStack>
          </VStack>
          {example && (
            <VStack gap={2}>
              <StateTileMap productName={example.name}
                prices={example.rows.map((r) => ({ state: r.region!, price: r.cheapest_price, label: usd.format(r.cheapest_price) }))} />
              <Text type="supporting" color="secondary">
                Latest price of {example.name} in each state we track. Darker means cheaper.
              </Text>
            </VStack>
          )}
        </Grid>
      </Card>

      <Grid columns={{ minWidth: 280 }} gap={6}>
        <Card padding={6}>
          <VStack gap={3}>
            <Heading level={2}>Cook from what you have</Heading>
            <Text color="secondary">
              Type a few ingredients. Recipes you can finish come first; the rest tell you exactly what’s missing.
            </Text>
            <HStack gap={1} wrap="wrap">
              {EXAMPLE_LABELS.map((t) => <Token key={t} label={t} size="sm" />)}
            </HStack>
            {top && (
              <Text type="supporting">
                Best match: {top.recipe.title}.{" "}
                {top.missing.length === 0 ? "You have everything." : `Still need ${top.missing.length}: ${top.missing.join(", ")}.`}
              </Text>
            )}
            <Button label="Try it" href="/pantry" />
          </VStack>
        </Card>

        <Card padding={6}>
          <VStack gap={3}>
            <Heading level={2}>{nRecipes || 50} recipes, 5 cuisines</Heading>
            <Text color="secondary">
              Italian, Mexican, Indian, Tunisian and American home cooking. Follow along one step at a
              time, with timers and read-aloud, and switch between cups and grams.
            </Text>
            <HStack gap={1} wrap="wrap">
              {(sections ?? []).map((c) => <Token key={c.slug} label={c.name} size="sm" href={`/recipes#${c.slug}`} />)}
            </HStack>
            <Button label="See recipes" href="/recipes" />
          </VStack>
        </Card>

        <Card padding={6}>
          <VStack gap={3}>
            <Heading level={2}>Where is it cheapest?</Heading>
            <Text color="secondary">
              Shelf prices are collected every day from Kroger-family stores across the country and compared state by state.
            </Text>
            {example ? (
              <Text type="supporting">
                Latest check, {example.name}: {usd.format(example.low.cheapest_price)} in {example.low.region},{" "}
                {usd.format(example.high.cheapest_price)} in {example.high.region}.
              </Text>
            ) : (
              <Text type="supporting">Search bananas, eggs, rice and thousands more.</Text>
            )}
            <Button label="Compare prices" href="/prices" />
          </VStack>
        </Card>
      </Grid>

      <VStack gap={4}>
        <Heading level={2}>How it works</Heading>
        <List hasDividers>
          <ListItem label="Prices"
            description={<Text type="supporting" color="secondary">Every day, a scheduled job asks the official Kroger API for the prices of about 60 kinds of everyday groceries at about 20 stores. Prices that look like mistakes, such as ten times the usual amount, are set aside automatically before anything is shown.</Text>} />
          <ListItem label="Recipes"
            description={<Text type="supporting" color="secondary">The 50 recipes were written for this site. Every amount is stored once in grams or millilitres, then shown in the units you pick.</Text>} />
          <ListItem label="Your pantry"
            description={<Text type="supporting" color="secondary">What you type stays in your browser. There are no accounts and no tracking.</Text>} />
        </List>
        <Text type="supporting" color="secondary">
          Built by Ismail Gargouri as a portfolio project: a daily data pipeline (Python, dbt, PostgreSQL
          with automatic data-quality checks) behind a Next.js site.
        </Text>
      </VStack>
    </VStack>
  );
}
