import type { StyleThumbProps } from "./types";

/** animated_flowchart — see `STYLE_CATALOG.animated_flowchart.direction` for the look this stands for. */
export function AnimatedFlowchartThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <rect
        x="10"
        y="22"
        width="22"
        height="16"
        rx="2"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.6"
      />
      <rect
        x="62"
        y="22"
        width="24"
        height="16"
        rx="2"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.6"
      />
      <path d="M32 30 h30" stroke="var(--chalk-dim)" stroke-width="1.6" stroke-dasharray="5 4" />
      <circle cx="44" cy="30" r="4" fill="var(--accent-3)" />
      <circle cx="54" cy="30" r="3" fill="var(--accent-3)" opacity="0.5" />
    </svg>
  );
}
