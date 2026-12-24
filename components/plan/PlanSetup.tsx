"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Card } from "@astryxdesign/core/Card";
import { ProgressBar } from "@astryxdesign/core/ProgressBar";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Slider } from "@astryxdesign/core/Slider";
import { ToggleButton } from "@astryxdesign/core/ToggleButton";
import { SelectableCard } from "@astryxdesign/core/SelectableCard";
import { Grid } from "@astryxdesign/core/Grid";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Heading, Text } from "@astryxdesign/core/Text";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { ArrowLeft, Check, Flame, Leaf, Soup, Store, Timer, Users, Wallet } from "lucide-react";
import CountField from "@/components/CountField";
import SlideSwitch from "@/components/motion/SlideSwitch";
import { DAYS, MOODS, generatePlan, withStorePrices, zipToState, type GroceryMap, type Mood, type PlanRecipe, type PlanStore, type Prefs, type PriceTable } from "@/lib/plan";
import { loadShelf } from "@/lib/useStorePrices";
import type { LocalStore } from "@/lib/krogerParse";
import { usePantry, usePlan } from "@/lib/planStore";
import type { Diet } from "@/lib/pantry";

const MOOD_ICON: Record<Mood, typeof Timer> = {
  quick: Timer, budget: Wallet, comfort: Soup, spicy: Flame, "meat-free": Leaf, family: Users,
};

const DIET_OPTIONS: Array<{ value: Diet; label: string; hint: string }> = [
  { value: "any", label: "No restrictions", hint: "Show me everything" },
  { value: "vegetarian", label: "Vegetarian", hint: "No meat or fish" },
  { value: "vegan", label: "Vegan", hint: "No animal products" },
  { value: "gluten-free", label: "Gluten-free", hint: "No wheat, barley or rye" },
  { value: "dairy-free", label: "Dairy-free", hint: "No milk, butter or cheese" },
];

const STEPS = ["zip", "stores", "people", "days", "budget", "moods", "diet", "kitchen", "build"] as const;
type Step = (typeof STEPS)[number];

const DEFAULTS: Prefs = {
  zip: "", state: "", people: 2, days: [0, 1, 2, 3, 4], budget: 80, moods: [], diet: "any", hasOven: true,
};

interface Props {
  recipes: PlanRecipe[];
  table: PriceTable;
  map: GroceryMap;
  stores: Record<string, Array<{ banner: string; city: string | null }>>;
}

export default function PlanSetup({ recipes, table, map, stores }: Props) {
  const router = useRouter();
  const [saved, setPlan] = usePlan();
  const [pantry] = usePantry();
  const [step, setStep] = useState<Step>("zip");
  const [direction, setDirection] = useState<1 | -1>(1);
  const [draft, setDraft] = useState<Prefs | null>(null);
  const prefs = draft ?? saved?.prefs ?? DEFAULTS;
  const set = (patch: Partial<Prefs>) => setDraft({ ...prefs, ...patch });

  const i = STEPS.indexOf(step);
  const next = () => { setDirection(1); setStep(STEPS[Math.min(i + 1, STEPS.length - 1)]); };
  const back = () => {
    if (i === 0) return router.push("/plan");
    setDirection(-1);
    setStep(STEPS[i - 1]);
  };

  const zipState = zipToState(prefs.zip);
  const canContinue: Record<Step, boolean> = {
    zip: zipState !== null, stores: true, people: true, days: prefs.days.length > 0,
    budget: prefs.budget >= 10, moods: true, diet: true, kitchen: true, build: false,
  };

  // The last step prices everything at the chosen store, builds the week, saves it and opens it.
  useEffect(() => {
    if (step !== "build") return;
    let live = true;
    const started = Date.now();
    const priced = prefs.store
      ? loadShelf(prefs.store.id).then((shelf) => withStorePrices(table, map, prefs.state, shelf, prefs.store!), () => table)
      : Promise.resolve(table);
    let t: ReturnType<typeof setTimeout> | undefined;
    priced.then((tbl) => {
      if (!live) return;
      const seed = Math.floor(Math.random() * 2 ** 31) + 1;
      const plan = generatePlan(prefs, { recipes, table: tbl, map, have: new Set(pantry) }, seed);
      t = setTimeout(() => {
        setPlan({ prefs, slugs: plan.slugs, seed, swaps: plan.slugs.map(() => 0), createdAt: new Date().toISOString() });
        router.push("/plan");
      }, Math.max(0, 2600 - (Date.now() - started)));
    });
    return () => { live = false; clearTimeout(t); };
  }, [step]); // eslint-disable-line react-hooks/exhaustive-deps

  if (step === "build") return <Building />;

  return (
    <Card padding={8} maxWidth={620}>
      <VStack gap={6}>
        <HStack gap={3} vAlign="center">
          <IconButton label={i === 0 ? "Back to your plan" : "Previous question"} icon={<ArrowLeft />} size="sm" variant="ghost" onClick={back} />
          <ProgressBar label={`Question ${i + 1} of ${STEPS.length - 1}`} isLabelHidden value={i + 1} max={STEPS.length - 1} />
          <Text type="supporting" color="secondary">{i + 1}/{STEPS.length - 1}</Text>
        </HStack>

        <SlideSwitch id={step} direction={direction}>
        {step === "zip" && (
          <Question title="What’s your ZIP code?" hint="We use it to find the supermarkets near you, so prices are local. It stays in this browser.">
            <TextInput label="ZIP code" value={prefs.zip} placeholder="e.g. 45202" onEnter={() => canContinue.zip && next()}
              onChange={(v) => { const zip = v.replace(/\D/g, "").slice(0, 5); set({ zip, state: zipToState(zip) ?? "", ...(zip !== prefs.zip ? { store: undefined } : {}) }); }}
              status={prefs.zip.length === 5 && !zipState ? { type: "error", message: "That doesn’t look like a U.S. ZIP code." } : undefined} />
          </Question>
        )}

        {step === "stores" && <Stores state={prefs.state} zip={prefs.zip} chosen={prefs.store} onChoose={(store) => set({ store })}
          tracked={stores[prefs.state] ?? []} trackedStates={Object.keys(stores).length} />}

        {step === "people" && (
          <Question title="How many are you cooking for?" hint="Every recipe is scaled to this, and so is the shopping list.">
            <CountField label="People" value={prefs.people} min={1} max={12} onChange={(people) => set({ people })} />
          </Question>
        )}

        {step === "days" && (
          <Question title="Which nights will you cook?" hint="One dinner for each night you pick.">
            <HStack gap={2} wrap="wrap">
              {DAYS.map((d, n) => (
                <ToggleButton key={d} label={d} isPressed={prefs.days.includes(n)}
                  icon={prefs.days.includes(n) ? <Check size={14} /> : undefined}
                  onPressedChange={(on) => set({ days: on ? [...prefs.days, n].sort() : prefs.days.filter((x) => x !== n) })}>
                  {d}
                </ToggleButton>
              ))}
            </HStack>
            <Text color="secondary">{prefs.days.length} {prefs.days.length === 1 ? "night" : "nights"} selected</Text>
          </Question>
        )}

        {step === "budget" && (
          <Question title="What’s your weekly grocery budget?" hint="For these dinners only. We’ll pick meals that fit and show what the list really costs.">
            <Slider label="Weekly budget" isLabelHidden value={prefs.budget} min={20} max={300} step={5}
              formatValue={(v) => `$${v}`} valueDisplay="text" onChange={(v: number) => set({ budget: v })}
              marks={[{ value: 20, label: "$20" }, { value: 300, label: "$300" }]} />
            <CountField label="Budget in dollars" value={prefs.budget} min={10} max={1000} step={5} prefix="$" onChange={(budget) => set({ budget })} />
          </Question>
        )}

        {step === "moods" && (
          <Question title="What are you in the mood for?" hint="Pick up to three, or skip.">
            <Grid columns={{ minWidth: 220 }} gap={3}>
              {MOODS.map((m) => {
                const on = prefs.moods.includes(m.value);
                const Icon = MOOD_ICON[m.value];
                return (
                  <SelectableCard key={m.value} label={m.label} isSelected={on} padding={4}
                    isDisabled={!on && prefs.moods.length >= 3}
                    onChange={(sel) => set({ moods: sel ? [...prefs.moods, m.value] : prefs.moods.filter((x) => x !== m.value) })}>
                    <HStack gap={3} vAlign="center">
                      <Icon aria-hidden size={22} />
                      <VStack gap={0.5}>
                        <Text weight="semibold">{m.label}</Text>
                        <Text type="supporting" color="secondary">{m.hint}</Text>
                      </VStack>
                    </HStack>
                  </SelectableCard>
                );
              })}
            </Grid>
          </Question>
        )}

        {step === "diet" && (
          <Question title="Any dietary needs?" hint="We only plan recipes that fit.">
            <Grid columns={{ minWidth: 220 }} gap={3}>
              {DIET_OPTIONS.map((d) => (
                <SelectableCard key={d.value} label={d.label} isSelected={prefs.diet === d.value} padding={4}
                  onChange={() => set({ diet: d.value })}>
                  <VStack gap={0.5}>
                    <Text weight="semibold">{d.label}</Text>
                    <Text type="supporting" color="secondary">{d.hint}</Text>
                  </VStack>
                </SelectableCard>
              ))}
            </Grid>
          </Question>
        )}

        {step === "kitchen" && (
          <Question title="What’s in your kitchen?" hint="Every recipe needs a stovetop. Without an oven we skip anything baked or roasted.">
            <Grid columns={{ minWidth: 220 }} gap={3}>
              <SelectableCard label="Stovetop" isSelected isDisabled onChange={() => {}} padding={4}>
                <VStack gap={0.5}><Text weight="semibold">Stovetop</Text><Text type="supporting" color="secondary">Needed for every recipe</Text></VStack>
              </SelectableCard>
              <SelectableCard label="Oven" isSelected={prefs.hasOven} onChange={(hasOven) => set({ hasOven })} padding={4}>
                <VStack gap={0.5}><Text weight="semibold">Oven</Text><Text type="supporting" color="secondary">For bakes, roasts and lasagna</Text></VStack>
              </SelectableCard>
            </Grid>
          </Question>
        )}
        </SlideSwitch>

        <Button label={step === "kitchen" ? "Build my week" : "Continue"} variant="primary" size="lg" width="100%"
          isDisabled={!canContinue[step]} onClick={next} />
      </VStack>
    </Card>
  );
}

function Question({ title, hint, children }: { title: string; hint: string; children: React.ReactNode }) {
  return (
    <VStack gap={4}>
      <VStack gap={2}>
        <Heading level={1}>{title}</Heading>
        <Text color="secondary">{hint}</Text>
      </VStack>
      {children}
    </VStack>
  );
}

interface StoresProps {
  state: string;
  zip: string;
  chosen: PlanStore | undefined;
  onChoose: (s: PlanStore | undefined) => void;
  tracked: Array<{ banner: string; city: string | null }>;
  trackedStates: number;
}

/** The Kroger-family stores near the ZIP; the shopper picks the one they use (the nearest by default). */
function Stores({ state, zip, chosen, onChoose, tracked, trackedStates }: StoresProps) {
  const [found, setFound] = useState<{ zip: string; stores: LocalStore[] | null } | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`/api/local/place?zip=${zip}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error("unavailable"))))
      .then((j: { stores: LocalStore[] }) => { if (live) setFound({ zip, stores: j.stores }); })
      .catch(() => { if (live) setFound({ zip, stores: null }); });
    return () => { live = false; };
  }, [zip]);
  const stores = found?.zip === zip ? found.stores : undefined;
  const toPlan = (s: LocalStore): PlanStore => ({ id: s.id, banner: s.banner, name: s.name });
  // Default to the nearest store once the list arrives.
  useEffect(() => {
    if (stores && stores.length > 0 && !stores.some((s) => s.id === chosen?.id)) onChoose(toPlan(stores[0]));
    if (stores && stores.length === 0 && chosen) onChoose(undefined);
  }, [stores]); // eslint-disable-line react-hooks/exhaustive-deps

  if (stores === undefined) {
    return (
      <VStack gap={4} hAlign="center">
        <Spinner size="xl" />
        <Text role="status">Looking for supermarkets near {zip}…</Text>
      </VStack>
    );
  }
  if (stores && stores.length > 0) {
    return (
      <Question title="Where do you shop?" hint="Your list is priced at this store, with today’s shelf prices. Nearest first.">
        <Grid columns={{ minWidth: 220 }} gap={3}>
          {stores.map((s) => (
            <SelectableCard key={s.id} label={`${s.banner} ${s.name}`} isSelected={chosen?.id === s.id} padding={4}
              onChange={() => onChoose(toPlan(s))}>
              <HStack gap={3} vAlign="start">
                <Store aria-hidden size={20} />
                <VStack gap={0.5}>
                  <Text weight="semibold">{s.banner} · {s.name}</Text>
                  <Text type="supporting" color="secondary">{s.address}, {s.city}</Text>
                </VStack>
              </HStack>
            </SelectableCard>
          ))}
        </Grid>
      </Question>
    );
  }
  return (
    <Question title="No Kroger-family store near you"
      hint={tracked.length
        ? `We couldn’t find one within 10 miles of ${zip}. Your list will use the prices we check every morning at stores elsewhere in ${state}.`
        : `We couldn’t find one within 10 miles of ${zip}, and we don’t track stores in ${state} yet. Your list will use typical prices from ${trackedStates} other states, marked as estimates.`}>
      {null}
    </Question>
  );
}

const BUILD_STEPS = ["Pricing every ingredient at your store", "Matching dinners to your diet, kitchen and mood", "Putting together one shopping list"];

function Building() {
  const [done, setDone] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setDone((d) => Math.min(d + 1, BUILD_STEPS.length)), 800);
    return () => clearInterval(t);
  }, []);
  return (
    <Card padding={10} maxWidth={620}>
      <VStack gap={6} hAlign="center">
        <Spinner size="xl" />
        <Heading level={1}>Building your week…</Heading>
        <VStack gap={3} role="status">
          {BUILD_STEPS.map((s, n) => (
            <HStack key={s} gap={2} vAlign="center">
              {n < done ? <Check aria-hidden size={18} /> : <Spinner size="sm" shade="subtle" />}
              <Text color={n < done ? "primary" : "secondary"}>{s}</Text>
            </HStack>
          ))}
        </VStack>
      </VStack>
    </Card>
  );
}
