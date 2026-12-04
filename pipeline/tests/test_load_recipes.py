import pytest

import load_recipes as lr


@pytest.mark.parametrize("amount,unit,expected", [
    (1, "cup", (236.588, "ml")),
    (2, "tbsp", (29.574, "ml")),
    (1, "lb", (453.592, "g")),
    (1.5, "kg", (1500.0, "g")),
    (3, "clove", (3.0, "each")),
    (1, "can", (1.0, "each")),
])
def test_to_base(amount, unit, expected):
    assert lr.to_base(amount, unit) == expected


def test_every_allowed_unit_converts():
    from validate_recipes import UNITS
    assert UNITS == set(lr.TO_BASE)


def test_density_table_parses_and_is_sane():
    d = lr.load_densities()
    assert d["all-purpose flour"] == (0.507, False)
    assert d["whole milk"][1] is True
    assert all(v is None or 0.05 <= v <= 3 for v, _ in d.values())


def test_content_loads_and_covers_volume_ingredients():
    recipes = lr.read_recipes()
    assert len(recipes) == 50
    d = lr.load_densities()
    volume = {"ml", "l", "tsp", "tbsp", "cup", "fl oz", "pinch"}
    missing = {i["name"] for r in recipes for i in r["ingredients"]
               if i["unit"] in volume and i["name"] not in d}
    assert not missing, f"add densities for {sorted(missing)}"
