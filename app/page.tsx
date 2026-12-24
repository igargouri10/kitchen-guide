import { Heading, Text } from "@astryxdesign/core/Text";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { List, ListItem } from "@astryxdesign/core/List";
import Magnetic from "@/components/motion/Magnetic";
import CuisineShowcase, { type ShowcaseDish } from "@/components/CuisineShowcase";
import { GROCERY, getPlanRecipes, getPriceTable } from "@/lib/planData";
import { mealCost } from "@/lib/plan";
import { CUISINE_TONES } from "@/lib/cuisineTone";
import { BASICS } from "@/lib/pantry";

export const revalidate = 3600;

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

const STEPS: Array<[string, string, string]> = [
  ["01", "Tell us about you", "ZIP code, how many people, which nights, your budget, mood and diet."],
  ["02", "Get your week", "Dinners that fit, each with its cost. Swap any night with one tap."],
  ["03", "Shop one list", "Every ingredient grouped by aisle, with pack sizes and prices. Tick as you go."],
];

export default async function Home() {
  const [recipes, table] = await Promise.all([getPlanRecipes(), getPriceTable()]);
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
          <Magnetic><Button label="Plan my week" variant="primary" size="lg" href="/plan/setup" /></Magnetic>
          <Button label="Cook from what I have" size="lg" href="/pantry" />
        </HStack>
      </VStack>

      <Card padding={8}>
        <VStack gap={3}>
          <Text type="label" color="accent">Prices near you</Text>
          <Heading level={2}>Same eggs. Different price down the street.</Heading>
          <Text color="secondary">
            Enter your ZIP code and compare what the supermarkets near you charge for any item today.
            In Phoenix, one dozen-and-a-half of the same store-brand eggs ranged from $2.65 to $3.39 between two Fry’s stores.
          </Text>
          <HStack gap={3}><Button label="Compare prices near me" href="/prices" /></HStack>
        </VStack>
      </Card>

      <VStack gap={4}>
        <Heading level={2}>How it works</Heading>
        <List hasDividers>
          <ListItem label="Prices"
            description={<Text type="supporting" color="secondary">Every day, a scheduled job asks the official Kroger API for the prices of everyday groceries at about 20 stores. That daily data prices the weekly plan. The price comparison asks the same API live for the stores near your ZIP code.</Text>} />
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
