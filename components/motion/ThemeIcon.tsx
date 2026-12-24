import { useId } from "react";

const RAYS = [0, 45, 90, 135, 180, 225, 270, 315];

/** A sun that turns into a moon: the disc grows, a bite slides over it and the rays draw in. */
export default function ThemeIcon({ shape }: { shape: "sun" | "moon" }) {
  const id = `bite${useId().replace(/[^a-zA-Z0-9]/g, "")}`;
  return (
    <svg className="mo-morph" data-shape={shape} viewBox="0 0 24 24" width="1em" height="1em" aria-hidden>
      <mask id={id}>
        <rect width="24" height="24" fill="white" />
        <circle className="mo-bite" cx="17" cy="7" r="7.5" fill="black" />
      </mask>
      <circle className="mo-disc" cx="12" cy="12" r="9" fill="currentColor" mask={`url(#${id})`} />
      <g className="mo-rays" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
        {RAYS.map((a) => <path key={a} d="M12 2v2" transform={`rotate(${a} 12 12)`} />)}
      </g>
    </svg>
  );
}
