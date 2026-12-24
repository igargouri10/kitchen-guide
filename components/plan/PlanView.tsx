"use client";

import { useMemo, useRef, useState } from "react";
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
  DAYS, MOODS, buildGroceryList, generatePlan, listTotal, mealCost, money, needLabel, recipeMoods, reorderWeek, scaleFor, swapMeal,
  type GroceryMap, type PlanRecipe, type PriceTable,
} from "@/lib/plan";
import { useStorePrices } from "@/lib/useStorePrices";
import { useCooked, useGroceries, usePantry, usePlan } from "@/lib/planStore";
import { cuisineTone } from "@/lib/cuisineTone";
import { moveItem, uniqueKeys } from "@/lib/motion";
import Counter from "@/components/motion/Counter";
import Expand from "@/components/motion/Expand";
import Flip from "@/components/motion/Flip";
import Magnetic from "@/components/motion/Magnetic";
import MoveControl from "@/components/motion/MoveControl";
import { useLatest, useUndo } from "@/components/motion/useUndo";
import { useReorder } from "@/components/motion/useReorder";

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

  // `at` is the dinner's place in the saved week.
  const meals = useMemo(() => (plan?.slugs ?? []).flatMap((s, at) => {
    const recipe = bySlug.get(s);
    return recipe ? [{ recipe, at, scale: scaleFor(recipe, plan!.prefs.people) }] : [];
  }), [plan, bySlug]);
  const list = useMemo(() => plan ? buildGroceryList(meals, plan.prefs.state, table, map, have) : [], [plan, meals, table, map, have]);

  const latest = useLatest(plan);
  const latestGroceries = useLatest(groceries);
  const undo = useUndo();
  const grid = useRef<HTMLDivElement>(null);
  const [open, setOpen] = useState<string[]>([]);
  const keys = useMemo(() => uniqueKeys(meals.map((m) => m.recipe.slug)), [meals]);
  /** Puts the dinners back as they were, and leaves everything else as it is by now. */
  const restoreWeek = (was: { slugs: string[]; swaps: number[]; seed: number }) => {
    if (latest.current) setPlan({ ...latest.current, slugs: was.slugs, swaps: was.swaps, seed: was.seed });
  };
  const reorder = useReorder({
    root: grid, ids: keys, arrange: moveItem,
    onMove: (id, order) => {
      if (!plan) return;
      const meal = meals[keys.indexOf(id)];
      setPlan(reorderWeek(plan, order.map((k) => meals[keys.indexOf(k)].at)));
      undo(`${meal.recipe.title} moved to ${DAYS[plan.prefs.days[order.indexOf(id)]]}.`, () => restoreWeek(plan));
    },
  });

  if (!plan) {
    return (
      <Card padding={10}>
        <EmptyState headingLevel={2} title="Plan a week of dinners in two minutes"
          description="Answer a few quick questions: where you shop, who you cook for, your budget and what you like. We’ll pick the dinners and price one shopping list at real store prices."
          actions={<Magnetic><Button label="Plan my week" variant="primary" size="lg" href="/plan/setup" /></Magnetic>} />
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
    undo("New dinners for the week.", () => {
      restoreWeek(plan);
      setGroceries({ ...latestGroceries.current, checked: groceries.checked });
    });
  };
  const swap = (day: number) => {
    const swaps = [...plan.swaps];
    swaps[day] = (swaps[day] ?? 0) + 1;
    setPlan({ ...plan, slugs: swapMeal(prefs, ctx, plan.slugs, day, swaps[day] - 1), swaps });
    undo(`${bySlug.get(plan.slugs[day])?.title} swapped.`, () => restoreWeek(plan));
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
              <Text type="display-2"><Counter value={total} format={money} isCountedIn /></Text>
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
            <Text type="display-2"><Counter value={bought} isCountedIn />/<Counter value={toBuy.length} isCountedIn /></Text>
            <ProgressBar label="Items bought" isLabelHidden value={bought} max={Math.max(toBuy.length, 1)} />
            <Text type="supporting" color="secondary">items bought · grouped by aisle · tap to open</Text>
          </VStack>
        </ClickableCard>
      </Grid>

      <VStack gap={4}>
        <Heading level={2}>This week’s dinners</Heading>
        {meals.length === 0 && <Text>No recipes fit those answers. Try another diet or turn the oven on.</Text>}
        {meals.length > 1 && <Text type="supporting" color="secondary">Drag a dinner by its handle to another night, or use the arrow keys on the handle.</Text>}
        <Grid columns={{ minWidth: 300 }} gap={4} ref={grid} className="mo-list">
          <Flip root={grid} token={reorder.order.join()} held={reorder.held} />
          {reorder.order.map((key, n) => {
            const m = meals[keys.indexOf(key)];
            if (!m) return null;
            const r = m.recipe;
            const isOpen = open.includes(key);
            const c = mealCost(m, prefs.state, table, map);
            const moods = recipeMoods(r).filter((x) => prefs.moods.includes(x));
            const tone = cuisineTone(r.cuisine);
            const isCooked = !!cooked[r.slug]?.cookedAt;
            return (
              <Card key={key} data-flip={key} data-dragging={reorder.dragging === key ? "true" : undefined} className="mo-drag" padding={0}>
                <VStack gap={0}>
                  <VStack gap={1} style={{ background: tone.bg, color: tone.ink, padding: "var(--spacing-5) var(--spacing-6)", borderStartStartRadius: "inherit", borderStartEndRadius: "inherit" }}>
                    <HStack gap={2} hAlign="between" vAlign="center">
                      <Text type="label" color="inherit">{DAYS[prefs.days[n]]} · {r.cuisine}</Text>
                      {meals.length > 1 && <MoveControl id={key} name={r.title} reorder={reorder} isFirst={n === 0} isLast={n === meals.length - 1} />}
                    </HStack>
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
                      <Button label={`Swap ${DAYS[prefs.days[n]]}’s dinner`} icon={<Shuffle size={14} />} variant="secondary" size="sm" onClick={() => swap(m.at)}>Swap</Button>
                      <Button label={`Ingredients for ${r.title}`} variant="ghost" size="sm" aria-expanded={isOpen} aria-controls={`needs-${key}`}
                        icon={<svg className="mo-plus" viewBox="0 0 24 24" width={14} height={14} fill="none" stroke="currentColor" strokeWidth={2.5} strokeLinecap="round" aria-hidden><path d="M5 12h14" /><path d="M12 5v14" /></svg>}
                        onClick={() => setOpen(isOpen ? open.filter((x) => x !== key) : [...open, key])}>Ingredients</Button>
                    </HStack>
                    <Expand id={`needs-${key}`} isOpen={isOpen}>
                      <VStack gap={1} role="list" aria-label={`Ingredients for ${r.title}, for ${prefs.people}`}>
                        {r.ingredients.map((x, k) => (
                          <HStack key={`${k}-${x.name}`} role="listitem" gap={3} hAlign="between">
                            <Text type="supporting">{x.name}{x.optional ? " (optional)" : ""}</Text>
                            <Text type="supporting" color="secondary">{needLabel({ [x.base_unit]: x.qty_base * m.scale })}</Text>
                          </HStack>
                        ))}
                      </VStack>
                    </Expand>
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

