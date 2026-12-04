import type { Metadata } from "next";
import Link from "next/link";
import { getCuisineSections, totalMinutes } from "@/lib/recipes";

export const revalidate = 3600;
export const metadata: Metadata = { title: "Recipes by cuisine" };

export default async function RecipesPage() {
  const sections = await getCuisineSections();
  return (
    <section aria-labelledby="recipes-title">
      <h1 id="recipes-title">Recipes by cuisine</h1>
      {!sections ? (
        <p role="status">Recipes are unavailable right now. Please try again later.</p>
      ) : (
        <>
          <nav aria-label="Cuisines" className="chip-row">
            {sections.map((c) => (
              <a key={c.slug} href={`#${c.slug}`} className="chip">{c.name}</a>
            ))}
          </nav>
          {sections.map((c) => (
            <section key={c.slug} aria-labelledby={c.slug} className="cuisine">
              <h2 id={c.slug}>{c.name}</h2>
              <ul className="card-grid">
                {c.recipes.map((r) => (
                  <li key={r.slug} className="card">
                    <h3><Link href={`/recipes/${r.slug}`}>{r.title}</Link></h3>
                    {r.description && <p>{r.description}</p>}
                    <p className="meta">
                      {totalMinutes(r)} min
                      {r.diet_tags.length > 0 && <> · {r.diet_tags.join(", ")}</>}
                    </p>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </>
      )}
    </section>
  );
}
