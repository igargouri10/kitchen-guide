"use client";

import { useMemo, useRef, useState } from "react";
import { Typeahead } from "@astryxdesign/core/Typeahead";
import type { SearchableItem, SearchSource } from "@astryxdesign/core/Typeahead";
import { Button } from "@astryxdesign/core/Button";
import { Card } from "@astryxdesign/core/Card";
import { Heading, Text } from "@astryxdesign/core/Text";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Table } from "@astryxdesign/core/Table";
import { Token } from "@astryxdesign/core/Token";
import { Grid } from "@astryxdesign/core/Grid";
import StateTileMap from "./StateTileMap";
import type { PriceProduct, RegionPrice } from "@/lib/prices";

type ProductItem = SearchableItem<PriceProduct>;

const usd = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const toItem = (p: PriceProduct): ProductItem => ({ id: p.product_id, label: p.name, auxiliaryData: p });

async function fetchProducts(q: string, signal?: AbortSignal): Promise<ProductItem[]> {
  const res = await fetch(`/api/prices/search?q=${encodeURIComponent(q)}`, { signal });
  if (!res.ok) return [];
  return ((await res.json()) as PriceProduct[]).map(toItem);
}

function makeSource(): SearchSource<ProductItem> {
  let controller: AbortController | null = null;
  return {
    cancel() { controller?.abort(); },
    async search(query) {
      controller?.abort();
      controller = new AbortController();
      try { return await fetchProducts(query, controller.signal); } catch { return []; }
    },
    bootstrap: () => [],
  };
}

export default function PriceExplorer({ starters }: { starters: string[] }) {
  const source = useMemo(() => makeSource(), []);
  const [product, setProduct] = useState<ProductItem | null>(null);
  const [rows, setRows] = useState<RegionPrice[] | null>(null);
  const [status, setStatus] = useState<"idle" | "loading" | "error">("idle");

  const latest = useRef(0);

  // Load the state-by-state prices for the chosen product. Only the newest request may update the page.
  function choose(item: ProductItem | null) {
    setProduct(item);
    if (!item) { setRows(null); setStatus("idle"); return; }
    const ticket = ++latest.current;
    setStatus("loading");
    fetch(`/api/prices/regions?product=${encodeURIComponent(item.id)}`)
      .then((r) => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
      .then((data: RegionPrice[]) => { if (ticket === latest.current) { setRows(data); setStatus("idle"); } })
      .catch(() => { if (ticket === latest.current) setStatus("error"); });
  }

  // A starter button picks the best match for an everyday word, like "milk".
  async function pickStarter(word: string) {
    const items = await fetchProducts(word).catch(() => []);
    if (items[0]) choose(items[0]);
  }

  const priced = (rows ?? []).filter((r) => r.region);
  const cheapest = priced[0];
  const priciest = priced[priced.length - 1];

  return (
    <VStack gap={6}>
      <VStack gap={3}>
        <Typeahead<ProductItem>
          label="Search a grocery item"
          description="Type at least two letters, for example “milk” or “olive oil”."
          placeholder="Search groceries"
          startIcon="search"
          searchSource={source}
          minQueryLength={2}
          value={product}
          onChange={choose}
          emptySearchText="No product with that name in our price data"
          width="100%"
        />
        <HStack gap={2} wrap="wrap" vAlign="center">
          <Text type="supporting" color="secondary">Or try:</Text>
          {starters.map((s) => (
            <Button key={s} label={s} size="sm" variant="secondary" onClick={() => pickStarter(s)} />
          ))}
        </HStack>
      </VStack>

      {status === "error" && (
        <Text role="alert" color="secondary">Prices could not be loaded. Please try again.</Text>
      )}

      {product && rows && status !== "error" && (
        <VStack gap={5}>
          <VStack gap={2}>
            <Heading level={2}>{product.label}</Heading>
            {cheapest && priciest ? (
              <Text type="large" color="secondary" aria-live="polite">
                {priced.length === 1
                  ? `Seen in one state so far: ${usd.format(cheapest.cheapest_price)} in ${cheapest.region}.`
                  : cheapest.cheapest_price === priciest.cheapest_price
                    ? `Same price, ${usd.format(cheapest.cheapest_price)}, in all ${priced.length} states where it was seen.`
                    : `Cheapest in ${cheapest.region} at ${usd.format(cheapest.cheapest_price)}. ` +
                      `Most expensive in ${priciest.region} at ${usd.format(priciest.cheapest_price)}: ` +
                      `${usd.format(priciest.cheapest_price - cheapest.cheapest_price)} more for the same item.`}
              </Text>
            ) : (
              <Text color="secondary">No state has a price for this item yet.</Text>
            )}
          </VStack>

          <Grid columns={{ minWidth: 320 }} gap={6}>
            <Card padding={4}>
              <VStack gap={3}>
                <StateTileMap productName={product.label}
                  prices={priced.map((r) => ({ state: r.region!, price: r.cheapest_price, label: usd.format(r.cheapest_price) }))} />
                <HStack gap={2} vAlign="center">
                  <Text type="supporting" color="secondary">Darker tile = cheaper. Blank = no store sampled there.</Text>
                </HStack>
              </VStack>
            </Card>
            <Table<RegionPrice>
              data={priced}
              idKey={(r) => `${r.region}-${r.chain}`}
              density="compact"
              columns={[
                { key: "region", header: "State" },
                { key: "store", header: "Store", renderCell: (r) => [r.banner ?? r.chain, r.city].filter(Boolean).join(", ") },
                {
                  key: "price", header: "Price", align: "end",
                  renderCell: (r) => (
                    <HStack gap={1} vAlign="center" hAlign="end">
                      {r.is_promo && <Token label="Sale" size="sm" />}
                      <Text weight="semibold">{usd.format(r.cheapest_price)}</Text>
                    </HStack>
                  ),
                },
                { key: "observed_date", header: "Last checked" },
              ]}
            />
          </Grid>
        </VStack>
      )}
    </VStack>
  );
}
