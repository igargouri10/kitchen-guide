import type { Metadata } from "next";
import { Text } from "@astryxdesign/core/Text";
import GroceryList from "@/components/plan/GroceryList";
import { GROCERY, getPlanRecipes, getPriceTable } from "@/lib/planData";

export const revalidate = 3600;
export const metadata: Metadata = {
  title: "Shopping list",
  description: "Everything for this week’s dinners on one list, grouped by aisle.",
};

export default async function GroceriesPage() {
  const [recipes, table] = await Promise.all([getPlanRecipes(), getPriceTable()]);
  if (!recipes) return <Text role="status">The shopping list is unavailable right now. Please try again later.</Text>;
  return <GroceryList recipes={recipes} table={table} map={GROCERY} />;
}
