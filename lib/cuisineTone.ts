/**
 * One bold color per cuisine, like a menu's sections: the deepest step of a data palette with
 * light ink on top. Both stay the same in light and dark mode, so contrast is fixed.
 */
export interface Tone { name: string; bg: string; ink: string; word: string }

const TONES: Record<string, Tone> = {
  italian: { name: "Italian", bg: "var(--color-data-red-5)", ink: "var(--color-on-dark)", word: "Pomodoro" },
  mexican: { name: "Mexican", bg: "var(--color-data-shamrock-5)", ink: "var(--color-on-dark)", word: "Verde" },
  indian: { name: "Indian", bg: "var(--color-data-orange-5)", ink: "var(--color-on-dark)", word: "Masala" },
  tunisian: { name: "Tunisian", bg: "var(--color-data-pink-5)", ink: "var(--color-on-dark)", word: "Harissa" },
  american: { name: "American", bg: "var(--color-data-purple-5)", ink: "var(--color-on-dark)", word: "Diner" },
};

const FALLBACK: Tone = { name: "", bg: "var(--color-data-gray-5)", ink: "var(--color-on-dark)", word: "Kitchen" };

/** Accepts a slug ("tunisian") or a display name ("Tunisian & North African"). */
export function cuisineTone(cuisine: string): Tone {
  const key = cuisine.toLowerCase().split(/[\s&]/)[0];
  return TONES[key] ?? FALLBACK;
}

export const CUISINE_TONES = TONES;
