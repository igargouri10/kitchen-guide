import type { Metadata } from "next";
import { VStack } from "@astryxdesign/core/Stack";
import { Text } from "@astryxdesign/core/Text";
import PageHeader from "@/components/PageHeader";
import PantryTool from "@/components/PantryTool";
import { getPantryRecipes } from "@/lib/recipes";

export const revalidate = 3600;
export const metadata: Metadata = {
  title: "Cook from what I have",
  description: "Type what’s in your kitchen and see which recipes you can make, and what you’d still need.",
};

export default async function PantryPage() {
  const recipes = await getPantryRecipes();
  return (
    <VStack gap={6}>
      <PageHeader title="Cook from what I have">
        Tell us what’s in your fridge and cupboards. We’ll show the recipes you can make now, and
        for the rest, exactly what you’d still need to buy.
      </PageHeader>
      {recipes ? (
        <PantryTool recipes={recipes} />
      ) : (
        <Text role="status">Recipes are unavailable right now. Please try again later.</Text>
      )}
      <Text type="supporting" color="secondary">
        Your list stays in this browser. It isn’t sent anywhere or tied to an account.
      </Text>
    </VStack>
  );
}
