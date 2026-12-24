"use client";

import IngredientIcon from "@/components/IngredientIcon";
import { useMemo, useRef, useState, useSyncExternalStore } from "react";
import { Tokenizer } from "@astryxdesign/core/Tokenizer";
import type { SearchableItem, SearchSource } from "@astryxdesign/core/Typeahead";
import { Switch } from "@astryxdesign/core/Switch";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { List, ListItem } from "@astryxdesign/core/List";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading, Text } from "@astryxdesign/core/Text";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import BarcodeScanner from "@/components/BarcodeScanner";
import Flip from "@/components/motion/Flip";
import { QTY_KEY, addQty, parseQty, type Qty } from "@/lib/pantryQty";
import { BASICS, ingredientVocabulary, rankRecipes, type Diet, type PantryRecipe } from "@/lib/pantry";

const DIETS: Array<{ value: Diet; label: string }> = [
  { value: "any", label: "Anything" },
  { value: "vegetarian", label: "Vegetarian" },
  { value: "vegan", label: "Vegan" },
  { value: "gluten-free", label: "Gluten-free" },
  { value: "dairy-free", label: "Dairy-free" },
];

// A quick start so first-time visitors see the idea without typing (same as the home page).
const EXAMPLE = ["large egg", "yellow onion", "canned crushed tomato", "garlic", "harissa", "red bell pepper", "ground cumin"];
const STORE_KEY = "kg.pantry";

const item = (name: string): SearchableItem => ({ id: name, label: name });

// The pantry lives in this browser's localStorage only; nothing is sent to a server.
const EMPTY: string[] = [];
let cache: { raw: string | null; names: string[] } = { raw: null, names: EMPTY };
const listeners = new Set<() => void>();

function readSaved(): string[] {
  let raw: string | null = null;
  try { raw = localStorage.getItem(STORE_KEY); } catch { /* storage blocked */ }
  if (raw === cache.raw) return cache.names;
  let names = EMPTY;
  try {
    const parsed: unknown = raw ? JSON.parse(raw) : [];
    if (Array.isArray(parsed)) names = parsed.filter((x): x is string => typeof x === "string").slice(0, 60);
  } catch { /* bad JSON: start empty */ }
  cache = { raw, names };
  return names;
}
function writeSaved(names: string[]) {
  try { localStorage.setItem(STORE_KEY, JSON.stringify(names)); } catch { /* storage blocked */ }
  listeners.forEach((l) => l());
}
function subscribe(l: () => void) {
  listeners.add(l);
  window.addEventListener("storage", l);
  return () => { listeners.delete(l); window.removeEventListener("storage", l); };
}

// Package counts from barcode adds: same idea, a second small localStorage key.
const NO_QTY: Qty = {};
let qtyCache: { raw: string | null; qty: Qty } = { raw: null, qty: NO_QTY };
function readQty(): Qty {
  let raw: string | null = null;
  try { raw = localStorage.getItem(QTY_KEY); } catch { /* storage blocked */ }
  if (raw === qtyCache.raw) return qtyCache.qty;
  qtyCache = { raw, qty: raw ? parseQty(raw) : NO_QTY };
  return qtyCache.qty;
}
function writeQty(qty: Qty) {
  try { localStorage.setItem(QTY_KEY, JSON.stringify(qty)); } catch { /* storage blocked */ }
  listeners.forEach((l) => l());
}

export default function PantryTool({ recipes }: { recipes: PantryRecipe[] }) {
  const vocab = useMemo(() => ingredientVocabulary(recipes).filter((n) => !BASICS.has(n)), [recipes]);
  const source = useMemo<SearchSource<SearchableItem>>(() => ({
    search: (q) => {
      const s = q.trim().toLowerCase();
      const starts = vocab.filter((n) => n.startsWith(s));
      const contains = vocab.filter((n) => !n.startsWith(s) && n.includes(s));
      return [...starts, ...contains].map(item);
    },
    bootstrap: () => vocab.slice(0, 10).map(item),
  }), [vocab]);

  const saved = useSyncExternalStore(subscribe, readSaved, () => EMPTY);
  const pantry = useMemo(() => saved.filter((n) => vocab.includes(n)).map(item), [saved, vocab]);
  const setPantry = (items: SearchableItem[]) => {
    const keep = new Set(items.map((p) => p.id));
    // Forget package counts for anything the user removed.
    if (Object.keys(readQty()).some((k) => !keep.has(k))) {
      writeQty(Object.fromEntries(Object.entries(readQty()).filter(([k]) => keep.has(k))));
    }
    writeSaved(items.map((p) => p.id));
  };
  const qty = useSyncExternalStore(subscribe, readQty, () => NO_QTY);
  const [added, setAdded] = useState<string | null>(null);
  const addScanned = (name: string, n: number) => {
    if (!saved.includes(name)) writeSaved([...saved, name]);
    writeQty(addQty(qty, name, n));
    setAdded(`Added ${n} × ${name} to your pantry.`);
  };
  const counted = pantry.filter((p) => qty[p.id]);
  const [assumeBasics, setAssumeBasics] = useState(true);
  const [diet, setDiet] = useState<Diet>("any");

  const ranked = useMemo(
    () => rankRecipes(recipes, pantry.map((p) => p.id), { assumeBasics, diet }).slice(0, 12),
    [recipes, pantry, assumeBasics, diet],
  );
  const results = useRef<HTMLDivElement>(null);

  return (
    <VStack gap={6}>
      <Card padding={6} variant="muted">
        <VStack gap={4}>
          <Tokenizer
            label="What's in your kitchen?"
            description="Start typing an ingredient and pick it from the list. Add as many as you like."
            placeholder="e.g. eggs, rice, garlic"
            searchSource={source}
            value={pantry}
            onChange={setPantry}
            hasEntriesOnFocus
            hasClear
            width="100%"
          />
          <HStack gap={4} wrap="wrap" vAlign="center">
            <Switch label="I have salt, pepper, water and cooking oil" value={assumeBasics} onChange={setAssumeBasics} />
            <BarcodeScanner ingredients={vocab} onAdd={addScanned} />
            {pantry.length === 0 && (
              <Button label="Try an example pantry" variant="secondary" size="sm"
                onClick={() => setPantry(EXAMPLE.filter((n) => vocab.includes(n)).map(item))} />
            )}
          </HStack>
          {added && <Text type="supporting" role="status">{added}</Text>}
          {counted.length > 0 && (
            <Text type="supporting" color="secondary">
              Packages you scanned: {counted.map((p) => `${qty[p.id]} × ${p.id}`).join(", ")}
            </Text>
          )}
          <SegmentedControl label="Diet" value={diet} onChange={(v: string) => setDiet(v as Diet)}>
            {DIETS.map((d) => <SegmentedControlItem key={d.value} value={d.value} label={d.label} />)}
          </SegmentedControl>
        </VStack>
      </Card>

      <VStack gap={3} aria-live="polite" ref={results} className="mo-list">
        <Flip root={results} token={ranked.map((r) => r.recipe.slug).join()} hasExits={false} />
        {pantry.length === 0 ? (
          <Text color="secondary">Add a few ingredients to see what you can cook.</Text>
        ) : ranked.length === 0 ? (
          <Text color="secondary">No recipe uses those ingredients{diet !== "any" ? ` with the ${diet} filter` : ""}. Try adding more.</Text>
        ) : (
          <>
            <Heading level={2}>
              {ranked.filter((r) => r.missing.length === 0).length > 0
                ? `You can cook ${ranked.filter((r) => r.missing.length === 0).length} of these right now`
                : "Closest matches"}
            </Heading>
            <List hasDividers>
              {ranked.map((r) => (
                <ListItem
                  key={r.recipe.slug}
                  data-flip={r.recipe.slug}
                  href={`/recipes/${r.recipe.slug}`}
                  label={<Text weight="semibold">{r.recipe.title}</Text>}
                  description={
                    <VStack gap={1}>
                      <Text type="supporting" color="secondary">
                        {r.recipe.cuisine} · {r.recipe.minutes} min
                      </Text>
                      {r.missing.length === 0 ? (
                        <Text type="supporting">You have everything.</Text>
                      ) : (
                        <HStack gap={2} wrap="wrap" vAlign="center">
                          <Text type="supporting">Still need:</Text>
                          {r.missing.map((m, n) => (
                            <HStack key={m} gap={1} vAlign="center">
                              <IngredientIcon name={m} />
                              <Text type="supporting">{m}{n < r.missing.length - 1 ? "," : ""}</Text>
                            </HStack>
                          ))}
                        </HStack>
                      )}
                    </VStack>
                  }
                  endContent={
                    <ProgressBar
                      label={`You have ${r.have.length} of ${r.have.length + r.missing.length} ingredients`}
                      isLabelHidden
                      value={r.have.length}
                      max={r.have.length + r.missing.length}
                      hasValueLabel
                      formatValueLabel={(v, m) => `${v}/${m}`}
                      variant={r.missing.length === 0 ? "success" : "accent"}
                    />
                  }
                />
              ))}
            </List>
          </>
        )}
      </VStack>
    </VStack>
  );
}
