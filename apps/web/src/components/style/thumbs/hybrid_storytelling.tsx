import type { StyleThumbProps } from "./types";

/** hybrid_storytelling — see `STYLE_CATALOG.hybrid_storytelling.direction` for the look this stands for. */
export function HybridStorytellingThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <rect
        x="8"
        y="14"
        width="34"
        height="32"
        rx="2"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.4"
      />
      <path d="M14 38 l8 -10 l7 7 l8 -12" fill="none" stroke="var(--accent-2)" stroke-width="1.6" />
      <circle cx="66" cy="24" r="9" fill="var(--accent-1)" />
      <path d="M50 46 q16 -12 32 0" fill="none" stroke="var(--accent-3)" stroke-width="1.8" />
      <path d="M46 10 v40" stroke="var(--chalk-dim)" stroke-width="1.2" stroke-dasharray="3 3" />
    </svg>
  );
}
