import type { Metadata } from "next";
import { VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import PageHeader from "@/components/PageHeader";
import LocalPrices from "@/components/LocalPrices";
import { STATES } from "@/lib/places";

export const metadata: Metadata = {
  title: "Grocery prices near you",
  description: "Enter your ZIP code or city and compare grocery prices at the supermarkets near you.",
};

export default function PricesPage() {
  return (
    <VStack gap={6}>
      <PageHeader title="Prices near you">
        Enter your ZIP code, or pick your state and city. Then search any grocery item and see what
        each supermarket near you charges for it today.
      </PageHeader>
      <LocalPrices states={STATES} />
      <Text type="supporting" color="secondary">
        Prices come live from the Kroger Public API, so we can compare Kroger-family stores only (Kroger,
        Fry’s, Ralphs, King Soopers, Smith’s, Fred Meyer, QFC, Harris Teeter, Food 4 Less and others).
        Walmart, Target and other chains don’t offer their prices publicly. Your ZIP or city is used only to
        find nearby stores and is remembered in this browser, not on our servers.
      </Text>
    </VStack>
  );
}
