"use client";

import { useRef, type PointerEvent } from "react";
import { finePointer, reducedMotion } from "@/lib/motion";

/**
 * A soft light that follows the mouse across a panel. Spread `area` on the panel (with the
 * `mo-lit` class) and render `<Spotlight ref={light} />` as its first child.
 */
export function useSpotlight() {
  const light = useRef<HTMLSpanElement>(null);
  const move = (e: PointerEvent<HTMLElement>, isEntering: boolean) => {
    const el = light.current;
    if (!el || !finePointer(e) || reducedMotion()) return;
    const r = e.currentTarget.getBoundingClientRect();
    // Appear under the mouse the first time instead of flying in from the last place.
    if (isEntering && getComputedStyle(el).opacity === "0") el.style.transition = "opacity 200ms ease-out";
    el.style.translate = `${e.clientX - r.left}px ${e.clientY - r.top}px`;
    if (isEntering) { void el.offsetWidth; el.style.transition = ""; }
    el.style.opacity = "1";
  };
  return {
    light,
    area: {
      onPointerEnter: (e: PointerEvent<HTMLElement>) => move(e, true),
      onPointerMove: (e: PointerEvent<HTMLElement>) => move(e, false),
      onPointerLeave: () => { if (light.current) light.current.style.opacity = ""; },
    },
  };
}

export function Spotlight({ ref }: { ref: React.Ref<HTMLSpanElement> }) {
  return <span ref={ref} className="mo-light" aria-hidden />;
}
