/**
 * A small picture for each ingredient, so lists can be scanned by eye. Emoji, so they show in
 * full color without image files; always decorative (the name is next to it).
 * First matching rule wins, so specific words come before general ones.
 */
const RULES: Array<[RegExp, string]> = [
  [/broth/, "🥫"],
  [/egg/, "🥚"],
  [/chicken/, "🍗"],
  [/pancetta|bacon/, "🥓"],
  [/beef|steak|lamb|merguez/, "🥩"],
  [/tuna|salmon|fish|shrimp/, "🐟"],
  [/cheese|paneer|mozzarella|parmesan/, "🧀"],
  [/butter(?!milk)|ghee/, "🧈"],
  [/milk|cream|yogurt/, "🥛"],
  [/garlic/, "🧄"],
  [/onion|shallot/, "🧅"],
  [/ginger/, "🫚"],
  [/bell pepper/, "🫑"],
  [/jalapeno|chili|chipotle|harissa|red pepper|paprika/, "🌶️"],
  [/salsa|pico/, "🥫"],
  [/canned|broth|paste|sauce|marinara/, "🥫"],
  [/tomato/, "🍅"],
  [/carrot/, "🥕"],
  [/potato|turnip/, "🥔"],
  [/lemon|lime/, "🍋"],
  [/orange/, "🍊"],
  [/apple/, "🍎"],
  [/avocado/, "🥑"],
  [/banana/, "🍌"],
  [/mushroom/, "🍄"],
  [/corn(?!meal)/, "🌽"],
  [/zucchini|cucumber/, "🥒"],
  [/spinach|lettuce|cabbage|celery/, "🥬"],
  [/cauliflower|broccoli/, "🥦"],
  [/peas/, "🫛"],
  [/basil|parsley|cilantro|mint|thyme|rosemary|chive|oregano|bay leaf/, "🌿"],
  [/bean|chickpea|lentil/, "🫘"],
  [/rice/, "🍚"],
  [/spaghetti|penne|pasta|macaroni|noodle|ditalini/, "🍝"],
  [/baguette/, "🥖"],
  [/bread|bun/, "🍞"],
  [/tortilla|wrapper/, "🫓"],
  [/flour|yeast|baking|cornmeal|couscous|freekeh/, "🌾"],
  [/honey|maple|syrup/, "🍯"],
  [/sugar/, "🍬"],
  [/chocolate|cocoa/, "🍫"],
  [/ladyfinger/, "🍪"],
  [/coffee/, "☕"],
  [/wine/, "🍷"],
  [/olive oil|capers/, "🫒"],
  [/oil/, "🫗"],
  [/almond/, "🌰"],
  [/raisin/, "🍇"],
  [/vinegar|mayonnaise|ketchup|mustard|worcestershire|vanilla/, "🫙"],
  [/salt|pepper|cumin|coriander|cardamom|cinnamon|turmeric|masala|caraway|saffron/, "🧂"],
  [/water/, "💧"],
];

export const AISLE_ICON: Record<string, string> = {
  produce: "🥕", meat: "🥩", dairy: "🧀", bakery: "🍞", grains: "🍝",
  cans: "🥫", frozen: "🧊", baking: "🌾", oils: "🫒", spices: "🧂",
};

export function ingredientIcon(name: string, aisle?: string): string {
  const n = name.toLowerCase();
  for (const [re, icon] of RULES) if (re.test(n)) return icon;
  return (aisle && AISLE_ICON[aisle]) || "🥄";
}
