import { describe, expect, it } from "vitest";
import grocery from "../content/grocery.json";
import { ingredientIcon } from "./ingredientIcon";

describe("ingredientIcon", () => {
  it("picks the specific picture before the general one", () => {
    expect(ingredientIcon("large egg yolk")).toBe("🥚");
    expect(ingredientIcon("unsalted butter")).toBe("🧈");
    expect(ingredientIcon("buttermilk")).toBe("🥛");
    expect(ingredientIcon("canned crushed tomato")).toBe("🥫");
    expect(ingredientIcon("roma tomato")).toBe("🍅");
    expect(ingredientIcon("yellow cornmeal")).toBe("🌾");
    expect(ingredientIcon("frozen corn")).toBe("🌽");
    expect(ingredientIcon("green bell pepper")).toBe("🫑");
    expect(ingredientIcon("black pepper")).toBe("🧂");
    expect(ingredientIcon("chicken broth")).toBe("🥫");
  });
  it("gives every mapped ingredient a picture of its own, not the generic spoon", () => {
    const generic = Object.keys(grocery).filter((n) => ingredientIcon(n) === "🥄");
    expect(generic).toEqual([]);
  });
});
