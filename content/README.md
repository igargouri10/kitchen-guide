# Starter recipe content

One JSON file per recipe: `content/recipes/<cuisine>/<slug>.json`. Original text written for this project.
Validate with: `python3 pipeline/validate_recipes.py` (also runs in CI). Load with `pipeline/load_recipes.py`.

## Format
```json
{
  "slug": "spaghetti-aglio-e-olio",          // lowercase-hyphen, unique, matches file name
  "cuisine": "italian",                      // italian | mexican | indian | tunisian | american
  "title": "Spaghetti Aglio e Olio",
  "description": "One or two sentences.",
  "servings": 4,
  "prep_minutes": 10,
  "cook_minutes": 15,
  "diet_tags": ["vegetarian", "vegan"],       // subset of: vegetarian, vegan, gluten-free, dairy-free
  "allergens": ["wheat"],                    // subset of: milk, egg, wheat, soy, peanut, tree-nut, fish, shellfish, sesame
  "ingredients": [
    {"name": "spaghetti", "amount": 450, "unit": "g", "note": null, "optional": false},
    {"name": "garlic", "amount": 6, "unit": "clove", "note": "thinly sliced", "optional": false}
  ],
  "steps": [
    {"body": "Bring a large pot of well-salted water to a boil.", "timer_minutes": null}
  ],
  "video": null                              // filled later: {"yt_video_id": "...", "step_starts": [0, 45, ...]}
}
```
Units: g, kg, oz, lb, ml, l, tsp, tbsp, cup, fl oz, each, clove, pinch, can (with the can size in `note`, e.g. "14.5 oz can").
