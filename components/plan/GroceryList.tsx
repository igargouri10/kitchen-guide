"use client";

import { useMemo, useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { CheckboxInput } from "@astryxdesign/core/CheckboxInput";
import { TextInput } from "@astryxdesign/core/TextInput";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { EmptyState } from "@astryxdesign/core/EmptyState";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Heading, Text } from "@astryxdesign/core/Text";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { ArrowLeft, Copy, Plus, X } from "lucide-react";
import Counter from "@/components/motion/Counter";
import Flip from "@/components/motion/Flip";
import { useLatest, useUndo } from "@/components/motion/useUndo";
import { insertAt } from "@/lib/motion";
import {
  AISLES, GROCERY_SORTS, buildGroceryList, listTotal, money, needLabel, packLabel, scaleFor, sortGroceries,
  type GroceryItem, type GroceryMap, type GrocerySort, type PlanRecipe, type PriceTable,
} from "@/lib/plan";
import { useStorePrices } from "@/lib/useStorePrices";
import { pricedAt } from "./PlanView";
import IngredientIcon from "@/components/IngredientIcon";
import { useGroceries, useGrocerySort, usePantry, usePlan } from "@/lib/planStore";

interface Props { recipes: PlanRecipe[]; table: PriceTable; map: GroceryMap }

function itemLine(i: GroceryItem): string {
  if (i.status === "buy" && i.packs && i.packQty && i.packBase) {
    const size = i.packBase === "each" && Math.round(i.packQty) === 1 ? "" : ` × ${packLabel(i.packQty, i.packBase)}`;
    return `Buy ${i.packs}${size} · ${money(i.cost ?? 0)}${i.isEstimate ? " (typical price)" : ""}`;
  }
  if (i.status === "untracked") return "Price not tracked yet";
  return "";
}

export default function GroceryList({ recipes, table: baseTable, map }: Props) {
  const [plan] = usePlan();
  const { table, status: shelf } = useStorePrices(plan?.prefs.store, plan?.prefs.state ?? "", baseTable, map);
  const [pantry] = usePantry();
  const [g, setG] = useGroceries();
  const latest = useLatest(g);
  const undo = useUndo();
  const [sort, setSort] = useGrocerySort();
  const rows = useRef<HTMLDivElement>(null);
  const [newItem, setNewItem] = useState("");
  const [copied, setCopied] = useState(false);
  const bySlug = useMemo(() => new Map(recipes.map((r) => [r.slug, r])), [recipes]);

  const list = useMemo(() => {
    if (!plan) return [];
    const meals = plan.slugs.map((s) => bySlug.get(s)).filter((r): r is PlanRecipe => !!r)
      .map((recipe) => ({ recipe, scale: scaleFor(recipe, plan.prefs.people) }));
    return buildGroceryList(meals, plan.prefs.state, table, map, new Set(pantry));
  }, [plan, bySlug, table, map, pantry]);

  if (!plan) {
    return (
      <Card padding={10}>
        <EmptyState headingLevel={1} title="No shopping list yet"
          description="Plan your week first, and we’ll put every ingredient on one list, grouped by aisle."
          actions={<Button label="Plan my week" variant="primary" href="/plan/setup" />} />
      </Card>
    );
  }

  const toBuy = list.filter((i) => i.status === "buy" || i.status === "untracked");
  const ticks = [...toBuy.map((i) => i.name), ...g.extra];
  const done = ticks.filter((n) => g.checked.includes(n)).length;
  const toggle = (name: string, on: boolean) =>
    setG({ ...g, checked: on ? [...g.checked, name] : g.checked.filter((x) => x !== name) });
  const add = () => {
    const v = newItem.trim();
    if (!v || g.extra.includes(v)) return;
    setG({ ...g, extra: [...g.extra, v] });
    setNewItem("");
  };
  const removeExtra = (name: string) => {
    const at = g.extra.indexOf(name);
    const wasTicked = g.checked.includes(name);
    setG({ checked: g.checked.filter((x) => x !== name), extra: g.extra.filter((x) => x !== name) });
    // The pressed button goes away with its row: keep the keyboard in this list.
    const others = [...(rows.current?.querySelectorAll<HTMLElement>("[data-remove]") ?? [])].filter((b) => b.dataset.remove !== name);
    (others[Math.min(at, others.length - 1)] ?? rows.current?.querySelector<HTMLElement>("#extras"))?.focus();
    undo(`Removed ${name}.`, () => {
      const now = latest.current;
      if (now.extra.includes(name)) return;
      setG({ checked: wasTicked ? [...now.checked, name] : now.checked, extra: insertAt(now.extra, at, name) });
    });
  };

  const copy = async () => {
    const lines: string[] = [`Shopping list (${plan.prefs.people} people, ${plan.slugs.length} dinners)`];
    for (const a of AISLES) {
      const items = toBuy.filter((i) => i.aisle === a.value);
      if (items.length === 0) continue;
      lines.push("", a.label.toUpperCase());
      for (const i of items) lines.push(`${g.checked.includes(i.name) ? "[x]" : "[ ]"} ${i.name}: ${needLabel(i.need)}`);
    }
    if (g.extra.length) lines.push("", "EXTRAS", ...g.extra.map((e) => `${g.checked.includes(e) ? "[x]" : "[ ]"} ${e}`));
    try { await navigator.clipboard.writeText(lines.join("\n")); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
  };

  const staples = list.filter((i) => i.status === "staple");
  const have = list.filter((i) => i.status === "have");

  const aisles = AISLES.map((a) => ({ ...a, items: sortGroceries(toBuy.filter((i) => i.aisle === a.value), sort, g.checked) }));

  return (
    <VStack gap={6} ref={rows} className="mo-list">
      <Flip root={rows} token={JSON.stringify([aisles.map((a) => a.items.map((i) => i.name)), g.extra])} />
      <Button label="Back to your week" icon={<ArrowLeft size={16} />} variant="ghost" href="/plan" />
      <HStack gap={4} wrap="wrap" vAlign="end">
        <VStack gap={2}>
          <Text type="label" color="accent">This week</Text>
          <Heading level={1}>Shopping list</Heading>
          <Text color="secondary"><Counter value={done} /> of {ticks.length} done · about <Counter value={listTotal(list)} format={money} /> · {pricedAt(plan.prefs, shelf)}</Text>
        </VStack>
        <Button label={copied ? "Copied" : "Copy list"} icon={<Copy size={16} />} variant="secondary" onClick={copy} />
      </HStack>
      <ProgressBar label="Items done" isLabelHidden value={done} max={Math.max(ticks.length, 1)} />
      <Text role="status" aria-live="polite">{copied ? "List copied to the clipboard." : ""}</Text>

      <SegmentedControl label="Sort each aisle" value={sort} onChange={(v: string) => setSort(v as GrocerySort)}>
        {GROCERY_SORTS.map((s) => <SegmentedControlItem key={s.value} value={s.value} label={s.label} />)}
      </SegmentedControl>

      {aisles.map((a) => {
        const items = a.items;
        if (items.length === 0) return null;
        return (
          <Card key={a.value} padding={6}>
            <VStack gap={4}>
              <HStack gap={3} vAlign="center"><IngredientIcon aisle={a.value} size="1.75rem" /><Heading level={2}>{a.label}</Heading></HStack>
              {items.map((i) => (
                <HStack key={i.name} data-flip={i.name} gap={3} vAlign="start">
                  <IngredientIcon name={i.name} aisle={i.aisle} size="1.5rem" />
                  <CheckboxInput label={`${i.name} · ${needLabel(i.need)}`} value={g.checked.includes(i.name)}
                    onChange={(on) => toggle(i.name, on)}
                    description={[i.product, itemLine(i), `For ${i.usedIn.join(", ")}`].filter(Boolean).join(" · ")} />
                </HStack>
              ))}
            </VStack>
          </Card>
        );
      })}

      <Card padding={6}>
        <VStack gap={4}>
          <Heading level={2} id="extras" tabIndex={-1}>Your extras</Heading>
          {g.extra.map((e) => (
            <HStack key={e} data-flip={`extra:${e}`} gap={2} vAlign="center">
              <CheckboxInput label={e} value={g.checked.includes(e)} onChange={(on) => toggle(e, on)} />
              <IconButton label={`Remove ${e}`} icon={<X />} size="sm" variant="ghost" data-remove={e}
                onClick={() => removeExtra(e)} />
            </HStack>
          ))}
          <HStack data-flip="add-row" gap={2} vAlign="end">
            <TextInput label="Add groceries" placeholder="e.g. coffee, bananas" value={newItem} onChange={setNewItem} onEnter={add} />
            <Button label="Add" icon={<Plus size={16} />} variant="secondary" onClick={add} isDisabled={!newItem.trim()} />
          </HStack>
        </VStack>
      </Card>

      {(staples.length > 0 || have.length > 0) && (
        <Card data-flip="not-listed" padding={6} variant="muted">
          <VStack gap={2}>
            <Heading level={2}>Not on the list</Heading>
            {staples.length > 0 && <Text color="secondary">Kitchen staples we assume you have: {staples.map((i) => i.name).join(", ")}.</Text>}
            {have.length > 0 && <Text color="secondary">Already in your pantry: {have.map((i) => i.name).join(", ")}.</Text>}
          </VStack>
        </Card>
      )}
    </VStack>
  );
}
