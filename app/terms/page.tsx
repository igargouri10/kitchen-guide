import type { Metadata } from "next";
import { Text } from "@astryxdesign/core/Text";
import { VStack } from "@astryxdesign/core/Stack";
import PageHeader from "@/components/PageHeader";

export const metadata: Metadata = { title: "Terms" };

// Draft for the owner to review.
export default function Terms() {
  return (
    <VStack gap={4}>
      <PageHeader title="Terms">Kitchen Guide is a free portfolio project, offered as is.</PageHeader>
      <Text as="p">
        Prices are what one sampled store charged on the day shown. They can be out of date or wrong, and
        stores may charge differently. Check the store before you rely on a price.
      </Text>
      <Text as="p">
        Recipes list common allergens, but always check the labels of what you buy. Kitchen Guide is not
        affiliated with Kroger or any store. There are no payments and no fees.
      </Text>
      <Text as="p">
        Accounts are optional and only needed to upload receipts. Kitchen Guide is not directed to children:
        you must be 13 or older to create an account. Upload only your own receipts, and none that show
        card numbers or other sensitive details. Prices you submit may be combined with other shoppers&apos;
        prices and shown without your name. You can download your data or delete your account at any time.
      </Text>
    </VStack>
  );
}
