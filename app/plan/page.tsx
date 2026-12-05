import type { Metadata } from "next";
import { Text } from "@astryxdesign/core/Text";
import PlanView from "@/components/plan/PlanView";
import { GROCERY, getPlanRecipes, getPriceTable } from "@/lib/planData";

export const revalidate = 3600;
export const metadata: Metadata = {
  title: "Your week",
  description: "A week of dinners picked for your budget, priced at real grocery store prices.",
};

export default async function PlanPage() {
  const [recipes, table] = await Promise.all([getPlanRecipes(), getPriceTable()]);
  if (!recipes) return <Text role="status">The planner is unavailable right now. Please try again later.</Text>;
  return <PlanView recipes={recipes} table={table} map={GROCERY} />;
}
