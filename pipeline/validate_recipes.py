"""Validate starter recipe JSON files (content/recipes/<cuisine>/<slug>.json).

Exit 1 with a list of problems if any file is invalid. Pure stdlib so it runs anywhere.
"""
from __future__ import annotations

import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent / "content" / "recipes"
CUISINES = {"italian", "mexican", "indian", "tunisian", "american"}
UNITS = {"g", "kg", "oz", "lb", "ml", "l", "tsp", "tbsp", "cup", "fl oz",
         "each", "clove", "pinch", "can"}
DIETS = {"vegetarian", "vegan", "gluten-free", "dairy-free"}
ALLERGENS = {"milk", "egg", "wheat", "soy", "peanut", "tree-nut", "fish", "shellfish", "sesame"}
SLUG_RE = re.compile(r"^[a-z0-9]+(-[a-z0-9]+)*$")
NAME_RE = re.compile(r"^[a-z][a-z0-9 '\-]*[a-z0-9]$")
YT_RE = re.compile(r"^[A-Za-z0-9_-]{11}$")
KEYS = {"slug", "cuisine", "title", "description", "servings", "prep_minutes", "cook_minutes",
        "diet_tags", "allergens", "ingredients", "steps", "video"}


def check(path: Path, data: dict) -> list[str]:
    e: list[str] = []
    missing, extra = KEYS - data.keys(), data.keys() - KEYS
    if missing: e.append(f"missing keys {sorted(missing)}")
    if extra: e.append(f"unknown keys {sorted(extra)}")
    if e: return e
    if not SLUG_RE.match(data["slug"]) or path.stem != data["slug"]:
        e.append("slug must be lowercase-hyphen and match the file name")
    if data["cuisine"] not in CUISINES or path.parent.name != data["cuisine"]:
        e.append("cuisine must be valid and match the folder")
    if not (3 <= len(data["title"]) <= 80): e.append("title length 3-80")
    if not (20 <= len(data["description"]) <= 300): e.append("description length 20-300")
    if not (isinstance(data["servings"], int) and 1 <= data["servings"] <= 12): e.append("servings 1-12")
    for k in ("prep_minutes", "cook_minutes"):
        if not (isinstance(data[k], int) and 0 <= data[k] <= 600): e.append(f"{k} 0-600")
    if not set(data["diet_tags"]) <= DIETS: e.append(f"diet_tags not in {sorted(DIETS)}")
    if not set(data["allergens"]) <= ALLERGENS: e.append(f"allergens not in {sorted(ALLERGENS)}")
    if "vegan" in data["diet_tags"] and ({"milk", "egg", "fish", "shellfish"} & set(data["allergens"])):
        e.append("vegan recipe lists an animal allergen")
    if "gluten-free" in data["diet_tags"] and "wheat" in data["allergens"]:
        e.append("gluten-free recipe lists wheat")
    ings = data["ingredients"]
    if not (3 <= len(ings) <= 25): e.append("3-25 ingredients")
    names = [i.get("name") for i in ings]
    if len(set(names)) != len(names): e.append("duplicate ingredient names (merge them)")
    for i in ings:
        if set(i) != {"name", "amount", "unit", "note", "optional"}:
            e.append(f"ingredient keys wrong: {i}"); continue
        if not NAME_RE.match(i["name"] or ""): e.append(f"ingredient name must be lowercase: {i['name']!r}")
        if i["unit"] not in UNITS: e.append(f"{i['name']}: unit {i['unit']!r} not allowed")
        if not (isinstance(i["amount"], (int, float)) and 0 < i["amount"] <= 5000):
            e.append(f"{i['name']}: amount must be > 0")
        if i["unit"] == "can" and not i["note"]: e.append(f"{i['name']}: can needs size in note")
        if not isinstance(i["optional"], bool): e.append(f"{i['name']}: optional must be bool")
    steps = data["steps"]
    if not (3 <= len(steps) <= 15): e.append("3-15 steps")
    for n, s in enumerate(steps, 1):
        if set(s) != {"body", "timer_minutes"}: e.append(f"step {n} keys wrong"); continue
        if not (10 <= len(s["body"]) <= 600): e.append(f"step {n} body length 10-600")
        t = s["timer_minutes"]
        if t is not None and not (isinstance(t, (int, float)) and 0 < t <= 480):
            e.append(f"step {n} timer_minutes")
    v = data["video"]
    if v is not None:
        if set(v) != {"yt_video_id", "step_starts"} or not YT_RE.match(v.get("yt_video_id", "")):
            e.append("video must be {yt_video_id (11 chars), step_starts}")
        elif len(v["step_starts"]) != len(steps) or any(
                (s is not None and (not isinstance(s, int) or s < 0)) for s in v["step_starts"]):
            e.append("video.step_starts: one int >= 0 (or null) per step")
    return e


def main() -> int:
    files = sorted(ROOT.glob("*/*.json"))
    problems, slugs = [], {}
    for f in files:
        try:
            data = json.loads(f.read_text())
        except json.JSONDecodeError as ex:
            problems.append(f"{f}: invalid JSON: {ex}"); continue
        for p in check(f, data):
            problems.append(f"{f.relative_to(ROOT)}: {p}")
        if data.get("slug") in slugs:
            problems.append(f"{f.relative_to(ROOT)}: duplicate slug (also {slugs[data['slug']]})")
        slugs[data.get("slug")] = f.relative_to(ROOT)
    counts = {c: len(list((ROOT / c).glob("*.json"))) for c in sorted(CUISINES)}
    print(f"{len(files)} recipes {counts}")
    for p in problems: print("ERROR", p)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
