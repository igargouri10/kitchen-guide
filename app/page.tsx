import Link from "next/link";

export default function Home() {
  return (
    <section aria-labelledby="home-title">
      <h1 id="home-title">Kitchen Guide</h1>
      <p className="lede">Grocery prices, recipes by cuisine, and cooking from what you have.</p>
      <ul className="home-links">
        <li>
          <Link href="/recipes">Browse 50 recipes</Link> from Italian, Mexican, Indian, Tunisian and
          American kitchens, with step-by-step guidance in metric or US units.
        </li>
      </ul>
    </section>
  );
}
