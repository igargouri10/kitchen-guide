import type { Metadata } from "next";
import { Heading, Text } from "@astryxdesign/core/Text";
import { VStack, HStack } from "@astryxdesign/core/Stack";
import { Token } from "@astryxdesign/core/Token";
import { List, ListItem } from "@astryxdesign/core/List";
import PageHeader from "@/components/PageHeader";
import OnlineRecipeSearch from "@/components/OnlineRecipeSearch";
import { getCuisineSections, totalMinutes } from "@/lib/recipes";

export const revalidate = 3600;
export const metadata: Metadata = { title: "Recipes by cuisine" };

export default async function RecipesPage() {
  const sections = await getCuisineSections();
  return (
    <VStack gap={8}>
      <PageHeader title="Recipes by cuisine">
        Fifty home-cooking recipes from five kitchens. Open one to scale it, switch between cups
        and grams, and cook along one step at a time.
      </PageHeader>
      {!sections ? (
        <Text role="status">Recipes are unavailable right now. Please try again later.</Text>
      ) : (
        <>
          <HStack gap={2} wrap="wrap" role="navigation" aria-label="Cuisines">
            {sections.map((c) => <Token key={c.slug} label={c.name} href={`#${c.slug}`} />)}
            <Token label="Find more online" href="#online" />
          </HStack>
          {sections.map((c) => (
            <section key={c.slug} id={c.slug} aria-label={c.name}>
              <VStack gap={3}>
                <Heading level={2}>{c.name}</Heading>
                <List hasDividers>
                  {c.recipes.map((r) => (
                    <ListItem key={r.slug} href={`/recipes/${r.slug}`}
                      label={<Text weight="semibold">{r.title}</Text>}
                      description={<Text type="supporting" color="secondary">{r.description}</Text>}
                      endContent={
                        <Text type="supporting" color="secondary">
                          {totalMinutes(r)} min{r.diet_tags.length > 0 ? ` · ${r.diet_tags.join(", ")}` : ""}
                        </Text>
                      } />
                  ))}
                </List>
              </VStack>
            </section>
          ))}
        </>
      )}
      <OnlineRecipeSearch />
    </VStack>
  );
}
