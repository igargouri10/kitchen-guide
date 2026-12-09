"use client";

import { useRef, useState } from "react";
import { Banner } from "@astryxdesign/core/Banner";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading, Text } from "@astryxdesign/core/Text";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Link } from "@astryxdesign/core/Link";
import { Selector } from "@astryxdesign/core/Selector";
import { Spinner } from "@astryxdesign/core/Spinner";
import { TextInput } from "@astryxdesign/core/TextInput";
import { CUISINES, type OnlineRecipe } from "@/lib/spoonacular/schema";

type State =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "done"; term: string; results: OnlineRecipe[] }
  | { kind: "error"; message: string; quotaOut: boolean };

const ANY = "any";

/** "Find more recipes online": live Spoonacular discovery. Our own recipes stay listed above it. */
export default function OnlineRecipeSearch() {
  const [q, setQ] = useState("");
  const [cuisine, setCuisine] = useState<string>(ANY);
  const [state, setState] = useState<State>({ kind: "idle" });
  const ticket = useRef(0);
  const quotaOut = state.kind === "error" && state.quotaOut;
  const canSearch = q.trim().length >= 2 && state.kind !== "loading" && !quotaOut;

  const search = async () => {
    if (!canSearch) return;
    const mine = ++ticket.current;
    setState({ kind: "loading" });
    const params = new URLSearchParams({ q: q.trim() });
    if (cuisine !== ANY) params.set("cuisine", cuisine);
    try {
      const res = await fetch(`/api/recipes/online?${params}`);
      const j: unknown = await res.json().catch(() => ({}));
      if (mine !== ticket.current) return;
      const body = (j && typeof j === "object" ? j : {}) as { results?: unknown; error?: unknown; code?: unknown };
      if (!res.ok) {
        setState({
          kind: "error",
          quotaOut: body.code === "quota",
          message: typeof body.error === "string" ? body.error : "Online recipe search is unavailable right now.",
        });
        return;
      }
      setState({ kind: "done", term: q.trim(), results: Array.isArray(body.results) ? (body.results as OnlineRecipe[]) : [] });
    } catch {
      if (mine === ticket.current) setState({ kind: "error", quotaOut: false, message: "Could not reach online recipe search. Check your connection and try again." });
    }
  };

  return (
    <section id="online" aria-labelledby="online-heading">
      <VStack gap={4}>
        <VStack gap={1}>
          <Heading level={2} id="online-heading">Find more recipes online</Heading>
          <Text color="secondary">
            Search thousands more ideas from spoonacular. Each result opens on spoonacular.com, which
            credits the original recipe author. These are not our tested recipes.
          </Text>
        </VStack>
        <form onSubmit={(e) => { e.preventDefault(); void search(); }} role="search" aria-label="Search recipes online">
          <HStack gap={3} vAlign="end" wrap="wrap">
            <TextInput label="Recipe or ingredient" placeholder="e.g. lentil soup" value={q} onChange={(v) => setQ(v.slice(0, 60))}
              isDisabled={quotaOut} />
            <Selector label="Cuisine" width={200} value={cuisine} onChange={(v) => setCuisine(v ?? ANY)} isDisabled={quotaOut}
              options={[{ value: ANY, label: "Any cuisine" }, ...CUISINES.map((c) => ({ value: c, label: c }))]} />
            <Button type="submit" label={state.kind === "loading" ? "Searching…" : "Search online"} variant="primary" isDisabled={!canSearch} />
          </HStack>
        </form>

        {state.kind === "loading" && <Spinner size="lg" label="Searching spoonacular…" />}
        {state.kind === "error" && (
          <Banner status={state.quotaOut ? "info" : "error"} title={state.message} collapsible={false} />
        )}
        {state.kind === "done" && (
          state.results.length === 0 ? (
            <Text role="status">No online recipes found for “{state.term}”. Try a simpler word, like “chicken”.</Text>
          ) : (
            <VStack gap={3}>
              <Text role="status" color="secondary">{state.results.length} online recipes for “{state.term}”</Text>
              <Grid columns={{ minWidth: 220 }} gap={3} role="list" aria-label="Online recipe results">
                {state.results.map((r) => (
                  <Card key={r.id} padding={3} variant="muted" role="listitem">
                    <VStack gap={2}>
                      {r.imageUrl && (
                        // eslint-disable-next-line @next/next/no-img-element -- remote image on spoonacular's CDN, allowed by the CSP
                        <img src={r.imageUrl} alt={`Photo of ${r.title}`} width={312} height={231} loading="lazy"
                          style={{ width: "100%", height: "auto", borderRadius: "var(--radius-element)" }} />
                      )}
                      <Link href={r.url} isExternalLink weight="semibold" newTabLabel="(opens spoonacular.com in a new tab)">{r.title}</Link>
                      <Text type="supporting" color="secondary">Recipe on spoonacular.com</Text>
                    </VStack>
                  </Card>
                ))}
              </Grid>
            </VStack>
          )
        )}
        <Text type="supporting" color="secondary">
          Powered by <Link href="https://spoonacular.com/food-api" isExternalLink newTabLabel="(opens spoonacular.com in a new tab)">spoonacular</Link>.
          We keep only each result&apos;s title, picture and link.
        </Text>
      </VStack>
    </section>
  );
}
