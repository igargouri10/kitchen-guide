"use client";

import { useRef, useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { ClickableCard } from "@astryxdesign/core/ClickableCard";
import { TextInput } from "@astryxdesign/core/TextInput";
import { Selector } from "@astryxdesign/core/Selector";
import { SegmentedControl, SegmentedControlItem } from "@astryxdesign/core/SegmentedControl";
import { Table } from "@astryxdesign/core/Table";
import { Badge } from "@astryxdesign/core/Badge";
import { Banner } from "@astryxdesign/core/Banner";
import { Spinner } from "@astryxdesign/core/Spinner";
import { Grid } from "@astryxdesign/core/Grid";
import { Heading, Text } from "@astryxdesign/core/Text";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { MapPin, Search, Store } from "lucide-react";
import { isObj, useLocal } from "@/lib/localStore";
import IngredientIcon from "@/components/IngredientIcon";
import type { LocalProduct, LocalStore } from "@/lib/krogerParse";

export interface Place { zip: string; city: string; state: string }
interface Area { place: Place; stores: LocalStore[] }

const STARTERS = ["eggs", "whole milk", "bananas", "white bread", "chicken breast", "rice"];
const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

function parseArea(x: unknown): Area | null {
  if (!isObj(x) || !isObj(x.place) || !Array.isArray(x.stores)) return null;
  const p = x.place;
  if (typeof p.zip !== "string" || !/^\d{5}$/.test(p.zip) || typeof p.city !== "string" || typeof p.state !== "string") return null;
  return { place: { zip: p.zip, city: p.city.slice(0, 60), state: p.state.slice(0, 2) }, stores: x.stores.filter(isObj).slice(0, 8) as unknown as LocalStore[] };
}

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url);
  const j = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(typeof j.error === "string" ? j.error : "Something went wrong. Please try again.");
  return j as T;
}

export default function LocalPrices({ states }: { states: Array<[string, string]> }) {
  const [area, setArea] = useLocal<Area | null>("kg.location", parseArea, null);
  const [mode, setMode] = useState<"zip" | "city">("zip");
  const [zip, setZip] = useState("");
  const [st, setSt] = useState<string | null>(null);
  const [city, setCity] = useState("");
  const [finding, setFinding] = useState(false);
  const [placeError, setPlaceError] = useState<string | null>(null);

  const [query, setQuery] = useState("");
  const [searching, setSearching] = useState(false);
  const [searchError, setSearchError] = useState<string | null>(null);
  const [result, setResult] = useState<{ term: string; products: LocalProduct[] } | null>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const ticket = useRef(0);

  const findStores = async () => {
    setFinding(true); setPlaceError(null);
    try {
      const qs = mode === "zip" ? `zip=${zip}` : `state=${st}&city=${encodeURIComponent(city.trim())}`;
      const a = await getJson<Area>(`/api/local/place?${qs}`);
      setArea(a); setResult(null); setPicked(null);
    } catch (e) { setPlaceError((e as Error).message); } finally { setFinding(false); }
  };

  const search = async (term: string) => {
    if (!area || term.trim().length < 2) return;
    const t = ++ticket.current;
    setQuery(term); setSearching(true); setSearchError(null);
    try {
      const r = await getJson<{ products: LocalProduct[] }>(`/api/local/search?zip=${area.place.zip}&q=${encodeURIComponent(term.trim())}`);
      if (t !== ticket.current) return;
      setResult({ term: term.trim(), products: r.products });
      setPicked(r.products[0]?.upc ?? null);
    } catch (e) { if (t === ticket.current) setSearchError((e as Error).message); } finally { if (t === ticket.current) setSearching(false); }
  };

  const storeById = new Map((area?.stores ?? []).map((s) => [s.id, s]));
  const canFind = mode === "zip" ? /^\d{5}$/.test(zip) : !!st && city.trim().length >= 2;
  const chosen = result?.products.find((p) => p.upc === picked) ?? null;

  return (
    <VStack gap={8}>
      <Card padding={6}>
        <VStack gap={4}>
          <HStack gap={2} vAlign="center"><MapPin aria-hidden size={20} /><Heading level={2}>Where do you shop?</Heading></HStack>
          {area && (
            <Text>
              Showing stores near <Text weight="semibold">{area.place.city}, {area.place.state} {area.place.zip}</Text>. Change it below any time.
            </Text>
          )}
          <SegmentedControl label="Find stores by" value={mode} onChange={(v: string) => setMode(v as "zip" | "city")}>
            <SegmentedControlItem value="zip" label="ZIP code" />
            <SegmentedControlItem value="city" label="State and city" />
          </SegmentedControl>
          <HStack gap={3} vAlign="end" wrap="wrap">
            {mode === "zip" ? (
              <TextInput label="ZIP code" placeholder="e.g. 85004" width={220} value={zip}
                onChange={(v) => setZip(v.replace(/\D/g, "").slice(0, 5))} onEnter={() => canFind && findStores()} />
            ) : (
              <>
                <Selector label="State" placeholder="Choose a state" hasSearch width={220} value={st ?? undefined} onChange={(v) => setSt(v)}
                  options={states.map(([code, name]) => ({ value: code, label: name }))} />
                <TextInput label="City" placeholder="e.g. Phoenix" width={220} value={city} onChange={setCity} onEnter={() => canFind && findStores()} />
              </>
            )}
            <Button label={finding ? "Finding stores…" : "Find stores"} variant="primary" isDisabled={!canFind || finding} onClick={findStores} />
          </HStack>
          {placeError && <Text role="alert" color="accent">{placeError}</Text>}
        </VStack>
      </Card>

      {area && area.stores.length === 0 && (
        <Banner status="warning" title={`No Kroger-family stores within 10 miles of ${area.place.city}, ${area.place.state}`}
          description="We can only compare Kroger-family stores for now. Try a nearby city or ZIP code." collapsible={false} />
      )}

      {area && area.stores.length > 0 && (
        <VStack gap={4}>
          <VStack gap={1}>
            <Heading level={2}>{area.stores.length} stores near {area.place.city}</Heading>
            <Text color="secondary">Kroger-family supermarkets within 10 miles. Prices are what each store charges today.</Text>
          </VStack>
          <Grid columns={{ minWidth: 220 }} gap={3}>
            {area.stores.map((s) => (
              <Card key={s.id} padding={4} variant="muted">
                <HStack gap={3} vAlign="start">
                  <Store aria-hidden size={18} />
                  <VStack gap={0.5}>
                    <Text weight="semibold">{s.banner} · {s.name}</Text>
                    <Text type="supporting" color="secondary">{s.address}, {s.city}</Text>
                  </VStack>
                </HStack>
              </Card>
            ))}
          </Grid>

          <Card padding={6}>
            <VStack gap={4}>
              <Heading level={2}>What are you shopping for?</Heading>
              <HStack gap={3} vAlign="end" wrap="wrap">
                <TextInput label="Grocery item" placeholder="e.g. eggs, olive oil, bananas" value={query}
                  startIcon={<Search size={16} />} onChange={setQuery} onEnter={() => search(query)} />
                <Button label="Compare prices" variant="primary" isDisabled={query.trim().length < 2 || searching} onClick={() => search(query)} />
              </HStack>
              <HStack gap={2} wrap="wrap">
                {STARTERS.map((s) => <Button key={s} label={s} size="sm" variant="secondary" icon={<IngredientIcon name={s} />} onClick={() => search(s)} />)}
              </HStack>
            </VStack>
          </Card>
        </VStack>
      )}

      {searching && <Spinner size="lg" label={`Checking ${area?.stores.length ?? ""} stores…`} />}
      {searchError && <Banner status="error" title={searchError} collapsible={false} />}

      {result && !searching && (
        result.products.length === 0 ? (
          <Text role="status">No products found for “{result.term}” at these stores. Try a simpler word, like “milk”.</Text>
        ) : (
          <VStack gap={6}>
            {chosen && <Comparison product={chosen} storeById={storeById} totalStores={area?.stores.length ?? 0} />}
            <VStack gap={3}>
              <Heading level={2}>Results for “{result.term}”</Heading>
              <Text color="secondary">Pick a product to compare it store by store.</Text>
              <Grid columns={{ minWidth: 240 }} gap={3}>
                {result.products.map((p) => {
                  const low = p.offers[0];
                  const high = p.offers[p.offers.length - 1];
                  return (
                    <ClickableCard key={p.upc} label={`Compare ${p.name}`} padding={4}
                      variant={p.upc === picked ? "muted" : "default"} onClick={() => setPicked(p.upc)}>
                      <HStack gap={3} vAlign="start">
                        {/* Kroger product photos, shown as-is (no Next image optimizer needed). */}
                        {/* eslint-disable-next-line @next/next/no-img-element */}
                        {p.image && <img src={p.image} alt="" width={64} height={64} loading="lazy" style={{ objectFit: "contain", borderRadius: "var(--radius-element)", background: "var(--color-on-dark)" }} />}
                        <VStack gap={1}>
                          <Text weight="semibold">{p.name}</Text>
                          {p.size && <Text type="supporting" color="secondary">{p.size}</Text>}
                          <Text type="supporting">
                            {low.price === high.price ? `${usd.format(low.price)} at ${p.offers.length} ${p.offers.length === 1 ? "store" : "stores"}`
                              : `${usd.format(low.price)}–${usd.format(high.price)} across ${p.offers.length} stores`}
                          </Text>
                        </VStack>
                      </HStack>
                    </ClickableCard>
                  );
                })}
              </Grid>
            </VStack>
          </VStack>
        )
      )}
    </VStack>
  );
}

function Comparison({ product, storeById, totalStores }: { product: LocalProduct; storeById: Map<string, LocalStore>; totalStores: number }) {
  const low = product.offers[0];
  const high = product.offers[product.offers.length - 1];
  const save = high.price - low.price;
  const best = storeById.get(low.storeId);
  const rows = product.offers.map((o, i) => ({ ...o, rank: i + 1, store: storeById.get(o.storeId) }));
  return (
    <Card padding={6}>
      <VStack gap={4}>
        <HStack gap={4} vAlign="center" wrap="wrap">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {product.image && <img src={product.image} alt={product.name} width={96} height={96} style={{ objectFit: "contain", borderRadius: "var(--radius-element)", background: "var(--color-on-dark)" }} />}
          <VStack gap={1}>
            <Heading level={2}>{product.name}</Heading>
            <Text color="secondary">{[product.brand, product.size].filter(Boolean).join(" · ")}</Text>
            {best && (
              <Text type="large">
                Cheapest: <Text weight="semibold">{usd.format(low.price)}</Text> at {best.banner} {best.name}
                {save > 0.005 ? `, ${usd.format(save)} less than the priciest nearby store.` : ". Same price at every store that has it."}
              </Text>
            )}
          </VStack>
        </HStack>
        <Table data={rows} idKey="storeId" density="compact" columns={[
          { key: "rank", header: "#", renderCell: (r) => <Text>{r.rank}</Text> },
          { key: "store", header: "Store", renderCell: (r) => (
            <VStack gap={0.5}>
              <Text weight="semibold">{r.store ? `${r.store.banner} · ${r.store.name}` : r.storeId}</Text>
              {r.store && <Text type="supporting" color="secondary">{r.store.address}, {r.store.city}</Text>}
            </VStack>
          ) },
          { key: "price", header: "Price today", align: "end", renderCell: (r) => (
            <HStack gap={2} vAlign="center" style={{ justifyContent: "flex-end" }}>
              {r.isPromo && <Badge label={`Sale, was ${usd.format(r.regular)}`} variant="green" />}
              <Text weight={r.rank === 1 ? "bold" : "normal"}>{usd.format(r.price)}</Text>
            </HStack>
          ) },
        ]} />
        {product.offers.length < totalStores && (
          <Text type="supporting" color="secondary">
            Didn’t come up in the search at {totalStores - product.offers.length} of the {totalStores} nearby stores: they may not carry it, or list it under another name.
          </Text>
        )}
      </VStack>
    </Card>
  );
}
