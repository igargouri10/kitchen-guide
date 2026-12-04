"use client";

/**
 * U.S. tile map: one equal square per state (plus DC), so small states are as easy to read as
 * big ones. A state's shade shows how its cheapest price compares with the other states:
 * darker means cheaper. States with no price are left blank.
 */

// [state, column, row] in the "statebins" layout.
const TILES: Array<[string, number, number]> = [
  ["AK", 0, 0], ["ME", 11, 0],
  ["WI", 6, 1], ["VT", 10, 1], ["NH", 11, 1],
  ["WA", 1, 2], ["ID", 2, 2], ["MT", 3, 2], ["ND", 4, 2], ["MN", 5, 2], ["IL", 6, 2], ["MI", 7, 2],
  ["NY", 9, 2], ["MA", 10, 2],
  ["OR", 1, 3], ["NV", 2, 3], ["WY", 3, 3], ["SD", 4, 3], ["IA", 5, 3], ["IN", 6, 3], ["OH", 7, 3],
  ["PA", 8, 3], ["NJ", 9, 3], ["CT", 10, 3], ["RI", 11, 3],
  ["CA", 1, 4], ["UT", 2, 4], ["CO", 3, 4], ["NE", 4, 4], ["MO", 5, 4], ["KY", 6, 4], ["WV", 7, 4],
  ["VA", 8, 4], ["MD", 9, 4], ["DE", 10, 4],
  ["AZ", 2, 5], ["NM", 3, 5], ["KS", 4, 5], ["AR", 5, 5], ["TN", 6, 5], ["NC", 7, 5], ["SC", 8, 5],
  ["DC", 9, 5],
  ["OK", 4, 6], ["LA", 5, 6], ["MS", 6, 6], ["AL", 7, 6], ["GA", 8, 6],
  ["HI", 0, 7], ["TX", 4, 7], ["FL", 9, 7],
];

const SIZE = 44;
const GAP = 4;
const COLS = 12;
const ROWS = 8;
const LEVELS = 5;

export interface StatePrice {
  state: string;
  price: number;
  label: string;
}

/** 1 (most expensive) … 5 (cheapest), by rank among the priced states. */
function levels(prices: StatePrice[]): Map<string, number> {
  // Equal prices always get the same shade: rank the distinct prices, highest first.
  const distinct = [...new Set(prices.map((p) => p.price))].sort((a, b) => b - a);
  const out = new Map<string, number>();
  for (const p of prices) {
    const i = distinct.indexOf(p.price);
    const level = distinct.length <= 1 ? 3 : 1 + Math.round((i / (distinct.length - 1)) * (LEVELS - 1));
    out.set(p.state, level);
  }
  return out;
}

export default function StateTileMap({
  prices,
  productName,
}: {
  prices: StatePrice[];
  productName: string;
}) {
  const byState = new Map(prices.map((p) => [p.state, p]));
  const level = levels(prices);
  const w = COLS * (SIZE + GAP);
  const h = ROWS * (SIZE + GAP);
  const cheapest = prices.length ? prices.reduce((a, b) => (b.price < a.price ? b : a)) : null;
  const summary = cheapest
    ? `Map of ${prices.length} states with a price for ${productName}. Cheapest: ${cheapest.state} at ${cheapest.label}.`
    : `No state has a price for ${productName} yet.`;

  return (
    <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-label={summary} style={{ width: "100%", height: "auto", maxWidth: w }}>
      {TILES.map(([st, c, r]) => {
        const p = byState.get(st);
        const lv = level.get(st);
        const fill = lv ? `var(--color-data-blue-${lv})` : "var(--color-background-muted)";
        // Priced tiles keep a fixed ink for their shade in both color modes; blank tiles follow the theme.
        const ink = !lv ? "var(--color-text-secondary)" : lv >= 4 ? "var(--color-on-dark)" : "var(--color-on-light)";
        const x = c * (SIZE + GAP);
        const y = r * (SIZE + GAP);
        return (
          <g key={st}>
            <title>{p ? `${st}: ${p.label}` : `${st}: no price`}</title>
            <rect x={x} y={y} width={SIZE} height={SIZE} rx={6} style={{ fill }} />
            <text x={x + SIZE / 2} y={y + (p ? 18 : SIZE / 2 + 4)} textAnchor="middle"
              style={{ fill: ink, fontSize: 12, fontWeight: 600 }}>{st}</text>
            {p && (
              <text x={x + SIZE / 2} y={y + 34} textAnchor="middle" style={{ fill: ink, fontSize: 11 }}>
                {p.label}
              </text>
            )}
          </g>
        );
      })}
    </svg>
  );
}
