import { Text } from "@astryxdesign/core/Text";
import { AISLE_ICON, ingredientIcon } from "@/lib/ingredientIcon";

/** Decorative picture for an ingredient (or an aisle); screen readers skip it. */
export default function IngredientIcon({ name, aisle, size = "1.25em" }: { name?: string; aisle?: string; size?: string }) {
  const icon = name ? ingredientIcon(name, aisle) : (aisle && AISLE_ICON[aisle]) || "🥄";
  return (
    <Text aria-hidden type="inherit" style={{ fontSize: size, lineHeight: 1, flexShrink: 0 }}>{icon}</Text>
  );
}
