import type { Metadata } from "next";
import { Center } from "@astryxdesign/core/Center";
import { Text } from "@astryxdesign/core/Text";
import PlanSetup from "@/components/plan/PlanSetup";
import { GROCERY, getPlanRecipes, getPriceTable, storesByState } from "@/lib/planData";

export const revalidate = 3600;
export const metadata: Metadata = {
  title: "Plan your week",
  description: "A few quick questions, then a week of dinners and one priced shopping list.",
};

export default async function SetupPage() {
  const [recipes, table] = await Promise.all([getPlanRecipes(), getPriceTable()]);
  if (!recipes) return <Text role="status">The planner is unavailable right now. Please try again later.</Text>;
  return (
    <Center>
      <PlanSetup recipes={recipes} table={table} map={GROCERY} stores={storesByState(table)} />
    </Center>
  );
}
