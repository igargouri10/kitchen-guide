"use client";

import { useState, useSyncExternalStore } from "react";
import StepPlayer from "./StepPlayer";
import type { RecipeDetail } from "@/lib/recipes";
import { displayText, formatQty, type UnitSystem } from "@/lib/units";

const SYSTEMS: Array<{ value: UnitSystem; label: string }> = [
  { value: "as-written", label: "As written" },
  { value: "metric", label: "Metric" },
  { value: "us", label: "US" },
];
const PREF_KEY = "kg.unitSystem";
const PREF_EVENT = "kg-unit-system";

// Unit choice is remembered on this device only (no account needed). Storage may be blocked.
function readPref(): UnitSystem {
  try {
    const saved = localStorage.getItem(PREF_KEY);
    if (SYSTEMS.some((s) => s.value === saved)) return saved as UnitSystem;
  } catch { /* ignore */ }
  return "as-written";
}
function writePref(s: UnitSystem) {
  try { localStorage.setItem(PREF_KEY, s); } catch { /* ignore */ }
  window.dispatchEvent(new Event(PREF_EVENT));
}
function subscribe(onChange: () => void) {
  window.addEventListener(PREF_EVENT, onChange);
  window.addEventListener("storage", onChange);
  return () => {
    window.removeEventListener(PREF_EVENT, onChange);
    window.removeEventListener("storage", onChange);
  };
}

export default function RecipeView({ recipe }: { recipe: RecipeDetail }) {
  const system = useSyncExternalStore(subscribe, readPref, () => "as-written" as UnitSystem);
  const [servings, setServings] = useState(recipe.servings);
  const chooseSystem = writePref;

  const scale = servings / recipe.servings;
  const total = (recipe.prep_minutes ?? 0) + (recipe.cook_minutes ?? 0);

  return (
    <>
      <dl className="facts">
        <div><dt>Prep</dt><dd>{recipe.prep_minutes ?? 0} min</dd></div>
        <div><dt>Cook</dt><dd>{recipe.cook_minutes ?? 0} min</dd></div>
        <div><dt>Total</dt><dd>{total} min</dd></div>
        {recipe.diet_tags.length > 0 && <div><dt>Diet</dt><dd>{recipe.diet_tags.join(", ")}</dd></div>}
        {recipe.allergens.length > 0 && <div><dt>Contains</dt><dd>{recipe.allergens.join(", ")}</dd></div>}
      </dl>

      <section aria-labelledby="ingredients-title" className="ingredients">
        <h2 id="ingredients-title">Ingredients</h2>
        <div className="controls">
          <fieldset className="segmented">
            <legend>Units</legend>
            {SYSTEMS.map((s) => (
              <label key={s.value}>
                <input type="radio" name="units" value={s.value}
                  checked={system === s.value} onChange={() => chooseSystem(s.value)} />
                {s.label}
              </label>
            ))}
          </fieldset>
          <div className="servings">
            <span id="servings-label">Servings</span>
            <button type="button" aria-label="Fewer servings" aria-describedby="servings-label"
              onClick={() => setServings((n) => Math.max(1, n - 1))} disabled={servings <= 1}>−</button>
            <output aria-live="polite" aria-labelledby="servings-label">{servings}</output>
            <button type="button" aria-label="More servings" aria-describedby="servings-label"
              onClick={() => setServings((n) => Math.min(24, n + 1))} disabled={servings >= 24}>+</button>
          </div>
        </div>
        <ul className="ingredient-list">
          {recipe.ingredients.map((i) => (
            <li key={i.name}>
              <span className="qty">{displayText(formatQty(i, system, scale))}</span>{" "}
              <span>{i.name}</span>
              {i.note && <span className="note">, {i.note}</span>}
              {i.optional && <span className="note"> (optional)</span>}
            </li>
          ))}
        </ul>
        {system === "metric" && (
          <p className="hint">Dry ingredients measured by cup are shown in grams, using typical densities.</p>
        )}
      </section>

      <StepPlayer steps={recipe.steps} recipeTitle={recipe.title} />
    </>
  );
}
