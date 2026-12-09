import type { Metadata } from "next";
import { VStack } from "@astryxdesign/core/Stack";
import PageHeader from "@/components/PageHeader";
import ReceiptsTool from "@/components/ReceiptsTool";

export const metadata: Metadata = {
  title: "Receipts",
  description: "Upload a grocery receipt, check the prices we read, and add them to the shared price data.",
};

export default function ReceiptsPage() {
  return (
    <VStack gap={6}>
      <PageHeader title="Receipts">
        Upload a photo of a grocery receipt. We read it, you check every line, and the prices you
        confirm help other shoppers once enough people agree.
      </PageHeader>
      <ReceiptsTool />
    </VStack>
  );
}
