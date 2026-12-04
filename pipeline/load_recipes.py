"""Load starter recipes (content/recipes/**.json) into Supabase.

* Quantities are stored in base units (g, ml, each); the unit the recipe was written in is kept as
  `display_unit` so "as written" display is exact.
* Ingredient densities / liquid flags come from content/ingredients.csv (unknown -> NULL density).
* Idempotent: recipes are upserted by slug, their steps and ingredients replaced in one transaction.

Usage: SUPABASE_DB_URL=... python pipeline/load_recipes.py [--dry-run]
"""
from __future__ import annotations

import argparse
import csv
import json
import os
import sys
from pathlib import Path

from validate_recipes import ROOT as RECIPES_DIR, check

CONTENT = RECIPES_DIR.parent
CUISINE_NAMES = {"italian": "Italian", "mexican": "Mexican", "indian": "Indian",
                 "tunisian": "Tunisian & North African", "american": "American"}

# unit -> (base_unit, factor)
TO_BASE = {
    "g": ("g", 1.0), "kg": ("g", 1000.0), "oz": ("g", 28.3495), "lb": ("g", 453.592),
    "ml": ("ml", 1.0), "l": ("ml", 1000.0), "tsp": ("ml", 4.92892), "tbsp": ("ml", 14.7868),
    "cup": ("ml", 236.588), "fl oz": ("ml", 29.5735), "pinch": ("ml", 0.308),
    "each": ("each", 1.0), "clove": ("each", 1.0), "can": ("each", 1.0),
}


def to_base(amount: float, unit: str) -> tuple[float, str]:
    base, factor = TO_BASE[unit]
    return round(amount * factor, 3), base


def load_densities(path: Path = CONTENT / "ingredients.csv") -> dict[str, tuple[float | None, bool]]:
    out: dict[str, tuple[float | None, bool]] = {}
    if not path.exists():
        return out
    with path.open() as f:
        for row in csv.DictReader(r for r in f if not r.startswith("#")):
            d = row["density_g_per_ml"].strip()
            out[row["name"].strip()] = (float(d) if d else None, row["is_liquid"].strip() == "true")
    return out


def read_recipes() -> list[dict]:
    recipes, problems = [], []
    for f in sorted(RECIPES_DIR.glob("*/*.json")):
        data = json.loads(f.read_text())
        problems += [f"{f.name}: {p}" for p in check(f, data)]
        recipes.append(data)
    if problems:
        raise SystemExit("invalid recipes:\n" + "\n".join(problems))
    return recipes


def load(conn, recipes: list[dict], densities: dict) -> dict[str, int]:
    stats = {"recipes": 0, "steps": 0, "ingredients": 0}
    with conn.cursor() as cur:
        for slug, name in CUISINE_NAMES.items():
            cur.execute("""insert into app.cuisines (slug, name) values (%s, %s)
                           on conflict (slug) do update set name = excluded.name""", (slug, name))
        names = sorted({i["name"] for r in recipes for i in r["ingredients"]})
        for n in names:
            dens, liquid = densities.get(n, (None, False))
            cur.execute("""insert into marts.dim_ingredient (name, density_g_per_ml, is_liquid)
                           values (%s, %s, %s)
                           on conflict (name) do update
                             set density_g_per_ml = excluded.density_g_per_ml,
                                 is_liquid = excluded.is_liquid""", (n, dens, liquid))
        for r in recipes:
            v = r["video"] or {}
            cur.execute(
                """insert into app.recipes (cuisine_id, slug, title, description, servings,
                       prep_minutes, cook_minutes, diet_tags, allergens, yt_video_id, updated_at)
                   select c.id, %(slug)s, %(title)s, %(description)s, %(servings)s, %(prep_minutes)s,
                          %(cook_minutes)s, %(diet_tags)s, %(allergens)s, %(yt)s, now()
                   from app.cuisines c where c.slug = %(cuisine)s
                   on conflict (slug) do update set
                     cuisine_id = excluded.cuisine_id, title = excluded.title,
                     description = excluded.description, servings = excluded.servings,
                     prep_minutes = excluded.prep_minutes, cook_minutes = excluded.cook_minutes,
                     diet_tags = excluded.diet_tags, allergens = excluded.allergens,
                     yt_video_id = excluded.yt_video_id, updated_at = now()
                   returning id""",
                {**r, "yt": v.get("yt_video_id")})
            recipe_id = cur.fetchone()[0]
            cur.execute("delete from app.recipe_steps where recipe_id = %s", (recipe_id,))
            cur.execute("delete from app.recipe_ingredients where recipe_id = %s", (recipe_id,))
            starts = v.get("step_starts") or [None] * len(r["steps"])
            for n, (s, start) in enumerate(zip(r["steps"], starts), 1):
                cur.execute(
                    """insert into app.recipe_steps (recipe_id, step_no, body, timer_minutes,
                           yt_video_id, yt_start_s)
                       values (%s, %s, %s, %s, %s, %s)""",
                    (recipe_id, n, s["body"], s["timer_minutes"],
                     v.get("yt_video_id") if start is not None else None, start))
                stats["steps"] += 1
            for order, i in enumerate(r["ingredients"]):
                qty, base = to_base(i["amount"], i["unit"])
                cur.execute(
                    """insert into app.recipe_ingredients (recipe_id, ingredient_id, qty_base,
                           base_unit, display_unit, note, optional, sort_order)
                       select %s, d.id, %s, %s, %s, %s, %s, %s
                       from marts.dim_ingredient d where d.name = %s""",
                    (recipe_id, qty, base, i["unit"], i["note"], i["optional"], order, i["name"]))
                stats["ingredients"] += 1
            stats["recipes"] += 1
    conn.commit()
    return stats


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description="Load starter recipes into Supabase")
    p.add_argument("--dry-run", action="store_true", help="validate and convert only")
    args = p.parse_args(argv)
    recipes = read_recipes()
    densities = load_densities()
    names = {i["name"] for r in recipes for i in r["ingredients"]}
    unknown = sorted(n for n in names if n not in densities)
    print(f"{len(recipes)} recipes, {len(names)} ingredients, {len(unknown)} without density row")
    if args.dry_run:
        return 0
    db_url = os.environ.get("SUPABASE_DB_URL") or os.environ.get("DATABASE_URL")
    if not db_url:
        raise SystemExit("SUPABASE_DB_URL not set")
    import psycopg
    with psycopg.connect(db_url, connect_timeout=15) as conn:
        print(load(conn, recipes, densities))
    return 0


if __name__ == "__main__":
    sys.exit(main())
