"use client";

import { useMemo } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { Badge } from "@astryxdesign/core/Badge";
import { Link } from "@astryxdesign/core/Link";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading, Text } from "@astryxdesign/core/Text";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { CheckCircle2, Clock, RefreshCw, ShoppingBasket, Shuffle, SlidersHorizontal, Users } from "lucide-react";
import {
  DAYS, MOODS, buildGroceryList, generatePlan, listTotal, mealCost, money, recipeMoods, scaleFor, swapMeal,
  type GroceryMap, type PlanRecipe, type PriceTable,
} from "@/lib/plan";
import { useStorePrices } from "@/lib/useStorePrices";
import { useCooked, useGroceries, usePantry, usePlan } from "@/lib/planStore";
import { cuisineTone } from "@/lib/cuisineTone";

interface Props { recipes: PlanRecipe[]; table: PriceTable; map: GroceryMap }

const MOOD_LABEL = Object.fromEntries(MOODS.map((m) => [m.value, m.label]));

export default function PlanView({ recipes, table: baseTable, map }: Props) {
  const [plan, setPlan] = usePlan();
  const { table, status: shelf } = useStorePrices(plan?.prefs.store, plan?.prefs.state ?? "", baseTable, map);
  const [pantry] = usePantry();
  const [groceries, setGroceries] = useGroceries();
  const [cooked] = useCooked();
  const bySlug = useMemo(() => new Map(recipes.map((r) => [r.slug, r])), [recipes]);
  const have = useMemo(() => new Set(pantry), [pantry]);

  const meals = useMemo(() => (plan?.slugs ?? [])
    .map((s) => bySlug.get(s))
    .filter((r): r is PlanRecipe => !!r)
    .map((recipe) => ({ recipe, scale: scaleFor(recipe, plan!.prefs.people) })), [plan, bySlug]);
  const list = useMemo(() => plan ? buildGroceryList(meals, plan.prefs.state, table, map, have) : [], [plan, meals, table, map, have]);

  if (!plan) {
    return (
      <Card padding={10}>
        <EmptyState headingLevel={2} title="Plan a week of dinners in two minutes"
          description="Answer a few quick questions: where you shop, who you cook for, your budget and what you like. We’ll pick the dinners and price one shopping list at real store prices."
          actions={<Button label="Plan my week" variant="primary" size="lg" href="/plan/setup" />} />
      </Card>
    );
  }

  const { prefs } = plan;
  const ctx = { recipes, table, map, have };
  const total = listTotal(list);
  const toBuy = list.filter((i) => i.status === "buy" || i.status === "untracked");
  const bought = toBuy.filter((i) => groceries.checked.includes(i.name)).length;
  const untracked = list.filter((i) => i.status === "untracked").length;
  const estimates = list.filter((i) => i.status === "buy" && i.isEstimate).length;
  const over = total > prefs.budget;

  const rebuild = () => {
    const seed = (plan.seed * 48271) % 2147483647 || 7;
    const next = generatePlan(prefs, ctx, seed);
    setPlan({ ...plan, slugs: next.slugs, seed, swaps: next.slugs.map(() => 0) });
    setGroceries({ ...groceries, checked: [] });
  };
  const swap = (day: number) => {
    const swaps = [...plan.swaps];
    swaps[day] = (swaps[day] ?? 0) + 1;
    setPlan({ ...plan, slugs: swapMeal(prefs, ctx, plan.slugs, day, swaps[day] - 1), swaps });
  };

  return (
    <VStack gap={8}>
      <HStack gap={4} wrap="wrap" vAlign="end">
        <VStack gap={2}>
          <Text type="label" color="accent">Your week</Text>
          <Heading level={1}>{meals.length} dinners for {prefs.people} {prefs.people === 1 ? "person" : "people"}</Heading>
          <Text color="secondary">{pricedAt(prefs, shelf)}</Text>
        </VStack>
        <HStack gap={2} wrap="wrap">
          <Button label="Rebuild plan" icon={<RefreshCw size={16} />} variant="secondary" onClick={rebuild} />
          <Button label="Edit answers" icon={<SlidersHorizontal size={16} />} variant="ghost" href="/plan/setup" />
        </HStack>
      </HStack>

      <Grid columns={{ minWidth: 300 }} gap={4}>
        <Card padding={6}>
          <VStack gap={3}>
            <Text type="label">Estimated shopping cost</Text>
            <HStack gap={2} vAlign="end">
              <Text type="display-2">{money(total)}</Text>
              <Text color="secondary">of {money(prefs.budget)} budget</Text>
            </HStack>
            <ProgressBar label="Share of budget" isLabelHidden value={Math.min(total, prefs.budget)} max={prefs.budget} />
            <Text type="supporting" color="secondary">
              {over ? "Over budget: try Rebuild, a smaller list of nights, or “Budget friendly”. " : ""}
              Whole packs, so leftovers carry over.
              {untracked > 0 && ` ${untracked} ${untracked === 1 ? "item isn’t" : "items aren’t"} tracked yet and ${untracked === 1 ? "isn’t" : "aren’t"} counted.`}
              {estimates > 0 && ` ${estimates} use typical prices from other states.`}
            </Text>
          </VStack>
        </Card>
        <ClickableCard label="Open your shopping list" href="/plan/groceries" padding={6}>
          <VStack gap={3}>
            <HStack gap={2} vAlign="center"><ShoppingBasket aria-hidden size={20} /><Text type="label">Shopping list</Text></HStack>
            <Text type="display-2">{bought}/{toBuy.length}</Text>
            <ProgressBar label="Items bought" isLabelHidden value={bought} max={Math.max(toBuy.length, 1)} />
            <Text type="supporting" color="secondary">items bought · grouped by aisle · tap to open</Text>
          </VStack>
        </ClickableCard>
      </Grid>

      <VStack gap={4}>
        <Heading level={2}>This week’s dinners</Heading>
        {meals.length === 0 && <Text>No recipes fit those answers. Try another diet or turn the oven on.</Text>}
        <Grid columns={{ minWidth: 300 }} gap={4}>
          {meals.map((m, n) => {
            const r = m.recipe;
            const c = mealCost(m, prefs.state, table, map);
            const moods = recipeMoods(r).filter((x) => prefs.moods.includes(x));
            const tone = cuisineTone(r.cuisine);
            const isCooked = !!cooked[r.slug]?.cookedAt;
            return (
              <Card key={`${n}-${r.slug}`} padding={0}>
                <VStack gap={0}>
                  <VStack gap={1} style={{ background: tone.bg, color: tone.ink, padding: "var(--spacing-5) var(--spacing-6)", borderStartStartRadius: "inherit", borderStartEndRadius: "inherit" }}>
                    <Text type="label" color="inherit">{DAYS[prefs.days[n]]} · {r.cuisine}</Text>
                    <Text type="display-3" color="inherit">{r.title}</Text>
                  </VStack>
                  <VStack gap={3} style={{ padding: "var(--spacing-5) var(--spacing-6)" }}>
                    <HStack gap={4} wrap="wrap">
                      <HStack gap={1} vAlign="center"><Clock aria-hidden size={16} /><Text type="supporting">{r.minutes} min</Text></HStack>
                      <HStack gap={1} vAlign="center"><Users aria-hidden size={16} /><Text type="supporting">Serves {prefs.people}</Text></HStack>
                      <Text type="supporting" weight="semibold">≈ {money(c.cost)}</Text>
                    </HStack>
                    <HStack gap={2} wrap="wrap">
                      {moods.map((x) => <Badge key={x} label={MOOD_LABEL[x]} variant="green" />)}
                      {isCooked && <Badge label="Cooked" variant="success" icon={<CheckCircle2 size={12} />} />}
                    </HStack>
                    <Text type="supporting" color="secondary">
                      Ingredient cost for {prefs.people}, {c.priced} of {c.total} ingredients priced.
                    </Text>
                    <HStack gap={2} wrap="wrap">
                      <Button label="Cook this" variant="primary" size="sm" href={`/recipes/${r.slug}?serves=${prefs.people}`} />
                      <Button label={`Swap ${DAYS[prefs.days[n]]}’s dinner`} icon={<Shuffle size={14} />} variant="secondary" size="sm" onClick={() => swap(n)}>Swap</Button>
                    </HStack>
                  </VStack>
                </VStack>
              </Card>
            );
          })}
        </Grid>
      </VStack>

      <Text type="supporting" color="secondary">
        Your answers, plan and list stay in this browser. Prefer to choose yourself? <Link href="/recipes">Browse all recipes</Link>.
      </Text>
    </VStack>
  );
}

/** Where the prices on this page come from, in words. */
export function pricedAt(prefs: { state: string; zip: string; store?: { banner: string; name: string } }, shelf: string): string {
  if (prefs.store && shelf === "ready") return `Priced at ${prefs.store.banner} ${prefs.store.name}, with today’s shelf prices.`;
  if (prefs.store && shelf === "loading") return `Getting today’s prices at ${prefs.store.banner} ${prefs.store.name}…`;
  return `Priced at Kroger-family stores in ${prefs.state} (ZIP ${prefs.zip}), with this morning’s prices.`;
}

