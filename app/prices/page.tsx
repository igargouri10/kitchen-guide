import type { Metadata } from "next";
import { VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import PageHeader from "@/components/PageHeader";
import PriceExplorer from "@/components/PriceExplorer";
import { STARTER_SEARCHES } from "@/lib/prices";

export const metadata: Metadata = {
  title: "Grocery prices by state",
  description: "Search a grocery item and see where in the U.S. it costs the least today.",
};

export default function PricesPage() {
  return (
    <VStack gap={6}>
      <PageHeader title="Where is it cheapest?">
        Search a grocery item to compare today’s shelf price across U.S. states. Prices are
        collected every day from Kroger-family stores (Kroger, Ralphs, Fred Meyer, King Soopers and others).
      </PageHeader>
      <PriceExplorer starters={STARTER_SEARCHES} />
      <Text type="supporting" color="secondary">
        How to read this: we check about 20 stores, one in each Kroger-family market, so a state’s price
        is what its sampled store charged, not an average for the whole state. States without a
        sampled store are left blank. Prices that look like errors
        (for example, ten times the usual price) are set aside automatically before they reach this page.
      </Text>
    </VStack>
  );
}
