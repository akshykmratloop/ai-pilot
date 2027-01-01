import type { StyleThumbProps } from "./types";

/** hand_drawn_sketch — see `STYLE_CATALOG.hand_drawn_sketch.direction` for the look this stands for. */
export function HandDrawnSketchThumb({ title }: StyleThumbProps) {
  return (
    <svg viewBox="0 0 96 60" role="img" aria-label={title} className="h-full w-full">
      <path
        d="M14 14 q16 -3 34 1 q18 4 34 -1"
        fill="none"
        stroke="var(--chalk)"
        stroke-width="1.6"
        stroke-linecap="round"
      />
      <path
        d="M16 46 q18 4 32 0 q16 -4 32 2"
        fill="none"
        stroke="var(--chalk-dim)"
        stroke-width="1.4"
        stroke-linecap="round"
      />
      <path d="M30 20 q-7 12 1 24" fill="none" stroke="var(--chalk)" stroke-width="1.4" />
      <path d="M66 19 q8 13 -1 25" fill="none" stroke="var(--chalk)" stroke-width="1.4" />
      <circle
        cx="48"
        cy="31"
        r="8"
        fill="none"
        stroke="var(--accent-1)"
        stroke-width="1.6"
        stroke-dasharray="3 2"
      />
    </svg>
  );
}
