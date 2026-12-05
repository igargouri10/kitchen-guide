"use client";

import IngredientIcon from "@/components/IngredientIcon";
import { useState, useSyncExternalStore } from "react";
import { NumberInput } from "@astryxdesign/core/NumberInput";
import { IconButton } from "@astryxdesign/core/IconButton";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { List, ListItem } from "@astryxdesign/core/List";
import { Card } from "@astryxdesign/core/Card";
import { Token } from "@astryxdesign/core/Token";
import { Heading, Text } from "@astryxdesign/core/Text";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Grid } from "@astryxdesign/core/Grid";
import { Minus, Plus } from "lucide-react";
import StepPlayer from "./StepPlayer";
import CookedPanel from "./CookedPanel";
import type { RecipeDetail } from "@/lib/recipes";
import { displayText, formatQty, type UnitSystem } from "@/lib/units";

const SYSTEMS: Array<{ value: UnitSystem; label: string }> = [
  { value: "as-written", label: "As written" },
  { value: "metric", label: "Metric" },
  { value: "us", label: "US" },
];
const PREF_KEY = "kg.unitSystem";
const PREF_EVENT = "kg-unit-system";

// Unit choice is remembered on this device only (no account needed). Storage may be blocked.
function readPref(): UnitSystem {
  try {
    const saved = localStorage.getItem(PREF_KEY);
    if (SYSTEMS.some((s) => s.value === saved)) return saved as UnitSystem;
  } catch { /* ignore */ }
  return "as-written";
}
function writePref(s: UnitSystem) {
  try { localStorage.setItem(PREF_KEY, s); } catch { /* ignore */ }
  window.dispatchEvent(new Event(PREF_EVENT));
}
function subscribe(onChange: () => void) {
  window.addEventListener(PREF_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(PREF_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

const MIN_SERVINGS = 1;
const MAX_SERVINGS = 24;

/** Servings: type a number, or use − and + (design lesson: inputs allow both). */
function ServingsField({ value, onChange }: { value: number; onChange: (n: number) => void }) {
  const set = (n: number) => onChange(Math.min(MAX_SERVINGS, Math.max(MIN_SERVINGS, Math.round(n))));
  return (
    <VStack gap={1}>
      <Text type="label">Servings</Text>
      <HStack gap={0.5} vAlign="center">
        <IconButton label="One serving fewer" icon={<Minus />} size="sm"
          isDisabled={value <= MIN_SERVINGS} onClick={() => set(value - 1)} />
        <NumberInput label="Servings" isLabelHidden size="sm" isIntegerOnly isWheelEnabled={false}
          min={MIN_SERVINGS} max={MAX_SERVINGS} value={value} onChange={set} width={72} />
        <IconButton label="One serving more" icon={<Plus />} size="sm"
          isDisabled={value >= MAX_SERVINGS} onClick={() => set(value + 1)} />
      </HStack>
    </VStack>
  );
}

const noop = () => () => {};
function readServes(): number | null {
  const n = Number(new URLSearchParams(window.location.search).get("serves"));
  return Number.isInteger(n) && n >= MIN_SERVINGS && n <= MAX_SERVINGS ? n : null;
}

export default function RecipeView({ recipe, allowVideo }: { recipe: RecipeDetail; allowVideo: boolean }) {
  const system = useSyncExternalStore(subscribe, readPref, () => "as-written" as UnitSystem);
  // The weekly plan links here with ?serves=N so the recipe opens scaled for the household.
  const fromUrl = useSyncExternalStore(noop, readServes, () => null);
  const [chosen, setServings] = useState<number | null>(null);
  const servings = chosen ?? fromUrl ?? recipe.servings;

  const scale = servings / recipe.servings;
  const total = (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0);

  return (
    <VStack gap={8}>
      <HStack gap={2} wrap="wrap">
        <Token label={`Prep ${recipe.prep_minutes ?? 0} min`} />
        <Token label={`Cook ${recipe.cook_minutes ?? 0} min`} />
        <Token label={`Total ${total} min`} />
        {recipe.diet_tags.map((t) => <Token key={t} label={t} />)}
        {recipe.allergens.length > 0 && <Token label={`Contains ${recipe.allergens.join(", ")}`} />}
      </HStack>

      <Grid columns={{ minWidth: 340 }} gap={8} align="start">
        <Card padding={6}>
          <VStack gap={4}>
            <Heading level={2}>Ingredients</Heading>
            <HStack gap={6} wrap="wrap" vAlign="end">
              <SegmentedControl label="Units" value={system} onChange={(v: string) => writePref(v as UnitSystem)}>
                {SYSTEMS.map((s) => <SegmentedControlItem key={s.value} value={s.value} label={s.label} />)}
              </SegmentedControl>
              <ServingsField value={servings} onChange={setServings} />
            </HStack>
            <List density="compact">
              {recipe.ingredients.map((i) => (
                <ListItem key={i.name}
                  startContent={<IngredientIcon name={i.name} size="1.5rem" />}
                  label={<Text><Text weight="semibold">{displayText(formatQty(i, system, scale))}</Text> {i.name}</Text>}
                  description={i.note || i.optional
                    ? <Text type="supporting" color="secondary">{[i.note, i.optional ? "optional" : null].filter(Boolean).join(" · ")}</Text>
                    : undefined} />
              ))}
            </List>
            {system === "metric" && (
              <Text type="supporting" color="secondary">Dry ingredients measured by the cup are shown in grams, using typical densities.</Text>
            )}
          </VStack>
        </Card>

        <StepPlayer steps={recipe.steps} recipeTitle={recipe.title} allowVideo={allowVideo} />
      </Grid>
      <CookedPanel slug={recipe.slug} title={recipe.title} />
    </VStack>
  );
}
