import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import RecipeView from "@/components/RecipeView";
import { getRecipe, getRecipeSlugs } from "@/lib/recipes";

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
    <article aria-labelledby="recipe-title">
      <p className="breadcrumb">
        <Link href="/recipes">Recipes</Link> / <Link href={`/recipes#${recipe.cuisine.slug}`}>{recipe.cuisine.name}</Link>
      </p>
      <h1 id="recipe-title">{recipe.title}</h1>
      {recipe.description && <p className="lede">{recipe.description}</p>}
      <RecipeView recipe={recipe} />
    </article>
  );
}
