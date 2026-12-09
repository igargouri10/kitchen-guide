const KNOWN_CHAINS = [
  "kroger", "fred meyer", "ralphs", "harris teeter", "king soopers", "fry's", "smith's", "dillons",
  "walmart", "target", "aldi", "costco", "safeway", "publix", "whole foods", "trader joe", "meijer",
  "wegmans", "food lion", "giant", "sprouts", "h-e-b", "heb", "albertsons", "lidl", "winco",
];

/** Receipt header text -> a short chain key ("KROGER #123" -> "kroger"). Used to group stores. */
export function chainFromStoreName(name: string): string {
  const norm = name
    .toLowerCase()
    .replace(/[’`]/g, "'")
    .replace(/[^a-z0-9' -]+/g, " ")
    .replace(/\b\d+\b/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  const hit = KNOWN_CHAINS.find((c) => norm.includes(c));
  const key = (hit ?? norm).slice(0, 40).trim();
  return key || "unknown";
}
