"use client";

import { useState } from "react";
import { Button } from "@astryxdesign/core/Button";
import { IconButton } from "@astryxdesign/core/IconButton";
import { Heading, Text } from "@astryxdesign/core/Text";
import { HStack, VStack } from "@astryxdesign/core/Stack";
import { Grid } from "@astryxdesign/core/Grid";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Theme } from "@astryxdesign/core/theme";
import { kitchenTheme } from "@/themes/built/kitchen.js";
import SlideSwitch from "@/components/motion/SlideSwitch";
import { Spotlight, useSpotlight } from "@/components/motion/useSpotlight";

export interface ShowcaseDish {
  cuisine: string;
  word: string;
  bg: string;
  ink: string;
  slug: string;
  title: string;
  tagline: string;
  minutes: number;
  servings: number;
  /** Ingredient cost per serving at today's prices, when enough of it could be priced. */
  perServing: number | null;
  ingredients: string[];
}

/**
 * The front page's "menu": one full-bleed panel per cuisine with an oversized word, the
 * signature dish and its ingredients laid around a plate. Switch with the numbers or arrows.
 */
export default function CuisineShowcase({ dishes }: { dishes: ShowcaseDish[] }) {
  const [i, setI] = useState(0);
  const d = dishes[i];
  const [direction, setDirection] = useState<1 | -1>(1);
  const { light, area } = useSpotlight();
  const go = (n: number) => {
    setDirection(n < i ? -1 : 1);
    setI((n + dishes.length) % dishes.length);
  };

  // The panel keeps the dark theme in both color modes: its buttons sit on a deep cuisine color.
  return (
    <Theme theme={kitchenTheme} mode="dark">
    <VStack as="section" aria-roledescription="carousel" aria-label="Signature dishes" gap={0} className="mo-lit" {...area}
      style={{ background: d.bg, color: d.ink, borderRadius: "var(--radius-page)", overflow: "hidden", transition: "background 400ms ease" }}>
      <Spotlight ref={light} />
      <VStack gap={6} padding={8}>
        <SlideSwitch id={d.slug} direction={direction}>
        <VStack gap={6}>
        <Text as="p" type="display-1" color="inherit" aria-hidden
          style={{ fontFamily: "var(--font-family-heading)", textTransform: "uppercase", fontSize: "clamp(4rem, 14vw, 11rem)", lineHeight: 0.85, opacity: 0.9, letterSpacing: "-0.01em" }}>
          {d.word}
        </Text>
        <Grid columns={{ minWidth: 300 }} gap={8} align="center">
          <VStack gap={4} aria-live="polite">
            <Text type="label" color="inherit">0{i + 1} · {d.cuisine} signature</Text>
            <Heading level={2} color="inherit">{d.tagline}</Heading>
            <Text type="large" color="inherit">{d.title}</Text>
            <Text type="label" color="inherit">
              {d.minutes} min · serves {d.servings}{d.perServing !== null ? ` · about $${d.perServing.toFixed(2)} a serving` : ""}
            </Text>
            <HStack gap={3} wrap="wrap">
              <Button label="Cook it" variant="primary" size="lg" href={`/recipes/${d.slug}`} />
              <Button label="Plan my week" variant="secondary" size="lg" href="/plan/setup" />
            </HStack>
          </VStack>
          <Plate dish={d} />
        </Grid>
        </VStack>
        </SlideSwitch>
        <HStack gap={2} vAlign="center" wrap="wrap">
          <IconButton label="Previous cuisine" icon={<ChevronLeft />} variant="secondary" onClick={() => go(i - 1)} />
          {dishes.map((x, n) => (
            <Button key={x.cuisine} label={`0${n + 1} ${x.cuisine}`} size="sm"
              variant={n === i ? "primary" : "ghost"} aria-current={n === i ? "true" : undefined} onClick={() => go(n)} />
          ))}
          <IconButton label="Next cuisine" icon={<ChevronRight />} variant="secondary" onClick={() => go(i + 1)} />
        </HStack>
      </VStack>
    </VStack>
    </Theme>
  );
}

/** A plate drawn in SVG, with the dish's main ingredients written around its rim. */
function Plate({ dish }: { dish: ShowcaseDish }) {
  // The rim fits about 64 characters at this size; add ingredients until it is full.
  const shown: string[] = [];
  for (const w of dish.ingredients) {
    if ([...shown, w].join("  ·  ").length > 64) break;
    shown.push(w);
  }
  const words = `${shown.join("  ·  ")}  ·  `.toUpperCase();
  const id = `rim-${dish.slug}`;
  return (
    <svg viewBox="0 0 400 400" role="img" aria-label={`Main ingredients: ${shown.join(", ")}`}
      style={{ width: "100%", maxWidth: 420, height: "auto", justifySelf: "center" }}>
      <defs>
        <path id={id} d="M200,200 m-150,0 a150,150 0 1,1 300,0 a150,150 0 1,1 -300,0" />
        <radialGradient id={`${id}-g`} cx="50%" cy="45%" r="60%">
          {/* A dark plate in both color modes, so the light ink on it always reads. */}
          <stop offset="0%" style={{ stopColor: "var(--color-on-light)", stopOpacity: 0.55 }} />
          <stop offset="100%" style={{ stopColor: "var(--color-on-light)", stopOpacity: 0.85 }} />
        </radialGradient>
      </defs>
      <circle cx="200" cy="208" r="178" style={{ fill: "var(--color-shadow)" }} opacity="0.5" />
      <circle cx="200" cy="200" r="178" fill={`url(#${id}-g)`} />
      <circle cx="200" cy="200" r="128" fill="none" stroke="currentColor" strokeOpacity="0.25" />
      <text style={{ fill: "currentColor", fontSize: 15, letterSpacing: 2, fontWeight: 600 }}>
        <textPath href={`#${id}`} startOffset="0">{words}</textPath>
      </text>
      <text x="200" y="190" textAnchor="middle" style={{ fill: "currentColor", fontFamily: "var(--font-family-heading)", fontSize: 40, textTransform: "uppercase" }}>
        {dish.minutes} min
      </text>
      <text x="200" y="226" textAnchor="middle" style={{ fill: "currentColor", fontSize: 15, opacity: 0.8 }}>
        {dish.ingredients.length} ingredients
      </text>
    </svg>
  );
}
