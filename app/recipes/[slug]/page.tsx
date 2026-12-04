import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Breadcrumbs, BreadcrumbItem } from "@astryxdesign/core/Breadcrumbs";
import { VStack } from "@astryxdesign/core/Stack";
import PageHeader from "@/components/PageHeader";
import RecipeView from "@/components/RecipeView";
import { getRecipe, getRecipeSlugs } from "@/lib/recipes";
import { REVIEWED_VIDEO_SLUGS } from "@/lib/videos";

export const revalidate = 3600;

export async function generateStaticParams() {
  return (await getRecipeSlugs()).map((slug) => ({ slug }));
}

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const recipe = await getRecipe((await params).slug);
  return recipe ? { title: recipe.title, description: recipe.description ?? undefined } : {};
}

export default async function RecipePage({ params }: Props) {
  const recipe = await getRecipe((await params).slug);
  if (!recipe) notFound();
  return (
    <VStack gap={6}>
      <Breadcrumbs label="Breadcrumb">
        <BreadcrumbItem href="/recipes">Recipes</BreadcrumbItem>
        <BreadcrumbItem href={`/recipes#${recipe.cuisine.slug}`}>{recipe.cuisine.name}</BreadcrumbItem>
        <BreadcrumbItem>{recipe.title}</BreadcrumbItem>
      </Breadcrumbs>
      <PageHeader title={recipe.title}>{recipe.description}</PageHeader>
      <RecipeView recipe={recipe} allowVideo={REVIEWED_VIDEO_SLUGS.has(recipe.slug)} />
    </VStack>
  );
}
